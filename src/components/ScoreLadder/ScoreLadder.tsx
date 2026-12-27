import { formatPoints } from '../../application/metrics';
import { potentialPoints } from '../../domain/scoring/scoring-engine';
import { useGame } from '../../hooks/useGame';
import { Panel } from '../common/ui';

const rungStyle = (level: number, current: number) => {
  if (level === current) return 'bg-gold text-stage font-bold';
  return level < current ? 'bg-raised text-gold' : 'text-muted';
};

export function ScoreLadder() {
  const { state } = useGame();
  const round = state.currentRound;
  if (!round) return null;
  const { chainValues, roundBankCap } = round.config;
  const levels = [0, ...chainValues].map((value, level) => ({ value, level })).reverse();
  const progress = Math.min(100, (round.bankedPoints / roundBankCap) * 100);

  return (
    <Panel title="Chaîne">
      <ol className="space-y-1">
        {levels.map(({ value, level }) => (
          <li
            key={level}
            aria-current={level === round.chainLevel ? 'step' : undefined}
            className={`flex justify-between rounded-md px-3 py-1 ${rungStyle(level, round.chainLevel)}`}
          >
            <span className="opacity-70">{level}</span>
            <span>{formatPoints(value)}</span>
          </li>
        ))}
      </ol>
      <dl className="mt-4 grid grid-cols-2 gap-y-1">
        <dt className="text-muted">Potentiel</dt>
        <dd data-testid="potentiel" className="text-right text-lg font-semibold">
          {formatPoints(potentialPoints(round.chainContributions))}
        </dd>
        <dt className="text-muted">Banque</dt>
        <dd data-testid="banque-manche" className="text-right text-lg font-semibold text-gold">
          {formatPoints(round.bankedPoints)}
        </dd>
        <dt className="text-muted">Plafond</dt>
        <dd className="text-right">{formatPoints(roundBankCap)}</dd>
      </dl>
      <div
        role="progressbar"
        aria-label="Progression vers le plafond"
        aria-valuenow={Math.round(progress)}
        aria-valuemin={0}
        aria-valuemax={100}
        className="mt-2 h-2 overflow-hidden rounded-full bg-stage"
      >
        <div className="h-full bg-gold" style={{ width: `${progress}%` }} />
      </div>
    </Panel>
  );
}
