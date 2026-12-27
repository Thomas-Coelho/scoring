import { nextActivePlayerId } from '../players/turn-manager';
import { bankChain, closeRound, scoringFields, turnId } from '../rounds/round-manager';
import { advanceChain, potentialPoints, securableAmount } from '../scoring/scoring-engine';
import { recordCorrect, recordIncorrect, recordLost } from '../statistics/statistics-engine';
import { appendEvent } from './game-events';
import type { GameState, Outcome, RoundState, ScoringAction } from './game.types';

const withRound = (state: GameState, currentRound: RoundState): GameState => ({ ...state, currentRound });

function passTurn(state: GameState, round: RoundState): RoundState {
  const turnSequence = round.turnSequence + 1;
  return {
    ...round,
    activePlayerId: nextActivePlayerId(state.players, round.activePlayerId),
    turnSequence,
    currentTurnId: turnId(round.id, turnSequence),
    turnNumber: round.turnNumber + 1,
    turnStartedElapsedMs: round.elapsedActiveTimeMs,
  };
}

const responseTime = (round: RoundState): number => Math.round(round.elapsedActiveTimeMs - round.turnStartedElapsedMs);

const reachedCap = (round: RoundState): boolean =>
  round.config.endRoundOnCapReached && round.bankedPoints >= round.config.roundBankCap;

/** Passe au joueur suivant ou clôt la manche, selon le plafond. */
function endTurnOrRound(state: GameState, transactionId: string, rotate: boolean): GameState {
  const round = state.currentRound as RoundState;
  if (reachedCap(round)) return closeRound(state, 'cap_reached', transactionId);
  return rotate ? withRound(state, passTurn(state, round)) : state;
}

function applyBank(state: GameState, transactionId: string, kind: 'manual' | 'automatic'): GameState {
  const before = state.currentRound as RoundState;
  const { round, secured, excess } = bankChain(before, before.activePlayerId, kind);
  return appendEvent(withRound(state, round), {
    type: kind === 'manual' ? 'manual_bank' : 'auto_bank',
    transactionId,
    playerId: before.activePlayerId,
    before,
    after: round,
    securedPoints: secured,
    lostPoints: excess,
    lossCause: excess > 0 ? 'cap' : null,
  });
}

function correctAnswer(state: GameState, round: RoundState, actionId: string): GameState {
  const chain = advanceChain(round.config.chainValues, round.chainLevel, round.chainContributions, {
    playerId: round.activePlayerId,
    turnId: round.currentTurnId,
    actionId,
  });
  const answered: RoundState = {
    ...round,
    chainLevel: chain.level,
    chainContributions: chain.contributions,
    maxChainLevel: Math.max(round.maxChainLevel, chain.level),
    statistics: recordCorrect(round.statistics, round.activePlayerId, chain.generated, responseTime(round)),
  };
  const logged = appendEvent(withRound(state, answered), {
    type: 'correct_answer',
    transactionId: actionId,
    playerId: round.activePlayerId,
    before: round,
    after: answered,
    generatedPoints: chain.generated,
  });
  const completesChain = answered.config.autoBankOnMaxChain && chain.level === answered.config.chainValues.length;
  const banked = completesChain ? applyBank(logged, actionId, 'automatic') : logged;
  return endTurnOrRound(banked, actionId, true);
}

function incorrectAnswer(state: GameState, round: RoundState, actionId: string): GameState {
  const destroyed = potentialPoints(round.chainContributions);
  const playerId = round.activePlayerId;
  const answered: RoundState = {
    ...round,
    chainLevel: 0,
    chainContributions: [],
    statistics: recordLost(
      recordIncorrect(round.statistics, playerId, destroyed, responseTime(round)),
      round.chainContributions,
    ),
  };
  const logged = appendEvent(withRound(state, answered), {
    type: 'incorrect_answer',
    transactionId: actionId,
    playerId,
    before: round,
    after: answered,
    lostPoints: destroyed,
    lossCause: destroyed > 0 ? 'error' : null,
  });
  return endTurnOrRound(logged, actionId, true);
}

function manualBank(state: GameState, round: RoundState, actionId: string): Outcome {
  const potential = potentialPoints(round.chainContributions);
  if (potential === 0) return 'nothing_to_bank';
  if (securableAmount(potential, round.config.roundBankCap, round.bankedPoints) === 0) return 'cap_reached';
  return endTurnOrRound(applyBank(state, actionId, 'manual'), actionId, false);
}

const HANDLERS = {
  CORRECT_ANSWER: correctAnswer,
  INCORRECT_ANSWER: incorrectAnswer,
  BANK: manualBank,
} as const;

export function applyScoring(state: GameState, action: ScoringAction): Outcome {
  const round = state.currentRound;
  if (!round) return 'no_active_round';
  if (state.history.some((event) => event.transactionId === action.actionId)) return 'duplicate_action';
  if (action.expected.roundId !== round.id || action.expected.turnId !== round.currentTurnId) return 'stale_action';
  if (round.status !== 'running') return 'round_not_running';

  const next = HANDLERS[action.type](state, round, action.actionId);
  if (typeof next === 'string' || !next.currentRound) return next;
  const entry = { transactionId: action.actionId, before: scoringFields(round) };
  return withRound(next, { ...next.currentRound, undoStack: [...next.currentRound.undoStack, entry] });
}
