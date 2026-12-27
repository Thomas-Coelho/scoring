import type { ChainContribution } from '../scoring/scoring.types';
import type { BankKind } from '../scoring/scoring.types';
import { safeAdd, safeMultiply, sum } from '../shared/safe-math';
import type { CollectiveStatistics, PlayerMetrics, PlayerStatistics } from './statistics.types';

export type StatisticsByPlayer = Record<string, PlayerStatistics>;

/** Ce que le moteur statistique a besoin de savoir d'une manche. */
export interface RoundFacts {
  statistics: StatisticsByPlayer;
  losses: { timeout: number; cap: number };
  bankedPoints: number;
  multiplier: number;
  maxChainLevel: number;
  elapsedActiveTimeMs: number;
  config: { roundBankCap: number };
}

export const emptyStatistics = (): PlayerStatistics => ({
  questionsAnswered: 0,
  correctAnswers: 0,
  incorrectAnswers: 0,
  manualBankCount: 0,
  automaticBankCount: 0,
  manuallyBankedPoints: 0,
  automaticallyBankedPoints: 0,
  generatedPoints: 0,
  lostPointsOnError: 0,
  securedContribution: 0,
  lostContribution: 0,
  pendingContribution: 0,
  securedContributionAfterMultiplier: 0,
  largestBank: 0,
  totalResponseTimeMs: 0,
  currentPersonalStreak: 0,
  bestPersonalStreak: 0,
});

function update(
  all: StatisticsByPlayer,
  playerId: string,
  change: (current: PlayerStatistics) => Partial<PlayerStatistics>,
): StatisticsByPlayer {
  const current = all[playerId] ?? emptyStatistics();
  return { ...all, [playerId]: { ...current, ...change(current) } };
}

export function recordCorrect(all: StatisticsByPlayer, playerId: string, generated: number, responseMs: number) {
  return update(all, playerId, (s) => ({
    questionsAnswered: s.questionsAnswered + 1,
    correctAnswers: s.correctAnswers + 1,
    generatedPoints: safeAdd(s.generatedPoints, generated),
    pendingContribution: safeAdd(s.pendingContribution, generated),
    totalResponseTimeMs: s.totalResponseTimeMs + responseMs,
    currentPersonalStreak: s.currentPersonalStreak + 1,
    bestPersonalStreak: Math.max(s.bestPersonalStreak, s.currentPersonalStreak + 1),
  }));
}

export function recordIncorrect(all: StatisticsByPlayer, playerId: string, destroyed: number, responseMs: number) {
  return update(all, playerId, (s) => ({
    questionsAnswered: s.questionsAnswered + 1,
    incorrectAnswers: s.incorrectAnswers + 1,
    lostPointsOnError: safeAdd(s.lostPointsOnError, destroyed),
    totalResponseTimeMs: s.totalResponseTimeMs + responseMs,
    currentPersonalStreak: 0,
  }));
}

export function recordBank(all: StatisticsByPlayer, playerId: string, amount: number, kind: BankKind) {
  return update(all, playerId, (s) => ({
    largestBank: Math.max(s.largestBank, amount),
    ...(kind === 'manual'
      ? { manualBankCount: s.manualBankCount + 1, manuallyBankedPoints: safeAdd(s.manuallyBankedPoints, amount) }
      : {
          automaticBankCount: s.automaticBankCount + 1,
          automaticallyBankedPoints: safeAdd(s.automaticallyBankedPoints, amount),
        }),
  }));
}

export function recordSecured(all: StatisticsByPlayer, parts: readonly ChainContribution[], multiplier: number) {
  return parts.reduce(
    (result, part) =>
      update(result, part.playerId, (s) => ({
        pendingContribution: s.pendingContribution - part.amount,
        securedContribution: safeAdd(s.securedContribution, part.amount),
        securedContributionAfterMultiplier: safeAdd(
          s.securedContributionAfterMultiplier,
          safeMultiply(part.amount, multiplier),
        ),
      })),
    all,
  );
}

export function recordLost(all: StatisticsByPlayer, parts: readonly ChainContribution[]) {
  return parts.reduce(
    (result, part) =>
      update(result, part.playerId, (s) => ({
        pendingContribution: s.pendingContribution - part.amount,
        lostContribution: safeAdd(s.lostContribution, part.amount),
      })),
    all,
  );
}

const ratio = (numerator: number, denominator: number): number | null =>
  denominator === 0 ? null : numerator / denominator;

export function derivePlayerMetrics(s: PlayerStatistics): PlayerMetrics {
  const totalBankCount = s.manualBankCount + s.automaticBankCount;
  const totalBankedPoints = safeAdd(s.manuallyBankedPoints, s.automaticallyBankedPoints);
  return {
    ...s,
    successRate: ratio(s.correctAnswers, s.questionsAnswered),
    failureRate: ratio(s.incorrectAnswers, s.questionsAnswered),
    averageResponseTimeMs: ratio(s.totalResponseTimeMs, s.questionsAnswered),
    totalBankCount,
    totalBankedPoints,
    averageBank: ratio(totalBankedPoints, totalBankCount),
  };
}

const MAXIMUM_FIELDS: ReadonlySet<keyof PlayerStatistics> = new Set(['largestBank', 'bestPersonalStreak']);

export function mergeStatistics(a: PlayerStatistics, b: PlayerStatistics): PlayerStatistics {
  const keys = Object.keys(a) as (keyof PlayerStatistics)[];
  const merged = Object.fromEntries(
    keys.map((key) => [key, MAXIMUM_FIELDS.has(key) ? Math.max(a[key], b[key]) : a[key] + b[key]]),
  ) as unknown as PlayerStatistics;
  // La série en cours est celle de la manche la plus récente.
  return { ...merged, currentPersonalStreak: b.currentPersonalStreak };
}

export function sumPlayerStatistics(rounds: readonly Pick<RoundFacts, 'statistics'>[]): StatisticsByPlayer {
  return rounds.reduce<StatisticsByPlayer>((total, round) => {
    const entries = Object.entries(round.statistics).map(
      ([id, stats]) => [id, mergeStatistics(total[id] ?? emptyStatistics(), stats)] as const,
    );
    return { ...total, ...Object.fromEntries(entries) };
  }, {});
}

export function collectiveStatistics(rounds: readonly RoundFacts[]): CollectiveStatistics {
  const players = rounds.flatMap((round) => Object.values(round.statistics));
  const total = (key: keyof PlayerStatistics) => sum(players.map((s) => s[key]));
  const questionsAnswered = total('questionsAnswered');
  const correctAnswers = total('correctAnswers');
  const generatedPoints = total('generatedPoints');
  const bankedPoints = sum(rounds.map((r) => r.bankedPoints));
  const bankCount = total('manualBankCount') + total('automaticBankCount');
  const activeTimeMs = rounds.reduce((time, r) => time + r.elapsedActiveTimeMs, 0);
  return {
    questionsAnswered,
    correctAnswers,
    incorrectAnswers: total('incorrectAnswers'),
    successRate: ratio(correctAnswers, questionsAnswered),
    generatedPoints,
    securedPoints: total('securedContribution'),
    bankedPoints,
    lostOnError: total('lostPointsOnError'),
    lostOnTimeout: sum(rounds.map((r) => r.losses.timeout)),
    lostOnCap: sum(rounds.map((r) => r.losses.cap)),
    pendingPoints: total('pendingContribution'),
    manualBankCount: total('manualBankCount'),
    automaticBankCount: total('automaticBankCount'),
    averageBank: ratio(bankedPoints, bankCount),
    largestBank: Math.max(0, ...players.map((s) => s.largestBank)),
    maxChainLevel: Math.max(0, ...rounds.map((r) => r.maxChainLevel)),
    securingEfficiency: ratio(bankedPoints, generatedPoints),
    capAttainment: ratio(bankedPoints, sum(rounds.map((r) => r.config.roundBankCap))),
    pointsPerMinute: ratio(bankedPoints * 60_000, activeTimeMs),
    activeTimeMs,
    prizeAfterMultiplier: sum(rounds.map((r) => safeMultiply(r.bankedPoints, r.multiplier))),
  };
}
