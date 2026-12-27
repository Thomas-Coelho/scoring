import { Suspense, lazy, useState } from 'react';
import type { GameController } from './application/game-controller';
import { ActionHistory } from './components/ActionHistory/ActionHistory';
import { Comparison } from './components/Comparison/Comparison';
import { DataPanel } from './components/DataPanel/DataPanel';
import { GameConfiguration } from './components/GameConfiguration/GameConfiguration';
import { GameControls } from './components/GameControls/GameControls';
import { GameHeader } from './components/GameHeader/GameHeader';
import { PlayerList } from './components/PlayerList/PlayerList';
import { RoundSummary } from './components/RoundSummary/RoundSummary';
import { ScoreLadder } from './components/ScoreLadder/ScoreLadder';
import { StatisticsTable } from './components/StatisticsTable/StatisticsTable';
import { keepFocus } from './components/common/ui';
import { GameProvider, useGame } from './hooks/useGame';

/** La bibliothèque de graphiques n'est chargée qu'à l'ouverture de l'onglet. */
const StatisticsCharts = lazy(async () => {
  const module = await import('./components/StatisticsCharts/StatisticsCharts');
  return { default: module.StatisticsCharts };
});

const TABS = [
  { id: 'stats', label: 'Statistiques', Content: StatisticsTable },
  { id: 'charts', label: 'Graphiques', Content: StatisticsCharts },
  { id: 'history', label: 'Historique', Content: ActionHistory },
  { id: 'compare', label: 'Comparaison', Content: Comparison },
  { id: 'data', label: 'Données', Content: DataPanel },
] as const;

function Analysis() {
  const [selected, setSelected] = useState<(typeof TABS)[number]['id']>('stats');
  const { Content, label } = TABS.find((tab) => tab.id === selected) ?? TABS[0];
  return (
    <section className="rounded-xl border border-line bg-panel p-4">
      <div role="tablist" aria-label="Analyse" className="mb-4 flex flex-wrap gap-1 border-b border-line">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={tab.id === selected}
            onMouseDown={keepFocus}
            onClick={() => setSelected(tab.id)}
            className="border-b-2 border-transparent px-4 py-2 text-muted aria-selected:border-gold aria-selected:text-ink"
          >
            {tab.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" aria-label={label}>
        <Suspense fallback={<p className="text-muted">Chargement…</p>}>
          <Content />
        </Suspense>
      </div>
    </section>
  );
}

function Stage() {
  const { state } = useGame();
  if (state.status === 'configuration') {
    return (
      <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
        <GameConfiguration />
        <PlayerList />
      </div>
    );
  }
  const isPlaying = state.status === 'in_progress';
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[14rem_1fr_20rem]">
      {isPlaying ? (
        <>
          <div className="order-2 lg:order-1">
            <ScoreLadder />
          </div>
          <div className="order-1 lg:order-2">
            <GameControls />
          </div>
        </>
      ) : (
        <div className="lg:col-span-2">
          <RoundSummary />
        </div>
      )}
      <div className="order-3">
        <PlayerList />
      </div>
    </div>
  );
}

function Screen() {
  const { notice, storageIssue } = useGame();
  return (
    <div className="mx-auto flex max-w-[96rem] flex-col gap-4 p-3 sm:p-5">
      <GameHeader />
      {storageIssue && (
        <p role="alert" className="rounded-lg border border-gold bg-panel px-4 py-2">
          {storageIssue}
        </p>
      )}
      <p aria-live="polite" className="min-h-5 text-sm text-gold">
        {notice}
      </p>
      <main className="flex flex-col gap-4">
        <Stage />
        <Analysis />
      </main>
    </div>
  );
}

export function App({ controller }: { controller: GameController }) {
  return (
    <GameProvider controller={controller}>
      <Screen />
    </GameProvider>
  );
}
