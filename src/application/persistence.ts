import { checkInvariants } from '../domain/game/invariants';
import type { GameState } from '../domain/game/game.types';
import { syncClock } from '../domain/timer/timer-engine';
import { gameStateSchema } from './schemas';

export const SAVE_KEY = 'chain-scoring:save';
export const CORRUPT_KEY = 'chain-scoring:save:corrompue';
export const SAVE_VERSION = 1;

/** Une manche active est enregistrée en pause, au temps restant à cet instant (§19). */
export function serializeSave(state: GameState, now: number, date: Date): string {
  const round = state.currentRound;
  const frozen =
    round?.status === 'running'
      ? { ...state, currentRound: { ...syncClock(round, now), status: 'paused' as const, clockAnchorMs: null } }
      : state;
  return JSON.stringify({ version: SAVE_VERSION, savedAt: date.toISOString(), state: frozen });
}

function parseSave(raw: string): GameState | null {
  try {
    const data = JSON.parse(raw) as { version?: unknown; state?: unknown };
    if (data.version !== SAVE_VERSION) return null;
    const parsed = gameStateSchema.safeParse(data.state);
    if (!parsed.success || checkInvariants(parsed.data).length > 0) return null;
    return parsed.data;
  } catch {
    // Sauvegarde illisible : l'appelant la met de côté et le signale.
    return null;
  }
}

export function loadGame(storage: Storage): { state: GameState | null; issue: string | null } {
  try {
    const raw = storage.getItem(SAVE_KEY);
    if (raw === null) return { state: null, issue: null };
    const state = parseSave(raw);
    if (state) return { state, issue: null };
    storage.setItem(CORRUPT_KEY, raw);
    storage.removeItem(SAVE_KEY);
    return { state: null, issue: 'Sauvegarde illisible : une nouvelle partie a été créée (copie conservée).' };
  } catch (error) {
    console.error('Lecture de la sauvegarde impossible', error);
    return { state: null, issue: 'Sauvegarde locale inaccessible dans ce navigateur.' };
  }
}
