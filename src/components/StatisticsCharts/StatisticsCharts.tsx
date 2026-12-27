import { useState, type ReactElement } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatPoints } from '../../application/metrics';
import { playerRows, roundsInScope, timeSeries, type Scope } from '../../application/selectors';
import { useGame } from '../../hooks/useGame';
import { SCOPE_OPTIONS, Toggle } from '../common/ui';

const INK = '#a3aecf';
const GRID = '#2b375f';
const SURFACE = '#121a33';
const COLORS = { blue: '#3987e5', aqua: '#199e70', amber: '#c98500', good: '#199e70', bad: '#e5484d' };

const axis = { stroke: GRID, tick: { fill: INK, fontSize: 12 } };
const tooltip = {
  contentStyle: { background: SURFACE, border: `1px solid ${GRID}`, borderRadius: 8 },
  labelStyle: { color: '#eef2ff' },
  itemStyle: { color: '#eef2ff' },
  formatter: (value: unknown) => formatPoints(Number(value)),
};

function Chart({ title, children }: { title: string; children: ReactElement }) {
  return (
    <figure className="rounded-lg border border-line p-3">
      <figcaption>
        <h3 className="mb-2 font-semibold">{title}</h3>
      </figcaption>
      <div className="h-56">
        <ResponsiveContainer width="100%" height="100%">
          {children}
        </ResponsiveContainer>
      </div>
    </figure>
  );
}

const TIME_CHARTS = [
  { key: 'potential', title: 'Gains potentiels', color: COLORS.blue },
  { key: 'bank', title: 'Banque de manche', color: COLORS.amber },
  { key: 'prize', title: 'Cagnotte collective', color: COLORS.aqua },
] as const;

const PLAYER_CHARTS = [
  {
    title: 'Bonnes et mauvaises réponses par joueur',
    isStacked: true,
    series: [
      { key: 'correctAnswers', name: 'Bonnes', color: COLORS.good },
      { key: 'incorrectAnswers', name: 'Mauvaises', color: COLORS.bad },
    ],
  },
  {
    title: 'Points générés, banqués et perdus',
    isStacked: false,
    series: [
      { key: 'generatedPoints', name: 'Générés', color: COLORS.blue },
      { key: 'totalBankedPoints', name: 'Banqués', color: COLORS.amber },
      { key: 'lostPointsOnError', name: 'Perdus sur erreur', color: COLORS.bad },
    ],
  },
  {
    title: 'Contributions sécurisées et perdues',
    isStacked: false,
    series: [
      { key: 'securedContribution', name: 'Sécurisées', color: COLORS.aqua },
      { key: 'lostContribution', name: 'Perdues', color: COLORS.bad },
    ],
  },
] as const;

export function StatisticsCharts() {
  const { state } = useGame();
  const [scope, setScope] = useState<Scope>('game');
  const points = timeSeries(state, scope);
  const players = playerRows(state, roundsInScope(state, scope)).map(({ player, metrics }) => ({
    name: player.name,
    ...metrics,
  }));

  return (
    <div className="space-y-4">
      <Toggle label="Portée des graphiques" value={scope} options={SCOPE_OPTIONS} onChange={setScope} />
      <div className="grid gap-3 xl:grid-cols-3">
        {TIME_CHARTS.map((chart) => (
          <Chart key={chart.key} title={chart.title}>
            <LineChart data={points} margin={{ left: 8, right: 12 }}>
              <CartesianGrid stroke={GRID} vertical={false} />
              <XAxis dataKey="time" type="number" domain={['dataMin', 'dataMax']} unit=" s" {...axis} />
              <YAxis {...axis} tickFormatter={formatPoints} width={56} />
              <Tooltip {...tooltip} labelFormatter={(time) => `${String(time)} s de jeu`} />
              <Line type="stepAfter" dataKey={chart.key} name={chart.title} stroke={chart.color} strokeWidth={2} dot={false} isAnimationActive={false} />
            </LineChart>
          </Chart>
        ))}
      </div>
      {PLAYER_CHARTS.map((chart) => (
        <Chart key={chart.title} title={chart.title}>
          <BarChart data={players} barGap={2}>
            <CartesianGrid stroke={GRID} vertical={false} />
            <XAxis dataKey="name" {...axis} />
            <YAxis {...axis} allowDecimals={false} tickFormatter={formatPoints} width={56} />
            <Tooltip {...tooltip} cursor={{ fill: GRID, opacity: 0.35 }} />
            <Legend formatter={(value) => <span style={{ color: INK }}>{value}</span>} />
            {chart.series.map((series) => (
              <Bar
                key={series.key}
                dataKey={series.key}
                name={series.name}
                fill={series.color}
                stackId={chart.isStacked ? 'answers' : undefined}
                stroke={SURFACE}
                strokeWidth={1}
                maxBarSize={28}
                isAnimationActive={false}
              />
            ))}
          </BarChart>
        </Chart>
      ))}
    </div>
  );
}
