import { formatPoints, formatValue } from '../../application/metrics';
import type { PlayerRow } from '../../application/selectors';
import { isBetweenRounds } from '../../domain/game/setup-actions';
import { activePlayers } from '../../domain/players/turn-manager';
import { MIN_PLAYERS } from '../../domain/players/player.types';
import { useGame } from '../../hooks/useGame';
import { ConfirmButton, PlayerDot } from '../common/ui';

export function PlayerCard({ row: { player, metrics } }: { row: PlayerRow }) {
  const { state, dispatch } = useGame();
  const isActive = state.currentRound?.activePlayerId === player.id;
  const isOut = player.status === 'eliminated';
  const canEliminate =
    !isOut &&
    isBetweenRounds(state) &&
    state.completedRounds.length > 0 &&
    activePlayers(state.players).length > MIN_PLAYERS;

  return (
    <article
      aria-label={player.name}
      aria-current={isActive || undefined}
      className={`shrink-0 rounded-lg border p-3 ${isActive ? 'border-gold bg-raised' : 'border-line'} ${isOut ? 'opacity-55' : ''}`}
    >
      <div className="flex items-center gap-2">
        <PlayerDot color={player.color} />
        <h3 className="truncate font-semibold">{player.name}</h3>
        <span className="ml-auto text-xs text-muted">{isOut ? 'Éliminé' : isActive ? 'À lui de jouer' : 'Actif'}</span>
      </div>
      <dl className="mt-1 grid grid-cols-5 gap-x-2 text-center text-xs">
        {[
          ['Bonnes', String(metrics.correctAnswers)],
          ['Mauv.', String(metrics.incorrectAnswers)],
          ['Réussite', formatValue(metrics.successRate, 'percent')],
          ['Banqués', formatPoints(metrics.totalBankedPoints)],
          ['Perdus', formatPoints(metrics.lostPointsOnError)],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-muted">{label}</dt>
            <dd className="text-sm font-medium">{value}</dd>
          </div>
        ))}
      </dl>
      {canEliminate && (
        <ConfirmButton
          label="Éliminer"
          accessibleName={`Éliminer ${player.name}`}
          question={`Éliminer ${player.name} ?`}
          className="mt-2 w-full py-1 text-sm"
          onConfirm={() => dispatch({ type: 'ELIMINATE_PLAYER', playerId: player.id })}
        >
          <p>L’élimination vaut pour toute la suite de la partie. Ses statistiques sont conservées.</p>
        </ConfirmButton>
      )}
    </article>
  );
}
