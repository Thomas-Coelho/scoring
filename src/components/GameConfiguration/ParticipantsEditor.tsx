import { useState } from 'react';
import { MAX_NAME_LENGTH, MAX_PLAYERS, MIN_PLAYERS, colorAt, type Player } from '../../domain/players/player.types';
import { inTurnOrder } from '../../domain/players/turn-manager';
import { useGame } from '../../hooks/useGame';
import { Button } from '../common/ui';

/** Saisie libre, validée à la sortie du champ ou avec Entrée. */
function NameInput({ player, position }: { player: Player; position: number }) {
  const { dispatch } = useGame();
  const [draft, setDraft] = useState(player.name);
  const [source, setSource] = useState(player.name);
  if (source !== player.name) {
    setSource(player.name);
    setDraft(player.name);
  }
  const commit = () => {
    if (draft === player.name) return;
    if (!dispatch({ type: 'UPDATE_PLAYER', playerId: player.id, name: draft })) setDraft(player.name);
  };
  return (
    <input
      aria-label={`Nom du participant ${position}`}
      className="grow"
      maxLength={MAX_NAME_LENGTH}
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') commit();
      }}
    />
  );
}

export function ParticipantsEditor() {
  const { state, dispatch } = useGame();
  const players = inTurnOrder(state.players);
  const isBeforeStart = state.status === 'configuration';

  const add = () => {
    const taken = new Set(players.map((p) => p.id));
    const names = new Set(players.map((p) => p.name));
    let index = 1;
    while (taken.has(`p${index}`) || names.has(`Joueur ${index}`)) index += 1;
    dispatch({ type: 'ADD_PLAYER', player: { id: `p${index}`, name: `Joueur ${index}`, color: colorAt(index - 1) } });
  };

  return (
    <div className="space-y-2">
      <ul className="space-y-2">
        {players.map((player, index) => (
          <li key={player.id} className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1 text-xs text-muted">
              <input
                type="radio"
                name="first-player"
                aria-label={`${player.name} commence`}
                checked={state.firstPlayerId === player.id}
                disabled={player.status === 'eliminated'}
                onChange={() => dispatch({ type: 'SET_FIRST_PLAYER', playerId: player.id })}
              />
              1er
            </label>
            <input
              type="color"
              aria-label={`Couleur de ${player.name}`}
              value={player.color}
              onChange={(event) => dispatch({ type: 'UPDATE_PLAYER', playerId: player.id, color: event.target.value })}
            />
            <NameInput player={player} position={index + 1} />
            <Button
              aria-label={`Monter ${player.name}`}
              disabled={index === 0}
              onClick={() => dispatch({ type: 'MOVE_PLAYER', playerId: player.id, direction: -1 })}
            >
              ↑
            </Button>
            <Button
              aria-label={`Descendre ${player.name}`}
              disabled={index === players.length - 1}
              onClick={() => dispatch({ type: 'MOVE_PLAYER', playerId: player.id, direction: 1 })}
            >
              ↓
            </Button>
            {isBeforeStart && (
              <Button
                aria-label={`Supprimer ${player.name}`}
                disabled={players.length <= MIN_PLAYERS}
                onClick={() => dispatch({ type: 'REMOVE_PLAYER', playerId: player.id })}
              >
                ✕
              </Button>
            )}
          </li>
        ))}
      </ul>
      {isBeforeStart && (
        <Button disabled={players.length >= MAX_PLAYERS} onClick={add}>
          Ajouter un participant
        </Button>
      )}
    </div>
  );
}
