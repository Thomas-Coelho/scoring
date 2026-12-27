import {
  MAX_NAME_LENGTH,
  MAX_PLAYERS,
  MIN_PLAYERS,
  createDefaultPlayers,
  type NewPlayer,
  type Player,
} from '../players/player.types';
import { activePlayers, inTurnOrder, renumber } from '../players/turn-manager';
import { createRound, suggestsFinalRound } from '../rounds/round-manager';
import { DEFAULT_CONFIG, validateConfig, type GameConfig } from '../scoring/scoring-config';
import { appendEvent } from './game-events';
import type { GameAction, GameState, Outcome } from './game.types';

export function createInitialState(options: { id: string; config?: GameConfig; players?: NewPlayer[] }): GameState {
  const players = (options.players ?? createDefaultPlayers()).map(
    (player, turnOrder): Player => ({ ...player, status: 'active', turnOrder }),
  );
  return {
    id: options.id,
    status: 'configuration',
    config: options.config ?? DEFAULT_CONFIG,
    players,
    firstPlayerId: players[0]?.id ?? '',
    currentRound: null,
    completedRounds: [],
    prizePool: 0,
    revision: 0,
    history: [],
  };
}

const isBeforeStart = (state: GameState): boolean => state.status === 'configuration';

/** Avant la partie, entre deux manches, ou tant que la manche préparée n'est pas lancée. */
export const isBetweenRounds = (state: GameState): boolean =>
  state.status === 'between_rounds' || state.currentRound?.status === 'ready';

const canConfigure = (state: GameState): boolean => isBeforeStart(state) || isBetweenRounds(state);

/**
 * La manche préparée mais non lancée reflète les derniers réglages. Le choix « manche
 * finale » du maître du jeu est conservé, sauf quand une élimination change la table.
 */
function refreshReadyRound(state: GameState, isFinalRound = state.currentRound?.isFinalRound): GameState {
  if (state.currentRound?.status !== 'ready') return state;
  return { ...state, currentRound: createRound(state, isFinalRound) };
}

const cleanName = (name: string): string | null => {
  const trimmed = name.trim();
  return trimmed.length > 0 && trimmed.length <= MAX_NAME_LENGTH ? trimmed : null;
};

function withPlayers(state: GameState, players: Player[]): GameState {
  const firstExists = players.some((p) => p.id === state.firstPlayerId);
  return refreshReadyRound({
    ...state,
    players,
    firstPlayerId: firstExists ? state.firstPlayerId : (players[0]?.id ?? ''),
  });
}

function addPlayer(state: GameState, player: NewPlayer): Outcome {
  if (!isBeforeStart(state)) return 'invalid_status';
  if (state.players.length >= MAX_PLAYERS) return 'player_limit';
  const name = cleanName(player.name);
  if (!name || state.players.some((p) => p.id === player.id)) return 'invalid_player';
  const added: Player = { ...player, name, status: 'active', turnOrder: state.players.length };
  return withPlayers(state, [...state.players, added]);
}

function removePlayer(state: GameState, playerId: string): Outcome {
  if (!isBeforeStart(state)) return 'invalid_status';
  if (state.players.length <= MIN_PLAYERS) return 'player_limit';
  if (!state.players.some((p) => p.id === playerId)) return 'invalid_player';
  return withPlayers(state, renumber(inTurnOrder(state.players).filter((p) => p.id !== playerId)));
}

function updatePlayer(state: GameState, playerId: string, changes: { name?: string; color?: string }): Outcome {
  if (!canConfigure(state)) return 'invalid_status';
  const player = state.players.find((p) => p.id === playerId);
  const name = changes.name === undefined ? player?.name : cleanName(changes.name);
  if (!player || !name) return 'invalid_player';
  const updated = { ...player, name, color: changes.color ?? player.color };
  return withPlayers(state, state.players.map((p) => (p.id === playerId ? updated : p)));
}

function movePlayer(state: GameState, playerId: string, direction: -1 | 1): Outcome {
  if (!canConfigure(state)) return 'invalid_status';
  const ordered = inTurnOrder(state.players);
  const from = ordered.findIndex((p) => p.id === playerId);
  const moved = ordered[from];
  const swapped = ordered[from + direction];
  if (!moved || !swapped) return 'invalid_player';
  return withPlayers(state, renumber(ordered.with(from, swapped).with(from + direction, moved)));
}

function setFirstPlayer(state: GameState, playerId: string): Outcome {
  if (!canConfigure(state)) return 'invalid_status';
  if (!activePlayers(state.players).some((p) => p.id === playerId)) return 'invalid_player';
  return refreshReadyRound({ ...state, firstPlayerId: playerId });
}

function eliminatePlayer(state: GameState, playerId: string): Outcome {
  if (!isBetweenRounds(state) || state.completedRounds.length === 0) return 'invalid_status';
  const active = activePlayers(state.players);
  if (!active.some((p) => p.id === playerId)) return 'invalid_player';
  if (active.length <= MIN_PLAYERS) return 'not_enough_players';
  const players = state.players.map((p): Player => (p.id === playerId ? { ...p, status: 'eliminated' } : p));
  const eliminated = { ...state, players };
  const next = refreshReadyRound(eliminated, suggestsFinalRound(eliminated));
  const last = state.completedRounds.at(-1);
  if (!last) return next;
  return appendEvent(next, { type: 'player_eliminated', playerId, before: last, after: last });
}

function updateConfig(state: GameState, config: GameConfig): Outcome {
  if (!canConfigure(state)) return 'invalid_status';
  if (validateConfig(config).length > 0) return 'invalid_config';
  return refreshReadyRound({ ...state, config: { ...config, chainValues: [...config.chainValues] } });
}

function finishGame(state: GameState): Outcome {
  if (!isBetweenRounds(state) || state.completedRounds.length === 0) return 'invalid_status';
  return { ...state, status: 'finished', currentRound: null };
}

function resetGame(state: GameState, keepSetup: boolean): GameState {
  if (!keepSetup) return { ...createInitialState({ id: `${state.id}+` }), revision: state.revision };
  const reset = createInitialState({ id: `${state.id}+`, config: state.config, players: inTurnOrder(state.players) });
  return { ...reset, firstPlayerId: state.firstPlayerId, revision: state.revision };
}

export function applySetupAction(state: GameState, action: GameAction): Outcome | null {
  switch (action.type) {
    case 'ADD_PLAYER':
      return addPlayer(state, action.player);
    case 'REMOVE_PLAYER':
      return removePlayer(state, action.playerId);
    case 'UPDATE_PLAYER':
      return updatePlayer(state, action.playerId, action);
    case 'MOVE_PLAYER':
      return movePlayer(state, action.playerId, action.direction);
    case 'SET_FIRST_PLAYER':
      return setFirstPlayer(state, action.playerId);
    case 'ELIMINATE_PLAYER':
      return eliminatePlayer(state, action.playerId);
    case 'UPDATE_CONFIG':
      return updateConfig(state, action.config);
    case 'FINISH_GAME':
      return finishGame(state);
    case 'RESET_GAME':
      return resetGame(state, action.keepSetup);
    default:
      return null;
  }
}
