import { useEffect, useState } from 'react';
import { displayedRound } from '../../application/selectors';
import { formatClock, remainingAt, timerPhase } from '../../domain/timer/timer-engine';
import { useGame } from '../../hooks/useGame';

const REFRESH_MS = 100;
const PHASE_STYLES = { normal: 'text-ink', warning: 'text-gold', critical: 'text-[#ff6b6f] final-seconds' } as const;
const PHASE_LABELS = { normal: 'Normal', warning: 'Avertissement', critical: 'Critique' } as const;

/**
 * Affichage seulement : le temps restant vient de l'horloge monotone ;
 * le rafraîchissement n'en est pas la source.
 */
export function Timer() {
  const { state, controller, dispatch } = useGame();
  const round = displayedRound(state);
  const [, setFrame] = useState(0);
  const isRunning = round?.status === 'running';
  const remaining = round
    ? remainingAt(round, controller.now())
    : state.config.initialRoundDurationMs;

  useEffect(() => {
    if (!isRunning || !round) return undefined;
    const refresh = () => {
      if (remainingAt(round, controller.now()) <= 0) dispatch({ type: 'TICK' });
      setFrame((frame) => frame + 1);
    };
    const timer = window.setInterval(refresh, REFRESH_MS);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [isRunning, round, controller, dispatch]);

  const phase = timerPhase(remaining);
  return (
    <div>
      <div role="timer" aria-label="Temps restant" className={`text-5xl font-bold ${PHASE_STYLES[phase]}`}>
        {formatClock(remaining)}
      </div>
      <div className="text-xs text-muted">
        {round?.status === 'paused' ? 'En pause' : PHASE_LABELS[phase]}
      </div>
    </div>
  );
}
