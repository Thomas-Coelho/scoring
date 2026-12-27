import { allRounds } from '../rounds/round-manager';
import { potentialPoints } from '../scoring/scoring-engine';
import { sum } from '../shared/safe-math';
import { collectiveStatistics } from '../statistics/statistics-engine';
import type { GameState, RoundState } from './game.types';

/** Vérifie les invariants métier (§16). Renvoie la liste des violations. */
function roundViolations(round: RoundState): string[] {
  const problems: string[] = [];
  const check = (isValid: boolean, label: string) => {
    if (!isValid) problems.push(`${round.id} : ${label}`);
  };
  const potential = potentialPoints(round.chainContributions);
  const totals = collectiveStatistics([round]);
  const players = Object.values(round.statistics);

  check(round.chainLevel >= 0 && round.chainLevel <= round.config.chainValues.length, 'niveau de chaîne');
  check(potential >= 0, 'potentiel négatif');
  check(round.bankedPoints >= 0 && round.bankedPoints <= round.config.roundBankCap, 'banque hors bornes');
  check(totals.pendingPoints === potential, 'contributions en attente ≠ potentiel');
  check(totals.securedPoints === round.bankedPoints, 'contributions sécurisées ≠ banque');
  check(
    sum(players.map((s) => s.manuallyBankedPoints + s.automaticallyBankedPoints)) === round.bankedPoints,
    'points banqués ≠ banque',
  );
  check(
    totals.generatedPoints ===
      totals.securedPoints + totals.lostOnError + totals.lostOnTimeout + totals.lostOnCap + potential,
    'bilan collectif',
  );
  for (const s of players) {
    check(s.questionsAnswered === s.correctAnswers + s.incorrectAnswers, 'questions');
    check(s.generatedPoints === s.securedContribution + s.lostContribution + s.pendingContribution, 'bilan joueur');
    check(Object.values(s).every((v) => v >= 0), 'statistique négative');
  }
  return problems;
}

export function checkInvariants(state: GameState): string[] {
  const rounds = allRounds(state);
  const credited = sum(state.completedRounds.map((r) => r.bankedPoints * r.multiplier));
  const prize = state.prizePool === credited ? [] : ['cagnotte ≠ somme des manches terminées'];
  return [...prize, ...rounds.flatMap(roundViolations)];
}
