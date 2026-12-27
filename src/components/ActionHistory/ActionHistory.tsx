import { useState } from 'react';
import { NOT_AVAILABLE, formatPoints } from '../../application/metrics';
import type { GameEvent, GameEventType } from '../../domain/game/game-events';
import { formatClock } from '../../domain/timer/timer-engine';
import { useGame } from '../../hooks/useGame';

const TYPE_LABELS: Record<GameEventType, string> = {
  round_started: 'Début de manche',
  round_paused: 'Pause',
  round_resumed: 'Reprise',
  correct_answer: 'Bonne réponse',
  incorrect_answer: 'Mauvaise réponse',
  manual_bank: 'Banque',
  auto_bank: 'Banque automatique',
  round_ended: 'Fin de manche',
  player_selected: 'Sélection manuelle',
  player_eliminated: 'Élimination',
  correction: 'Correction (annulation)',
};

const CAUSES = { error: 'erreur', timeout: 'chrono', manual: 'arrêt manuel', cap: 'plafond' };

const COLUMNS = [
  'Restant', 'Écoulé', 'Manche', 'Tour', 'Joueur', 'Action', 'Chaîne', 'Potentiel', 'Banque', 'Générés', 'Sécurisés', 'Perdus',
];

const change = (before: number, after: number) => `${formatPoints(before)} → ${formatPoints(after)}`;

function cells(event: GameEvent, playerName: string) {
  return [
    formatClock(event.remainingMs),
    formatClock(event.elapsedMs),
    event.roundNumber,
    event.turnNumber,
    playerName,
    `${TYPE_LABELS[event.type]}${event.isReverted ? ' (annulée)' : ''}`,
    change(event.chainLevelBefore, event.chainLevelAfter),
    change(event.potentialBefore, event.potentialAfter),
    change(event.bankBefore, event.bankAfter),
    formatPoints(event.generatedPoints),
    formatPoints(event.securedPoints),
    `${formatPoints(event.lostPoints)}${event.lossCause ? ` (${CAUSES[event.lossCause]})` : ''}`,
  ];
}

function Filter(props: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <label className="flex items-center gap-2">
      {props.label}
      <select value={props.value} onChange={(event) => props.onChange(event.target.value)}>
        <option value="">Tous</option>
        {props.options.map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function ActionHistory() {
  const { state } = useGame();
  const [player, setPlayer] = useState('');
  const [round, setRound] = useState('');
  const [type, setType] = useState('');
  const names = new Map(state.players.map((p) => [p.id, p.name]));
  const rounds = [...new Set(state.history.map((event) => String(event.roundNumber)))];
  const visible = state.history
    .filter(
      (event) =>
        (!player || event.playerId === player) &&
        (!round || String(event.roundNumber) === round) &&
        (!type || event.type === type),
    )
    .toReversed();

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-4">
        <Filter label="Joueur" value={player} onChange={setPlayer} options={[...names]} />
        <Filter label="Numéro de manche" value={round} onChange={setRound} options={rounds.map((r) => [r, r])} />
        <Filter label="Type d’action" value={type} onChange={setType} options={Object.entries(TYPE_LABELS)} />
      </div>
      <div className="max-h-[28rem] overflow-auto">
        <table aria-label="Historique des actions" className="w-full text-sm">
          <thead className="sticky top-0 bg-panel">
            <tr>
              {COLUMNS.map((column) => (
                <th key={column} scope="col">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((event) => (
              <tr key={event.id} className={event.isReverted ? 'text-muted line-through' : ''}>
                {cells(event, names.get(event.playerId ?? '') ?? NOT_AVAILABLE).map((cell, index) => (
                  <td key={COLUMNS[index]}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {visible.length === 0 && <p className="p-4 text-muted">Aucune action à afficher.</p>}
      </div>
    </div>
  );
}
