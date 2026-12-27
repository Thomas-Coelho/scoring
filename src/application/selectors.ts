import type { GameState, RoundState } from '../domain/game/game.types';
import { inTurnOrder } from '../domain/players/turn-manager';
import type { Player } from '../domain/players/player.types';
import { playedRounds } from '../domain/rounds/round-manager';
import {
  derivePlayerMetrics,
  emptyStatistics,
  sumPlayerStatistics,
} from '../domain/statistics/statistics-engine';
import type { PlayerMetrics } from '../domain/statistics/statistics.types';

export type Scope = 'round' | 'game';

/** La manche en cours, sinon la dernière terminée. */
export const displayedRound = (state: GameState): RoundState | null =>
  state.currentRound ?? state.completedRounds.at(-1) ?? null;

export function roundsInScope(state: GameState, scope: Scope): RoundState[] {
  if (scope === 'game') return playedRounds(state);
  const round = displayedRound(state);
  return round ? [round] : [];
}

export interface PlayerRow {
  player: Player;
  metrics: PlayerMetrics;
}

export function playerRows(state: GameState, rounds: RoundState[]): PlayerRow[] {
  const totals = sumPlayerStatistics(rounds);
  return inTurnOrder(state.players).map((player) => ({
    player,
    metrics: derivePlayerMetrics(totals[player.id] ?? emptyStatistics()),
  }));
}

export interface TimePoint {
  time: number;
  potential: number;
  bank: number;
  prize: number;
}

/** Entrées qui ne modifient aucun montant : elles ne tracent pas de point. */
const SILENT_EVENTS: ReadonlySet<string> = new Set([
  'round_paused',
  'round_resumed',
  'player_selected',
  'player_eliminated',
]);

/** Courbes en temps de jeu actif (secondes), sans les actions annulées. */
export function timeSeries(state: GameState, scope: Scope): TimePoint[] {
  const rounds = roundsInScope(state, scope);
  const offsets = new Map<number, number>();
  rounds.reduce((offset, round) => {
    offsets.set(round.number, offset);
    return offset + round.elapsedActiveTimeMs;
  }, 0);
  const initialPrize =
    scope === 'game' ? 0 : state.completedRounds.filter((r) => r.number < (rounds[0]?.number ?? 0))
      .reduce((total, r) => total + r.bankedPoints * r.multiplier, 0);
  const points = state.history
    .filter((event) => !event.isReverted && offsets.has(event.roundNumber) && !SILENT_EVENTS.has(event.type))
    .map((event) => ({
      time: Math.round(((offsets.get(event.roundNumber) ?? 0) + event.elapsedMs) / 100) / 10,
      potential: event.potentialAfter,
      bank: event.bankAfter,
      prize: event.prizePoolAfter,
    }));
  return [{ time: 0, potential: 0, bank: 0, prize: initialPrize }, ...points];
}
