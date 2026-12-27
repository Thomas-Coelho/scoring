import { useCallback, useState } from 'react';
import { useGame } from '../../hooks/useGame';
import { Button, Dialog, Panel } from '../common/ui';
import { ParticipantsEditor } from './ParticipantsEditor';
import { RulesEditor } from './RulesEditor';

export function GameConfiguration({ onPendingChange }: { onPendingChange?: (isPending: boolean) => void }) {
  const { state, dispatch } = useGame();
  const [hasPendingRules, setPendingRules] = useState(false);
  const reportPending = useCallback(
    (isPending: boolean) => {
      setPendingRules(isPending);
      onPendingChange?.(isPending);
    },
    [onPendingChange],
  );
  const isBeforeStart = state.status === 'configuration';

  return (
    <div className="flex flex-col gap-4">
      <Panel title="Ordre de passage">
        <ParticipantsEditor />
      </Panel>
      <Panel title="Règles de scoring">
        <RulesEditor onPendingChange={reportPending} />
      </Panel>
      {isBeforeStart && (
        <div className="flex flex-wrap items-center justify-end gap-3">
          {hasPendingRules && <p className="text-gold">Appliquez ou annulez les règles modifiées.</p>}
          <Button
            tone="gold"
            className="px-8 py-3 text-lg"
            disabled={hasPendingRules}
            onClick={() => dispatch({ type: 'START_GAME' })}
          >
            Démarrer la partie
          </Button>
        </div>
      )}
    </div>
  );
}

/** Configuration entre deux manches ; ne se ferme pas en silence sur des règles non appliquées. */
export function ConfigurationDialog({ onClose }: { onClose: () => void }) {
  const [hasPending, setPending] = useState(false);
  const [isAsking, setAsking] = useState(false);
  return (
    <Dialog title="Configuration de la partie" onClose={() => (hasPending ? setAsking(true) : onClose())}>
      {isAsking && hasPending && (
        <div role="alert" className="sticky top-0 z-10 mb-4 rounded-lg border border-gold bg-raised p-3">
          <p className="mb-2">Des règles modifiées ne sont pas appliquées.</p>
          <div className="flex flex-wrap gap-2">
            <Button tone="bad" onClick={onClose}>
              Abandonner les modifications
            </Button>
            <Button onClick={() => setAsking(false)}>Continuer l’édition</Button>
          </div>
        </div>
      )}
      <GameConfiguration onPendingChange={setPending} />
    </Dialog>
  );
}
