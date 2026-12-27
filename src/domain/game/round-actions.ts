import { activePlayers } from '../players/turn-manager';
import { closeRound, createRound, turnId } from '../rounds/round-manager';
import { MIN_PLAYERS } from '../players/player.types';
import { appendEvent, type GameEventType } from './game-events';
import type { GameAction, GameState, Outcome, RoundState, RoundStatus } from './game.types';

const hasEnoughPlayers = (state: GameState): boolean => activePlayers(state.players).length >= MIN_PLAYERS;

function startGame(state: GameState): Outcome {
  if (state.status !== 'configuration') return 'invalid_status';
  if (!hasEnoughPlayers(state)) return 'not_enough_players';
  return { ...state, status: 'in_progress', currentRound: createRound(state) };
}

function prepareRound(state: GameState): Outcome {
  if (state.status !== 'between_rounds') return 'invalid_status';
  if (!hasEnoughPlayers(state)) return 'not_enough_players';
  return { ...state, status: 'in_progress', currentRound: createRound(state) };
}

function setFinalRound(state: GameState, isFinal: boolean): Outcome {
  if (state.currentRound?.status !== 'ready') return 'invalid_status';
  return { ...state, currentRound: createRound(state, isFinal) };
}

/** Change le statut du chronomètre et journalise la transition. */
function setStatus(
  state: GameState,
  from: RoundStatus,
  to: 'running' | 'paused',
  type: GameEventType,
  now: number,
): Outcome {
  const round = state.currentRound;
  if (!round) return 'no_active_round';
  if (round.status !== from) return 'invalid_status';
  if (from === 'ready' && !hasEnoughPlayers(state)) return 'not_enough_players';
  const next: RoundState = { ...round, status: to, clockAnchorMs: to === 'running' ? now : null };
  return appendEvent(
    { ...state, currentRound: next },
    { type, playerId: next.activePlayerId, before: round, after: next },
  );
}

function selectPlayer(state: GameState, playerId: string): Outcome {
  const round = state.currentRound;
  if (!round) return 'no_active_round';
  // Avant le départ, on choisit le premier joueur (SET_FIRST_PLAYER), qui survit aux réglages.
  if (round.status !== 'paused') return 'invalid_status';
  if (!activePlayers(state.players).some((p) => p.id === playerId)) return 'invalid_player';
  if (round.activePlayerId === playerId) return 'invalid_player';
  const turnSequence = round.turnSequence + 1;
  const next: RoundState = {
    ...round,
    activePlayerId: playerId,
    turnSequence,
    currentTurnId: turnId(round.id, turnSequence),
    turnStartedElapsedMs: round.elapsedActiveTimeMs,
  };
  return appendEvent(
    { ...state, currentRound: next },
    { type: 'player_selected', playerId, before: round, after: next },
  );
}

function undoLastAction(state: GameState): Outcome {
  const round = state.currentRound;
  if (!round) return 'no_active_round';
  if (round.status !== 'paused') return 'round_not_paused';
  const entry = round.undoStack.at(-1);
  if (!entry) return 'nothing_to_undo';
  const turnSequence = round.turnSequence + 1;
  // Un identifiant neuf : une action émise avant l'annulation reste périmée.
  const restored: RoundState = {
    ...round,
    ...entry.before,
    turnSequence,
    currentTurnId: turnId(round.id, turnSequence),
    undoStack: round.undoStack.slice(0, -1),
  };
  const history = state.history.map((event) =>
    event.transactionId === entry.transactionId ? { ...event, isReverted: true } : event,
  );
  return appendEvent(
    { ...state, history, currentRound: restored },
    { type: 'correction', playerId: restored.activePlayerId, before: round, after: restored },
  );
}

export function applyRoundAction(state: GameState, action: GameAction, now: number): Outcome | null {
  switch (action.type) {
    case 'START_GAME':
      return startGame(state);
    case 'PREPARE_ROUND':
      return prepareRound(state);
    case 'SET_FINAL_ROUND':
      return setFinalRound(state, action.isFinal);
    case 'START_ROUND':
      return setStatus(state, 'ready', 'running', 'round_started', now);
    case 'PAUSE_ROUND':
      return setStatus(state, 'running', 'paused', 'round_paused', now);
    case 'RESUME_ROUND':
      return setStatus(state, 'paused', 'running', 'round_resumed', now);
    case 'END_ROUND': {
      const status = state.currentRound?.status;
      if (status !== 'running' && status !== 'paused') return 'no_active_round';
      return closeRound(state, action.reason);
    }
    case 'SELECT_PLAYER':
      return selectPlayer(state, action.playerId);
    case 'UNDO_LAST_ACTION':
      return undoLastAction(state);
    default:
      return null;
  }
}
