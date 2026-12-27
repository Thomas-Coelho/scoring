import { playerRows, roundsInScope } from '../../application/selectors';
import { useGame } from '../../hooks/useGame';
import { PlayerCard } from '../PlayerCard/PlayerCard';
import { Panel } from '../common/ui';

export function PlayerList() {
  const { state } = useGame();
  return (
    <Panel title="Participants">
      <div className="flex max-h-[34rem] flex-col gap-2 overflow-y-auto">
        {playerRows(state, roundsInScope(state, 'game')).map((row) => (
          <PlayerCard key={row.player.id} row={row} />
        ))}
      </div>
    </Panel>
  );
}
