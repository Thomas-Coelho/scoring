import type { GameState, RoundState } from '../domain/game/game.types';
import { playedRounds } from '../domain/rounds/round-manager';
import { validateConfig, type GameConfig } from '../domain/scoring/scoring-config';
import { collectiveStatistics, sumPlayerStatistics } from '../domain/statistics/statistics-engine';
import { COLLECTIVE_METRICS, PLAYER_METRICS } from './metrics';
import { configSchema } from './schemas';
import { playerRows } from './selectors';

type Cell = string | number | boolean | null;

const SEPARATOR = ';';
const BOM = '﻿';
const CONFIG_TYPE = 'chain-scoring-config';

/** Neutralise les formules de tableur, puis échappe séparateurs et guillemets. */
export function csvCell(value: Cell): string {
  if (value === null) return '';
  // Virgule décimale : la forme qu'un tableur en français lit comme un nombre.
  if (typeof value === 'number') return String(value).replace('.', ',');
  if (typeof value !== 'string') return String(value);
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[";\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

const toCsv = (rows: Cell[][]): string =>
  BOM + rows.map((row) => row.map(csvCell).join(SEPARATOR)).join('\r\n');

const scopes = (state: GameState): { label: string; rounds: RoundState[] }[] => [
  ...playedRounds(state).map((round) => ({ label: `Manche ${round.number}`, rounds: [round] })),
  { label: 'Partie', rounds: playedRounds(state) },
];

export function playersCsv(state: GameState): string {
  // Le CSV porte la valeur brute : l'en-tête des durées nomme donc l'unité.
  const labels = PLAYER_METRICS.map((m) => (m.format === 'seconds' ? `${m.label} (ms)` : m.label));
  const header = ['Portée', 'Joueur', 'Statut', ...labels];
  const rows = scopes(state).flatMap(({ label, rounds }) =>
    playerRows(state, rounds).map(({ player, metrics }): Cell[] => [
      label,
      player.name,
      player.status === 'active' ? 'Actif' : 'Éliminé',
      ...PLAYER_METRICS.map((m) => metrics[m.key]),
    ]),
  );
  return toCsv([header, ...rows]);
}

export function collectiveCsv(state: GameState): string {
  const header = [
    'Portée',
    'Durée (s)',
    'Plafond',
    'Multiplicateur',
    'Échelle',
    ...COLLECTIVE_METRICS.map((m) => m.label),
    'Cagnotte collective',
  ];
  const rows = scopes(state).map(({ label, rounds }): Cell[] => {
    const totals = collectiveStatistics(rounds);
    const [round] = label === 'Partie' ? [] : rounds;
    return [
      label,
      round ? round.durationMs / 1_000 : null,
      round?.config.roundBankCap ?? null,
      round?.multiplier ?? null,
      round?.config.chainValues.join(' / ') ?? null,
      ...COLLECTIVE_METRICS.map((m) => totals[m.key]),
      label === 'Partie' ? state.prizePool : null,
    ];
  });
  return toCsv([header, ...rows]);
}

export function historyCsv(state: GameState): string {
  const names = new Map(state.players.map((p) => [p.id, p.name]));
  const first = state.history[0];
  if (!first) return toCsv([['id']]);
  const keys = Object.keys(first) as (keyof typeof first)[];
  const rows = state.history.map((event): Cell[] => [
    ...keys.map((key) => event[key]),
    event.playerId ? (names.get(event.playerId) ?? '') : '',
  ]);
  return toCsv([[...keys, 'playerName'], ...rows]);
}

export function gameJson(state: GameState, date: Date): string {
  const withoutUndo = (round: RoundState) => ({ ...round, undoStack: [] });
  const rounds = playedRounds(state);
  return JSON.stringify(
    {
      type: 'chain-scoring-game',
      version: 1,
      exportedAt: date.toISOString(),
      game: {
        ...state,
        currentRound: state.currentRound && withoutUndo(state.currentRound),
        completedRounds: state.completedRounds.map(withoutUndo),
      },
      statistics: {
        players: sumPlayerStatistics(rounds),
        rounds: rounds.map((round) => ({ number: round.number, ...collectiveStatistics([round]) })),
        total: collectiveStatistics(rounds),
      },
    },
    null,
    2,
  );
}

export const configJson = (config: GameConfig): string =>
  JSON.stringify({ type: CONFIG_TYPE, version: 1, config }, null, 2);

export type ConfigImport = { ok: true; config: GameConfig } | { ok: false; errors: string[] };

export function parseConfigJson(text: string): ConfigImport {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, errors: ['Ce fichier n’est pas un JSON valide.'] };
  }
  const envelope = data as { type?: unknown; version?: unknown; config?: unknown } | null;
  if (envelope?.type !== CONFIG_TYPE || envelope.version !== 1) {
    return { ok: false, errors: ['Ce fichier n’est pas une configuration Chain Scoring (version 1).'] };
  }
  const parsed = configSchema.safeParse(envelope.config);
  if (!parsed.success) return { ok: false, errors: ['La configuration est incomplète ou mal typée.'] };
  const errors = validateConfig(parsed.data);
  return errors.length > 0 ? { ok: false, errors } : { ok: true, config: parsed.data };
}
