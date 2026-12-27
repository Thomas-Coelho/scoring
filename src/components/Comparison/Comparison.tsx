import { useSyncExternalStore } from 'react';
import { formatPoints, formatValue, type ValueFormat } from '../../application/metrics';
import { collectiveStatistics } from '../../domain/statistics/statistics-engine';
import type { CollectiveStatistics } from '../../domain/statistics/statistics.types';
import type { GameConfig } from '../../domain/scoring/scoring-config';
import { useGame } from '../../hooks/useGame';
import { ConfirmButton } from '../common/ui';

const COMPARED: { key: keyof CollectiveStatistics; label: string; format: ValueFormat }[] = [
  { key: 'bankedPoints', label: 'Banqués', format: 'points' },
  { key: 'successRate', label: 'Réussite', format: 'percent' },
  { key: 'securingEfficiency', label: 'Efficacité', format: 'percent' },
  { key: 'capAttainment', label: 'Objectif', format: 'percent' },
  { key: 'pointsPerMinute', label: 'Points/min', format: 'rate' },
  { key: 'lostOnError', label: 'Perdus erreur', format: 'points' },
  { key: 'lostOnTimeout', label: 'Perdus clôture', format: 'points' },
  { key: 'maxChainLevel', label: 'Chaîne max', format: 'count' },
];

interface Row {
  label: string;
  config: GameConfig;
  settings: string;
  totals: CollectiveStatistics;
  prize: number;
}

function ComparisonTable({ name, rows }: { name: string; rows: Row[] }) {
  const headers = ['Scénario', 'Réglages', 'Échelle', 'Plafond', ...COMPARED.map((c) => c.label), 'Cagnotte'];
  return (
    <div className="overflow-x-auto">
      <table aria-label={name} className="w-full text-sm">
        <thead>
          <tr>
            {headers.map((header) => (
              <th key={header} scope="col">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label}>
              <td>{row.label}</td>
              <td>{row.settings}</td>
              <td>{row.config.chainValues.map(formatPoints).join(' / ')}</td>
              <td>{formatPoints(row.config.roundBankCap)}</td>
              {COMPARED.map((column) => (
                <td key={column.key}>{formatValue(row.totals[column.key], column.format)}</td>
              ))}
              <td>{formatPoints(row.prize)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Comparison() {
  const { state, controller } = useGame();
  const archive = useSyncExternalStore(controller.subscribe, controller.getArchive);
  const rounds: Row[] = state.completedRounds.map((round) => ({
    label: `Manche ${round.number}`,
    config: round.config,
    settings: `${round.durationMs / 1_000} s · ×${round.multiplier}`,
    totals: collectiveStatistics([round]),
    prize: round.bankedPoints * round.multiplier,
  }));
  const games: Row[] = archive.map((game, index) => ({
    label: `${new Date(game.savedAt).toLocaleString('fr-FR')} (#${archive.length - index})`,
    config: game.config,
    settings: `${game.playerCount} joueurs · ${game.roundCount} manche(s)`,
    totals: game.totals,
    prize: game.prizePool,
  }));

  return (
    <div className="space-y-5">
      <section>
        <h3 className="mb-2 font-semibold">Manches de cette partie</h3>
        <ComparisonTable name="Comparaison des manches" rows={rounds} />
        {rounds.length === 0 && <p className="p-3 text-muted">Disponible après la première manche.</p>}
      </section>
      <section>
        <h3 className="mb-2 font-semibold">Parties précédentes</h3>
        {games.length === 0 ? (
          <p className="text-muted">Une partie terminée ou réinitialisée apparaît ici, avec ses derniers réglages.</p>
        ) : (
          <>
            <ComparisonTable name="Comparaison des parties" rows={games} />
            <ConfirmButton
              label="Effacer l’archive"
              question="Effacer les parties archivées ?"
              className="mt-2"
              onConfirm={() => controller.clearArchive()}
            />
          </>
        )}
      </section>
    </div>
  );
}
