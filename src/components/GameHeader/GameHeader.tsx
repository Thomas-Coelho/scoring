import { formatPoints } from '../../application/metrics';
import { displayedRound } from '../../application/selectors';
import type { GameState } from '../../domain/game/game.types';
import { activePlayers } from '../../domain/players/turn-manager';
import { useGame } from '../../hooks/useGame';
import { Timer } from '../Timer/Timer';

const ROUND_LABELS = { ready: 'Manche prête', running: 'Manche en cours', paused: 'En pause', ended: 'Terminée' };
const GAME_LABELS = {
  configuration: 'Configuration',
  in_progress: 'En cours',
  between_rounds: 'Entre deux manches',
  finished: 'Partie terminée',
};

const statusLabel = (state: GameState) =>
  state.currentRound ? ROUND_LABELS[state.currentRound.status] : GAME_LABELS[state.status];

function Stat({ label, value, testId }: { label: string; value: string; testId?: string }) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd data-testid={testId} className="text-xl font-semibold">
        {value}
      </dd>
    </div>
  );
}

export function GameHeader() {
  const { state } = useGame();
  const round = displayedRound(state);
  return (
    <header className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line bg-panel px-5 py-3">
      <h1 className="text-xl font-bold tracking-tight">
        Chain Scoring <span className="text-gold">Simulator</span>
      </h1>
      <Timer />
      <dl className="flex flex-wrap gap-6">
        <Stat label="Manche" value={round ? String(round.number) : '—'} />
        <Stat label="Joueurs actifs" value={String(activePlayers(state.players).length)} />
        <Stat label="Multiplicateur" value={`×${round?.multiplier ?? state.config.defaultMultiplier}`} />
        <Stat label="Cagnotte collective" value={formatPoints(state.prizePool)} testId="cagnotte" />
        <Stat label="État" value={statusLabel(state)} />
      </dl>
    </header>
  );
}
