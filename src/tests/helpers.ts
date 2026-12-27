import { createInitialState, reduceGame } from '../domain/game/game-reducer';
import type { GameAction, GameState, TransitionResult, TurnContext } from '../domain/game/game.types';
import { DEFAULT_CONFIG, type GameConfig } from '../domain/scoring/scoring-config';
import { sumPlayerStatistics } from '../domain/statistics/statistics-engine';

type ScoringType = 'CORRECT_ANSWER' | 'INCORRECT_ANSWER' | 'BANK';

export function turnContext(state: GameState): TurnContext {
  const round = state.currentRound;
  return { roundId: round?.id ?? 'none', turnId: round?.currentTurnId ?? 'none' };
}

/** Partie pilotée à la main : le temps n'avance que par `advance`. */
export function createSimulation(names = ['A', 'B', 'C', 'D'], config: Partial<GameConfig> = {}) {
  let now = 1_000;
  let sequence = 0;
  let state = createInitialState({
    id: 'test',
    config: { ...DEFAULT_CONFIG, ...config },
    players: names.map((name) => ({ id: name, name, color: '#888888' })),
  });

  const send = (action: GameAction): TransitionResult => {
    const result = reduceGame(state, action, now);
    state = result.state;
    return result;
  };
  const score = (type: ScoringType) => () =>
    send({ type, actionId: `a${++sequence}`, expected: turnContext(state) });

  const simulation = {
    get state() {
      return state;
    },
    get round() {
      if (!state.currentRound) throw new Error('aucune manche en cours');
      return state.currentRound;
    },
    get lastRound() {
      const round = state.completedRounds.at(-1);
      if (!round) throw new Error('aucune manche terminée');
      return round;
    },
    get now() {
      return now;
    },
    get potential() {
      return (state.currentRound?.chainContributions ?? []).reduce((sum, c) => sum + c.amount, 0);
    },
    stats(playerId: string) {
      const rounds = [...state.completedRounds, ...(state.currentRound ? [state.currentRound] : [])];
      const stats = sumPlayerStatistics(rounds)[playerId];
      if (!stats) throw new Error(`pas de statistiques pour ${playerId}`);
      return stats;
    },
    advance(ms: number) {
      now += ms;
    },
    start() {
      send({ type: 'START_GAME' });
      send({ type: 'START_ROUND' });
    },
    nextRound() {
      send({ type: 'PREPARE_ROUND' });
      send({ type: 'START_ROUND' });
    },
    send,
    correct: score('CORRECT_ANSWER'),
    incorrect: score('INCORRECT_ANSWER'),
    bank: score('BANK'),
  };
  return simulation;
}
