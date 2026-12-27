import { createInitialState, reduceGame } from '../domain/game/game-reducer';
import type { GameAction, GameState, TransitionResult } from '../domain/game/game.types';
import { collectiveStatistics } from '../domain/statistics/statistics-engine';
import type { CollectiveStatistics } from '../domain/statistics/statistics.types';
import type { GameConfig } from '../domain/scoring/scoring-config';
import type { Clock } from '../domain/timer/timer-engine';
import { SAVE_KEY, loadGame, serializeSave } from './persistence';

export const ARCHIVE_KEY = 'chain-scoring:archive';
const ARCHIVE_LIMIT = 20;

/** Résumé d'une partie passée, pour comparer des équilibrages (§1). */
export interface ArchivedGame {
  id: string;
  savedAt: string;
  config: GameConfig;
  playerCount: number;
  roundCount: number;
  prizePool: number;
  totals: CollectiveStatistics;
}

export interface GameController {
  getState(): GameState;
  getStorageIssue(): string | null;
  getArchive(): ArchivedGame[];
  clearArchive(): void;
  dispatch(action: GameAction): TransitionResult;
  subscribe(listener: () => void): () => void;
  save(): void;
  reportExternalChange(): void;
  now(): number;
}

interface Dependencies {
  clock: Clock;
  storage: Storage;
  createId: () => string;
  date: () => Date;
}

function readArchive(storage: Storage): ArchivedGame[] {
  try {
    const data: unknown = JSON.parse(storage.getItem(ARCHIVE_KEY) ?? '[]');
    return Array.isArray(data) ? (data as ArchivedGame[]).filter((game) => game?.totals && game.config) : [];
  } catch (error) {
    console.error('Archive illisible, ignorée', error);
    return [];
  }
}

const summarize = (state: GameState, date: Date): ArchivedGame => ({
  id: state.id,
  savedAt: date.toISOString(),
  config: state.config,
  playerCount: state.players.length,
  roundCount: state.completedRounds.length,
  prizePool: state.prizePool,
  totals: collectiveStatistics(state.completedRounds),
});

export function createGameController({ clock, storage, createId, date }: Dependencies): GameController {
  const loaded = loadGame(storage);
  let state = loaded.state ?? createInitialState({ id: createId() });
  let issue = loaded.issue;
  let archive = readArchive(storage);
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((listener) => listener());
  let hasUnsaved = false;

  const write = (key: string, value: () => string): boolean => {
    try {
      storage.setItem(key, value());
      return true;
    } catch (error) {
      console.error('Écriture locale impossible', error);
      issue = 'La partie ne peut pas être sauvegardée dans ce navigateur.';
      return false;
    }
  };
  const persist = () => {
    hasUnsaved = !write(SAVE_KEY, () => serializeSave(state, clock.now(), date()));
  };
  /**
   * Chaque action est déjà enregistrée. Ensuite, seul un chronomètre qui tourne change :
   * un onglet resté inactif ne doit pas écraser la sauvegarde d'un autre.
   */
  const save = () => {
    if (state.currentRound?.status !== 'running' && !hasUnsaved) return;
    const previousIssue = issue;
    persist();
    if (issue !== previousIssue) notify();
  };
  const storeArchive = (games: ArchivedGame[]) => {
    archive = games;
    write(ARCHIVE_KEY, () => JSON.stringify(archive));
  };
  const archiveGame = (game: GameState) => {
    if (game.completedRounds.length === 0) return;
    const others = archive.filter((entry) => entry.id !== game.id);
    storeArchive([summarize(game, date()), ...others].slice(0, ARCHIVE_LIMIT));
  };

  return {
    getState: () => state,
    getStorageIssue: () => issue,
    getArchive: () => archive,
    clearArchive: () => {
      storeArchive([]);
      notify();
    },
    dispatch(action) {
      const previous = state;
      // Un nouvel identifiant évite que deux parties successives partagent leur archive.
      const result = reduceGame(previous, action, clock.now());
      if (result.state === previous) return result;
      state = action.type === 'RESET_GAME' ? { ...result.state, id: createId() } : result.state;
      if (action.type === 'RESET_GAME') archiveGame(previous);
      if (action.type === 'FINISH_GAME' && !result.error) archiveGame(state);
      persist();
      notify();
      return result;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    save,
    reportExternalChange() {
      issue = 'Cette partie vient d’être modifiée dans un autre onglet. N’en utilisez qu’un, puis rechargez.';
      notify();
    },
    now: () => clock.now(),
  };
}
