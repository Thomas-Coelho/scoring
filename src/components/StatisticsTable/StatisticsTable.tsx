import { useState } from 'react';
import { PLAYER_METRICS, formatValue } from '../../application/metrics';
import { playerRows, roundsInScope, type PlayerRow, type Scope } from '../../application/selectors';
import { collectiveStatistics } from '../../domain/statistics/statistics-engine';
import type { PlayerMetrics } from '../../domain/statistics/statistics.types';
import { useGame } from '../../hooks/useGame';
import { PlayerDot, SCOPE_OPTIONS, Toggle } from '../common/ui';
import { CollectiveGrid } from '../RoundSummary/RoundSummary';

type SortKey = 'order' | keyof PlayerMetrics;
interface Sort {
  key: SortKey;
  isDescending: boolean;
}

/** Les valeurs indisponibles restent en bas, quel que soit le sens. */
function sortRows(rows: PlayerRow[], { key, isDescending }: Sort): PlayerRow[] {
  if (key === 'order') return rows;
  const direction = isDescending ? -1 : 1;
  return rows.toSorted((a, b) => {
    const x = a.metrics[key];
    const y = b.metrics[key];
    if (x === null || y === null) return Number(x === null) - Number(y === null);
    return (x - y) * direction;
  });
}

export function StatisticsTable() {
  const { state } = useGame();
  const [scope, setScope] = useState<Scope>('game');
  const [sort, setSort] = useState<Sort>({ key: 'order', isDescending: true });
  const rounds = roundsInScope(state, scope);
  const rows = sortRows(playerRows(state, rounds), sort);
  const sortBy = (key: SortKey) =>
    setSort((current) => ({ key, isDescending: current.key === key ? !current.isDescending : true }));
  const ariaSort = (key: SortKey) => {
    if (sort.key !== key) return 'none';
    return sort.isDescending ? 'descending' : 'ascending';
  };

  return (
    <div className="space-y-4">
      <Toggle label="Portée des statistiques" value={scope} options={SCOPE_OPTIONS} onChange={setScope} />
      <div className="overflow-x-auto">
        <table aria-label="Statistiques individuelles" className="w-full text-sm">
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 bg-panel">
                <button type="button" onClick={() => setSort({ key: 'order', isDescending: true })}>
                  Joueur
                </button>
              </th>
              {PLAYER_METRICS.map(({ key, label }) => (
                <th key={key} scope="col" aria-sort={ariaSort(key)}>
                  <button type="button" onClick={() => sortBy(key)}>
                    {label}
                    <span aria-hidden="true">{sort.key === key ? (sort.isDescending ? ' ▼' : ' ▲') : ''}</span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ player, metrics }) => (
              <tr key={player.id} className={player.status === 'eliminated' ? 'text-muted' : ''}>
                <th scope="row" className="sticky left-0 bg-panel">
                  <span className="flex items-center gap-2 text-ink">
                    <PlayerDot color={player.color} />
                    {player.name}
                  </span>
                </th>
                {PLAYER_METRICS.map(({ key, format }) => (
                  <td key={key}>{formatValue(metrics[key], format)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3 className="font-semibold">Statistiques collectives</h3>
      <CollectiveGrid totals={collectiveStatistics(rounds)} />
      {scope === 'game' && <p className="text-muted">Cagnotte collective : {formatValue(state.prizePool, 'points')}</p>}
    </div>
  );
}
