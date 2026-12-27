import { closeRound } from '../rounds/round-manager';
import { remainingAt, syncClock } from '../timer/timer-engine';
import type { GameAction, GameState, Outcome, ScoringAction, TransitionResult } from './game.types';
import { applyRoundAction } from './round-actions';
import { applyScoring } from './scoring-actions';
import { applySetupAction, createInitialState } from './setup-actions';

export { createInitialState };

const isScoring = (action: GameAction): action is ScoringAction =>
  action.type === 'CORRECT_ANSWER' || action.type === 'INCORRECT_ANSWER' || action.type === 'BANK';

const syncRound = (state: GameState, now: number): GameState =>
  state.currentRound ? { ...state, currentRound: syncClock(state.currentRound, now) } : state;

/** Clôt la manche si son temps est écoulé. Vérifié avant toute action (§17). */
function expireIfDue(state: GameState, now: number): GameState | null {
  const round = state.currentRound;
  const isLive = round?.status === 'running' || round?.status === 'paused';
  if (!round || !isLive || remainingAt(round, now) > 0) return null;
  return closeRound(syncRound(state, now), 'timeout');
}

function dispatch(state: GameState, action: GameAction, now: number): Outcome {
  if (isScoring(action)) return applyScoring(state, action);
  return applyRoundAction(state, action, now) ?? applySetupAction(state, action) ?? state;
}

const commit = (previous: GameState, next: GameState, error: TransitionResult['error']): TransitionResult => {
  if (next === previous) return { state: previous, events: [], error };
  const events = next.history.slice(previous.history.length);
  return { state: { ...next, revision: previous.revision + 1 }, events, error };
};

/**
 * Unique point de mutation de la partie. Pure : le temps monotone `now` est fourni.
 * Une action refusée ne modifie rien (hors clôture pour expiration).
 */
export function reduceGame(state: GameState, action: GameAction, now: number): TransitionResult {
  try {
    const expired = expireIfDue(state, now);
    const base = expired ?? state;
    if (action.type === 'TICK') return commit(state, base, null);
    if (expired && isScoring(action)) return commit(state, base, 'round_expired');

    const outcome = dispatch(syncRound(base, now), action, now);
    return typeof outcome === 'string' ? commit(state, base, outcome) : commit(state, outcome, null);
  } catch (error) {
    if (error instanceof RangeError) return { state, events: [], error: 'numeric_overflow' };
    throw error;
  }
}
