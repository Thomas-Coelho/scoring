import { useState } from 'react';
import { COLLECTIVE_METRICS, formatPoints, formatValue } from '../../application/metrics';
import { activePlayers, openingPlayerId } from '../../domain/players/turn-manager';
import { collectiveStatistics } from '../../domain/statistics/statistics-engine';
import { useGame } from '../../hooks/useGame';
import { Button, ConfirmButton, Panel } from '../common/ui';
import { ConfigurationDialog } from '../GameConfiguration/GameConfiguration';

const END_REASONS = { timeout: 'Temps écoulé', cap_reached: 'Plafond atteint', manual: 'Arrêt manuel' };

export function CollectiveGrid({ totals }: { totals: ReturnType<typeof collectiveStatistics> }) {
  return (
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      {COLLECTIVE_METRICS.map((metric) => (
        <div key={metric.key} className="rounded-md bg-stage p-2">
          <dt className="text-xs text-muted">{metric.label}</dt>
          <dd className="text-lg font-semibold">{formatValue(totals[metric.key], metric.format)}</dd>
        </div>
      ))}
    </dl>
  );
}

function Transition({ nextNumber }: { nextNumber: number }) {
  const { state, dispatch } = useGame();
  const [isConfiguring, setConfiguring] = useState(false);
  return (
    <div className="mt-4 flex flex-wrap items-center gap-3">
      <label className="flex items-center gap-2">
        Premier joueur
        <select
          value={openingPlayerId(state.players, state.firstPlayerId)}
          onChange={(event) => dispatch({ type: 'SET_FIRST_PLAYER', playerId: event.target.value })}
        >
          {activePlayers(state.players).map((player) => (
            <option key={player.id} value={player.id}>
              {player.name}
            </option>
          ))}
        </select>
      </label>
      <Button onClick={() => setConfiguring(true)}>Configuration</Button>
      <ConfirmButton
        label="Terminer la partie"
        question="Terminer la partie ?"
        onConfirm={() => dispatch({ type: 'FINISH_GAME' })}
      />
      <Button tone="gold" className="ml-auto" onClick={() => dispatch({ type: 'PREPARE_ROUND' })}>
        Préparer la manche {nextNumber}
      </Button>
      {isConfiguring && (
        <ConfigurationDialog onClose={() => setConfiguring(false)} />
      )}
    </div>
  );
}

export function RoundSummary() {
  const { state } = useGame();
  const round = state.completedRounds.at(-1);
  if (!round) return null;
  const isFinished = state.status === 'finished';
  const totals = collectiveStatistics(isFinished ? state.completedRounds : [round]);
  return (
    <Panel title={isFinished ? 'Partie terminée' : `Bilan de la manche ${round.number}`}>
      <p className="mb-3">
        {isFinished ? (
          <>
            {state.completedRounds.length} manche(s) · cagnotte finale{' '}
            <strong className="text-gold">{formatPoints(state.prizePool)}</strong>
          </>
        ) : (
          <>
            {END_REASONS[round.endReason ?? 'manual']} · {formatPoints(round.bankedPoints)} × {round.multiplier} ={' '}
            <strong className="text-gold">{formatPoints(round.bankedPoints * round.multiplier)}</strong> ajoutés à la
            cagnotte
          </>
        )}
      </p>
      <CollectiveGrid totals={totals} />
      {isFinished ? (
        <p className="mt-4 text-muted">Exportez les résultats ou réinitialisez depuis l’onglet « Données ».</p>
      ) : (
        <Transition nextNumber={round.number + 1} />
      )}
    </Panel>
  );
}
