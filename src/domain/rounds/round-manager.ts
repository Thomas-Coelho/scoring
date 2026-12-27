import { appendEvent } from '../game/game-events';
import type { GameState, RoundEndReason, RoundState, ScoringFields } from '../game/game.types';
import { activePlayers, openingPlayerId } from '../players/turn-manager';
import { roundDurationMs } from '../scoring/scoring-config';
import { potentialPoints, securableAmount, splitContributions } from '../scoring/scoring-engine';
import type { BankKind } from '../scoring/scoring.types';
import { safeAdd, safeMultiply } from '../shared/safe-math';
import { emptyStatistics, recordBank, recordLost, recordSecured } from '../statistics/statistics-engine';

const FINAL_ROUND_PLAYERS = 2;

export const turnId = (roundId: string, sequence: number): string => `${roundId}:t${sequence}`;

export const allRounds = (state: GameState): RoundState[] =>
  state.currentRound ? [...state.completedRounds, state.currentRound] : state.completedRounds;

/** Les manches qui comptent dans les totaux : une manche préparée n'a encore rien joué. */
export const playedRounds = (state: GameState): RoundState[] =>
  allRounds(state).filter((round) => round.status !== 'ready');

/** Proposée quand une élimination a ramené la table à deux joueurs. */
export const suggestsFinalRound = (state: GameState): boolean => {
  const active = activePlayers(state.players).length;
  return active === FINAL_ROUND_PLAYERS && state.players.length > active;
};

export function createRound(state: GameState, isFinalRound = suggestsFinalRound(state)): RoundState {
  const number = state.completedRounds.length + 1;
  const id = `${state.id}:r${number}`;
  const durationMs = roundDurationMs(state.config, number);
  return {
    id,
    number,
    config: state.config,
    status: 'ready',
    multiplier: isFinalRound ? state.config.finalRoundMultiplier : state.config.defaultMultiplier,
    isFinalRound,
    durationMs,
    remainingMs: durationMs,
    elapsedActiveTimeMs: 0,
    clockAnchorMs: null,
    chainLevel: 0,
    chainContributions: [],
    bankedPoints: 0,
    activePlayerId: openingPlayerId(state.players, state.firstPlayerId),
    currentTurnId: turnId(id, 1),
    turnSequence: 1,
    turnNumber: 1,
    turnStartedElapsedMs: 0,
    statistics: Object.fromEntries(activePlayers(state.players).map((p) => [p.id, emptyStatistics()])),
    losses: { timeout: 0, cap: 0 },
    maxChainLevel: 0,
    undoStack: [],
  };
}

export const scoringFields = (round: RoundState): ScoringFields => ({
  chainLevel: round.chainLevel,
  chainContributions: round.chainContributions,
  bankedPoints: round.bankedPoints,
  activePlayerId: round.activePlayerId,
  currentTurnId: round.currentTurnId,
  turnNumber: round.turnNumber,
  turnStartedElapsedMs: round.turnStartedElapsedMs,
  statistics: round.statistics,
  losses: round.losses,
  maxChainLevel: round.maxChainLevel,
});

/** Sécurise la chaîne pour le compte de `bankerId`, dans la limite du plafond. */
export function bankChain(round: RoundState, bankerId: string, kind: BankKind) {
  const potential = potentialPoints(round.chainContributions);
  const secured = securableAmount(potential, round.config.roundBankCap, round.bankedPoints);
  const parts = splitContributions(round.chainContributions, secured);
  const settled = recordLost(recordSecured(round.statistics, parts.secured, round.multiplier), parts.lost);
  const excess = potential - secured;
  return {
    secured,
    excess,
    round: {
      ...round,
      chainLevel: 0,
      chainContributions: [],
      bankedPoints: safeAdd(round.bankedPoints, secured),
      statistics: secured > 0 ? recordBank(settled, bankerId, secured, kind) : settled,
      losses: { ...round.losses, cap: safeAdd(round.losses.cap, excess) },
    } satisfies RoundState,
  };
}

/**
 * Clôt la manche en cours : les gains non sécurisés sont perdus (sans pénaliser un joueur)
 * et la banque est créditée une seule fois sur la cagnotte.
 */
export function closeRound(state: GameState, reason: RoundEndReason, transactionId?: string): GameState {
  const round = state.currentRound;
  if (!round) return state;
  const destroyed = potentialPoints(round.chainContributions);
  const closed: RoundState = {
    ...round,
    status: 'ended',
    clockAnchorMs: null,
    endReason: reason,
    chainLevel: 0,
    chainContributions: [],
    statistics: recordLost(round.statistics, round.chainContributions),
    losses: { ...round.losses, timeout: safeAdd(round.losses.timeout, destroyed) },
    undoStack: [],
  };
  const credited: GameState = {
    ...state,
    status: 'between_rounds',
    currentRound: null,
    completedRounds: [...state.completedRounds, closed],
    prizePool: safeAdd(state.prizePool, safeMultiply(round.bankedPoints, round.multiplier)),
  };
  return appendEvent(credited, {
    type: 'round_ended',
    transactionId,
    before: round,
    after: closed,
    lostPoints: destroyed,
    lossCause: destroyed === 0 ? null : reason === 'manual' ? 'manual' : 'timeout',
  });
}
