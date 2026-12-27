import type { NewPlayer, Player } from '../players/player.types';
import type { GameConfig } from '../scoring/scoring-config';
import type { ChainContribution } from '../scoring/scoring.types';
import type { StatisticsByPlayer } from '../statistics/statistics-engine';
import type { TimedState } from '../timer/timer-engine';
import type { GameEvent } from './game-events';

export type RoundStatus = TimedState['status'];
export type RoundEndReason = 'timeout' | 'cap_reached' | 'manual';

/** Ce qu'une annulation restaure (§21). Le temps n'en fait pas partie. */
export interface ScoringFields {
  chainLevel: number;
  chainContributions: ChainContribution[];
  bankedPoints: number;
  activePlayerId: string;
  currentTurnId: string;
  turnNumber: number;
  turnStartedElapsedMs: number;
  statistics: StatisticsByPlayer;
  losses: { timeout: number; cap: number };
  maxChainLevel: number;
}

export interface UndoEntry {
  transactionId: string;
  before: ScoringFields;
}

export interface RoundState extends TimedState, ScoringFields {
  id: string;
  number: number;
  config: GameConfig;
  multiplier: number;
  isFinalRound: boolean;
  /** Compteur de tours jamais réutilisé, pour rejeter les actions obsolètes. */
  turnSequence: number;
  undoStack: UndoEntry[];
  endReason?: RoundEndReason;
}

export type GameStatus = 'configuration' | 'in_progress' | 'between_rounds' | 'finished';

export interface GameState {
  id: string;
  status: GameStatus;
  config: GameConfig;
  players: Player[];
  firstPlayerId: string;
  currentRound: RoundState | null;
  completedRounds: RoundState[];
  prizePool: number;
  revision: number;
  history: GameEvent[];
}

/** Manche et tour visés par l'action au moment où l'utilisateur l'a demandée. */
export interface TurnContext {
  roundId: string;
  turnId: string;
}

export type ScoringAction = {
  type: 'CORRECT_ANSWER' | 'INCORRECT_ANSWER' | 'BANK';
  actionId: string;
  expected: TurnContext;
};

export type GameAction =
  | ScoringAction
  | { type: 'START_GAME' }
  | { type: 'PREPARE_ROUND' }
  | { type: 'SET_FINAL_ROUND'; isFinal: boolean }
  | { type: 'START_ROUND' }
  | { type: 'PAUSE_ROUND' }
  | { type: 'RESUME_ROUND' }
  | { type: 'END_ROUND'; reason: 'manual' }
  | { type: 'TICK' }
  | { type: 'UNDO_LAST_ACTION' }
  | { type: 'SELECT_PLAYER'; playerId: string }
  | { type: 'SET_FIRST_PLAYER'; playerId: string }
  | { type: 'ELIMINATE_PLAYER'; playerId: string }
  | { type: 'ADD_PLAYER'; player: NewPlayer }
  | { type: 'REMOVE_PLAYER'; playerId: string }
  | { type: 'UPDATE_PLAYER'; playerId: string; name?: string; color?: string }
  | { type: 'MOVE_PLAYER'; playerId: string; direction: -1 | 1 }
  | { type: 'UPDATE_CONFIG'; config: GameConfig }
  | { type: 'FINISH_GAME' }
  | { type: 'RESET_GAME'; keepSetup: boolean };

export type GameErrorCode =
  | 'invalid_status'
  | 'no_active_round'
  | 'round_not_running'
  | 'round_not_paused'
  | 'round_expired'
  | 'stale_action'
  | 'duplicate_action'
  | 'nothing_to_bank'
  | 'cap_reached'
  | 'nothing_to_undo'
  | 'invalid_config'
  | 'invalid_player'
  | 'player_limit'
  | 'not_enough_players'
  | 'numeric_overflow';

/** Résultat d'un gestionnaire : un nouvel état, ou un refus sans mutation. */
export type Outcome = GameState | GameErrorCode;

export interface TransitionResult {
  state: GameState;
  events: GameEvent[];
  error: GameErrorCode | null;
}
