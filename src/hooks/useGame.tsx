import { createContext, useCallback, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { GameController } from '../application/game-controller';
import { SAVE_KEY } from '../application/persistence';
import type { GameAction, GameErrorCode, GameState, ScoringAction } from '../domain/game/game.types';

const ERROR_MESSAGES: Record<GameErrorCode, string> = {
  invalid_status: 'Action impossible à ce stade de la partie.',
  no_active_round: 'Aucune manche en cours.',
  round_not_running: 'Le chronomètre est arrêté.',
  round_not_paused: 'Mettez la manche en pause pour corriger.',
  round_expired: 'Temps écoulé : l’action n’a pas été prise en compte.',
  stale_action: 'Action ignorée : le tour avait déjà changé.',
  duplicate_action: 'Action déjà enregistrée.',
  nothing_to_bank: 'Rien à mettre en banque.',
  cap_reached: 'Plafond atteint : plus rien ne peut être sécurisé.',
  nothing_to_undo: 'Rien à annuler dans cette manche.',
  invalid_config: 'Configuration invalide.',
  invalid_player: 'Participant ou nom invalide.',
  player_limit: 'Il faut entre 2 et 20 participants.',
  not_enough_players: 'Il faut au moins 2 joueurs actifs.',
  numeric_overflow: 'Montant trop grand : action annulée.',
};

const AUTOSAVE_MS = 1_000;

interface GameContextValue {
  state: GameState;
  controller: GameController;
  storageIssue: string | null;
  notice: string;
  dispatch: (action: GameAction) => boolean;
  /** Action de score liée à la manche et au tour affichés au moment de l'appui. */
  score: (type: ScoringAction['type']) => void;
}

const GameContext = createContext<GameContextValue | null>(null);

let actionSequence = 0;
const nextActionId = () => `${Date.now().toString(36)}-${(actionSequence += 1)}`;

function useAutosave(controller: GameController, isRunning: boolean) {
  useEffect(() => {
    const save = () => controller.save();
    const onStorage = (event: StorageEvent) => {
      if (event.key === SAVE_KEY) controller.reportExternalChange();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('pagehide', save);
    document.addEventListener('visibilitychange', save);
    const timer = isRunning ? window.setInterval(save, AUTOSAVE_MS) : undefined;
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('pagehide', save);
      document.removeEventListener('visibilitychange', save);
      window.clearInterval(timer);
    };
  }, [controller, isRunning]);
}

export function GameProvider({ controller, children }: { controller: GameController; children: ReactNode }) {
  const state = useSyncExternalStore(controller.subscribe, controller.getState);
  const storageIssue = useSyncExternalStore(controller.subscribe, controller.getStorageIssue);
  const [notice, setNotice] = useState('');
  useAutosave(controller, state.currentRound?.status === 'running');

  const dispatch = useCallback(
    (action: GameAction) => {
      const { error } = controller.dispatch(action);
      setNotice(error ? ERROR_MESSAGES[error] : '');
      return error === null;
    },
    [controller],
  );

  const score = (type: ScoringAction['type']) => {
    const round = state.currentRound;
    if (!round) return;
    dispatch({ type, actionId: nextActionId(), expected: { roundId: round.id, turnId: round.currentTurnId } });
  };

  const value = { state, controller, storageIssue, notice, dispatch, score };
  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

export function useGame(): GameContextValue {
  const value = useContext(GameContext);
  if (!value) throw new Error('useGame doit être utilisé sous GameProvider');
  return value;
}
