import { potentialPoints } from '../scoring/scoring-engine';
import type { LossCause } from '../scoring/scoring.types';
import type { GameState, RoundState } from './game.types';

export type GameEventType =
  | 'round_started'
  | 'round_paused'
  | 'round_resumed'
  | 'correct_answer'
  | 'incorrect_answer'
  | 'manual_bank'
  | 'auto_bank'
  | 'round_ended'
  | 'player_selected'
  | 'player_eliminated'
  | 'correction';

export interface GameEvent {
  id: string;
  /** Partagé par les entrées issues d'une même action. */
  transactionId: string;
  type: GameEventType;
  roundNumber: number;
  turnNumber: number;
  playerId: string | null;
  remainingMs: number;
  elapsedMs: number;
  chainLevelBefore: number;
  chainLevelAfter: number;
  potentialBefore: number;
  potentialAfter: number;
  bankBefore: number;
  bankAfter: number;
  generatedPoints: number;
  securedPoints: number;
  lostPoints: number;
  lossCause: LossCause | null;
  prizePoolAfter: number;
  isReverted: boolean;
}

interface EventInput {
  type: GameEventType;
  transactionId?: string;
  playerId?: string | null;
  before: RoundState;
  after: RoundState;
  generatedPoints?: number;
  securedPoints?: number;
  lostPoints?: number;
  lossCause?: LossCause | null;
}

/** Ajoute une entrée d'historique décrivant le passage de `before` à `after`. */
export function appendEvent(state: GameState, input: EventInput): GameState {
  const { before, after } = input;
  const id = `e${state.history.length + 1}`;
  const event: GameEvent = {
    id,
    transactionId: input.transactionId ?? id,
    type: input.type,
    roundNumber: after.number,
    turnNumber: before.turnNumber,
    playerId: input.playerId ?? null,
    remainingMs: after.remainingMs,
    elapsedMs: after.elapsedActiveTimeMs,
    chainLevelBefore: before.chainLevel,
    chainLevelAfter: after.chainLevel,
    potentialBefore: potentialPoints(before.chainContributions),
    potentialAfter: potentialPoints(after.chainContributions),
    bankBefore: before.bankedPoints,
    bankAfter: after.bankedPoints,
    generatedPoints: input.generatedPoints ?? 0,
    securedPoints: input.securedPoints ?? 0,
    lostPoints: input.lostPoints ?? 0,
    lossCause: input.lossCause ?? null,
    prizePoolAfter: state.prizePool,
    isReverted: false,
  };
  return { ...state, history: [...state.history, event] };
}
