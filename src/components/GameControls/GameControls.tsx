import { useState } from 'react';
import { NOT_AVAILABLE, formatPoints, formatValue } from '../../application/metrics';
import type { RoundState } from '../../domain/game/game.types';
import { activePlayers, nextActivePlayerId } from '../../domain/players/turn-manager';
import { potentialPoints } from '../../domain/scoring/scoring-engine';
import { derivePlayerMetrics, emptyStatistics } from '../../domain/statistics/statistics-engine';
import { useGame } from '../../hooks/useGame';
import { useKeyboardShortcuts } from '../../hooks/useKeyboardShortcuts';
import { Button, ConfirmButton, Panel, PlayerDot, useReleaseAfterPointer } from '../common/ui';
import { ConfigurationDialog } from '../GameConfiguration/GameConfiguration';

const CLOCK_ACTIONS = {
  ready: { label: 'Démarrer la manche', type: 'START_ROUND' },
  running: { label: 'Mettre en pause', type: 'PAUSE_ROUND' },
  paused: { label: 'Reprendre', type: 'RESUME_ROUND' },
} as const;

function ActivePlayer({ round }: { round: RoundState }) {
  const { state } = useGame();
  const players = activePlayers(state.players);
  const player = players.find((p) => p.id === round.activePlayerId);
  if (!player) return null;
  const next = players.find((p) => p.id === nextActivePlayerId(state.players, player.id));
  const stats = derivePlayerMetrics(round.statistics[player.id] ?? emptyStatistics());
  return (
    <div className="rounded-lg border-2 bg-stage p-4 text-center" style={{ borderColor: player.color }}>
      <p className="text-sm text-muted">
        Au tour de · position {players.indexOf(player) + 1} / {players.length}
      </p>
      <p data-testid="joueur-actif" className="flex items-center justify-center gap-2 text-3xl font-bold">
        <PlayerDot color={player.color} />
        {player.name}
      </p>
      <p className="text-sm text-muted">Ensuite : {next?.name ?? NOT_AVAILABLE}</p>
      <p className="mt-2 text-sm">
        Cette manche : {stats.correctAnswers} bonnes · {stats.incorrectAnswers} mauvaises ·{' '}
        {formatValue(stats.successRate, 'percent')} · {formatPoints(stats.totalBankedPoints)} banqués
      </p>
    </div>
  );
}

function ScoringButtons({ round }: { round: RoundState }) {
  const { score, dispatch } = useGame();
  const isRunning = round.status === 'running';
  const clock = round.status === 'ended' ? null : CLOCK_ACTIONS[round.status];
  useKeyboardShortcuts({
    ArrowRight: () => isRunning && score('CORRECT_ANSWER'),
    ArrowLeft: () => isRunning && score('INCORRECT_ANSWER'),
    KeyB: () => isRunning && score('BANK'),
    Space: () => clock && dispatch({ type: clock.type }),
  });
  const big = 'flex flex-col items-center py-6 text-lg';
  const hint = (text: string) => (
    <kbd aria-hidden="true" className="text-xs opacity-75">
      {text}
    </kbd>
  );
  return (
    <>
      <div className="grid grid-cols-3 gap-2">
        <Button tone="bad" className={big} disabled={!isRunning} onClick={() => score('INCORRECT_ANSWER')}>
          Mauvaise réponse {hint('←')}
        </Button>
        <Button
          tone="gold"
          className={big}
          disabled={!isRunning || potentialPoints(round.chainContributions) === 0}
          onClick={() => score('BANK')}
        >
          Banque {hint('B')}
        </Button>
        <Button tone="good" className={big} disabled={!isRunning} onClick={() => score('CORRECT_ANSWER')}>
          Bonne réponse {hint('→')}
        </Button>
      </div>
      <div className="flex flex-wrap gap-2">
        {clock && (
          <Button className="grow" onClick={() => dispatch({ type: clock.type })}>
            {clock.label} <span aria-hidden="true" className="text-xs text-muted">Espace</span>
          </Button>
        )}
        <Button disabled={round.status !== 'paused' || round.undoStack.length === 0} onClick={() => dispatch({ type: 'UNDO_LAST_ACTION' })}>
          Annuler la dernière action
        </Button>
        {round.status !== 'ready' && (
          <ConfirmButton
            label="Terminer la manche"
            question="Terminer la manche maintenant ?"
            onConfirm={() => dispatch({ type: 'END_ROUND', reason: 'manual' })}
          >
            <p>Les gains non sécurisés seront perdus. Une manche close ne peut plus être corrigée.</p>
          </ConfirmButton>
        )}
      </div>
    </>
  );
}

function RoundSetup({ round }: { round: RoundState }) {
  const { state, dispatch } = useGame();
  const [isConfiguring, setConfiguring] = useState(false);
  const { handlers, release } = useReleaseAfterPointer();
  const canSelect = round.status === 'ready' || round.status === 'paused';
  const type = round.status === 'ready' ? 'SET_FIRST_PLAYER' : 'SELECT_PLAYER';
  return (
    <div className="flex flex-wrap items-center gap-3">
      <label className="flex items-center gap-2" {...handlers}>
        Joueur actif
        <select
          value={round.activePlayerId}
          disabled={!canSelect}
          onChange={(event) => {
            dispatch({ type, playerId: event.target.value });
            release(event.target);
          }}
        >
          {activePlayers(state.players).map((player) => (
            <option key={player.id} value={player.id}>
              {player.name}
            </option>
          ))}
        </select>
      </label>
      {round.status === 'ready' && (
        <>
          <label className="flex items-center gap-2" {...handlers}>
            <input
              type="checkbox"
              checked={round.isFinalRound}
              onChange={(event) => {
                dispatch({ type: 'SET_FINAL_ROUND', isFinal: event.target.checked });
                release(event.target);
              }}
            />
            Dernière manche collective (×{round.config.finalRoundMultiplier})
          </label>
          <Button onClick={() => setConfiguring(true)}>Configuration</Button>
        </>
      )}
      {isConfiguring && (
        <ConfigurationDialog onClose={() => setConfiguring(false)} />
      )}
    </div>
  );
}

export function GameControls() {
  const { state } = useGame();
  const round = state.currentRound;
  if (!round) return null;
  return (
    <Panel title={`Manche ${round.number}`}>
      <div className="flex flex-col gap-4">
        <ActivePlayer round={round} />
        <ScoringButtons round={round} />
        <RoundSetup round={round} />
      </div>
    </Panel>
  );
}
