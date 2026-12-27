import { describe, expect, test } from 'vitest';
import { createSimulation, turnContext } from '../../tests/helpers';
import { DEFAULT_CONFIG, roundDurationMs } from '../scoring/scoring-config';
import { formatClock, timerPhase } from '../timer/timer-engine';

function started(names = ['A', 'B', 'C', 'D'], config = {}) {
  const sim = createSimulation(names, config);
  sim.start();
  return sim;
}

const endRound = (sim: ReturnType<typeof createSimulation>) => sim.send({ type: 'END_ROUND', reason: 'manual' });

describe('chronomètre', () => {
  test('la durée diminue à chaque manche jusqu’au minimum', () => {
    expect([1, 2, 7, 20].map((n) => roundDurationMs(DEFAULT_CONFIG, n))).toEqual([90_000, 80_000, 30_000, 30_000]);
  });

  test('la pause fige le temps et la reprise le relance', () => {
    const sim = started();
    sim.advance(5_000);
    sim.send({ type: 'PAUSE_ROUND' });
    expect(sim.round.remainingMs).toBe(85_000);
    sim.advance(40_000);
    sim.send({ type: 'RESUME_ROUND' });
    sim.advance(1_000);
    sim.correct();
    expect(sim.round.remainingMs).toBe(84_000);
  });

  test('à expiration, les gains potentiels sont perdus sans pénaliser un joueur', () => {
    const sim = started();
    sim.correct();
    sim.bank();
    sim.correct();
    sim.advance(90_000);
    sim.send({ type: 'TICK' });
    expect(sim.state.currentRound).toBeNull();
    expect(sim.lastRound).toMatchObject({ endReason: 'timeout', bankedPoints: 100, remainingMs: 0 });
    expect(sim.lastRound.losses.timeout).toBe(100);
    expect(sim.stats('B').lostPointsOnError).toBe(0);
    expect(sim.state.prizePool).toBe(100);
    sim.send({ type: 'TICK' });
    expect([sim.state.prizePool, sim.state.completedRounds.length]).toEqual([100, 1]);
  });

  test('une action après expiration est refusée, même sans rafraîchissement', () => {
    const sim = started();
    sim.correct();
    sim.advance(5 * 60_000);
    expect(sim.correct().error).toBe('round_expired');
    expect(sim.lastRound.losses.timeout).toBe(100);
    expect(sim.lastRound.elapsedActiveTimeMs).toBe(90_000);
    expect(sim.stats('B').questionsAnswered).toBe(0);
  });

  test('les actions de score sont refusées en pause', () => {
    const sim = started();
    sim.send({ type: 'PAUSE_ROUND' });
    expect(sim.correct().error).toBe('round_not_running');
  });

  test('format MM:SS et états visuels', () => {
    expect([90_000, 61_000, 9_100, 0].map(formatClock)).toEqual(['01:30', '01:01', '00:10', '00:00']);
    expect([31_000, 30_000, 11_000, 10_000].map(timerPhase)).toEqual(['normal', 'warning', 'warning', 'critical']);
  });
});

describe('participants', () => {
  test('la rotation est circulaire', () => {
    const sim = started(['A', 'B', 'C']);
    const order = [0, 1, 2, 3].map(() => {
      const id = sim.round.activePlayerId;
      sim.correct();
      return id;
    });
    expect(order).toEqual(['A', 'B', 'C', 'A']);
  });

  test('la sélection manuelle, en pause, ne change aucune statistique', () => {
    const sim = started();
    expect(sim.send({ type: 'SELECT_PLAYER', playerId: 'C' }).error).toBe('invalid_status');
    sim.send({ type: 'PAUSE_ROUND' });
    const statistics = sim.round.statistics;
    sim.send({ type: 'SELECT_PLAYER', playerId: 'C' });
    expect(sim.round.activePlayerId).toBe('C');
    expect(sim.round.statistics).toEqual(statistics);
    expect(sim.state.history.at(-1)).toMatchObject({ type: 'player_selected', playerId: 'C' });
  });

  test('un joueur éliminé sort de la rotation et garde ses statistiques', () => {
    const sim = started(['A', 'B', 'C']);
    sim.correct();
    sim.correct();
    endRound(sim);
    sim.send({ type: 'ELIMINATE_PLAYER', playerId: 'B' });
    sim.nextRound();
    sim.correct();
    expect(sim.round.activePlayerId).toBe('C');
    expect(sim.stats('B').correctAnswers).toBe(1);
  });

  test('l’élimination est refusée pendant une manche et sous deux joueurs actifs', () => {
    const sim = started(['A', 'B', 'C']);
    expect(sim.send({ type: 'ELIMINATE_PLAYER', playerId: 'A' }).error).toBe('invalid_status');
    endRound(sim);
    sim.send({ type: 'ELIMINATE_PLAYER', playerId: 'A' });
    expect(sim.send({ type: 'ELIMINATE_PLAYER', playerId: 'B' }).error).toBe('not_enough_players');
  });

  test('le premier joueur choisi ouvre la manche', () => {
    const sim = createSimulation();
    sim.send({ type: 'SET_FIRST_PLAYER', playerId: 'C' });
    sim.start();
    expect(sim.round.activePlayerId).toBe('C');
  });

  test('gère ajout, suppression, renommage et ordre avant la partie', () => {
    const sim = createSimulation(['A', 'B']);
    sim.send({ type: 'ADD_PLAYER', player: { id: 'C', name: 'Chloé', color: '#123456' } });
    sim.send({ type: 'UPDATE_PLAYER', playerId: 'C', name: 'Zoé' });
    sim.send({ type: 'MOVE_PLAYER', playerId: 'C', direction: -1 });
    sim.send({ type: 'REMOVE_PLAYER', playerId: 'A' });
    expect(sim.state.players.map((p) => [p.name, p.turnOrder])).toEqual([['Zoé', 0], ['B', 1]]);
    expect(sim.send({ type: 'REMOVE_PLAYER', playerId: 'B' }).error).toBe('player_limit');
    expect(sim.send({ type: 'UPDATE_PLAYER', playerId: 'B', name: '   ' }).error).toBe('invalid_player');
  });

  test('refuse un vingt-et-unième joueur', () => {
    const sim = createSimulation(Array.from({ length: 20 }, (_, i) => `J${i}`));
    const result = sim.send({ type: 'ADD_PLAYER', player: { id: 'x', name: 'X', color: '#000000' } });
    expect(result.error).toBe('player_limit');
  });
});

describe('configuration et cycle de partie', () => {
  test('les règles sont verrouillées pendant la manche puis valent pour la suivante', () => {
    const sim = started();
    const config = { ...DEFAULT_CONFIG, roundBankCap: 500 };
    expect(sim.send({ type: 'UPDATE_CONFIG', config }).error).toBe('invalid_status');
    endRound(sim);
    sim.send({ type: 'UPDATE_CONFIG', config });
    sim.nextRound();
    expect([sim.round.config.roundBankCap, sim.lastRound.config.roundBankCap]).toEqual([500, 10_000]);
    expect(sim.round.durationMs).toBe(80_000);
  });

  test('la manche finale est proposée quand il reste deux joueurs', () => {
    const sim = started(['A', 'B', 'C']);
    expect(sim.round.isFinalRound).toBe(false);
    endRound(sim);
    sim.send({ type: 'ELIMINATE_PLAYER', playerId: 'C' });
    sim.send({ type: 'PREPARE_ROUND' });
    expect([sim.round.isFinalRound, sim.round.multiplier]).toEqual([true, 3]);
  });

  test('le choix « manche finale » survit aux réglages faits avant le départ', () => {
    const sim = createSimulation();
    sim.send({ type: 'START_GAME' });
    sim.send({ type: 'SET_FINAL_ROUND', isFinal: true });
    sim.send({ type: 'UPDATE_PLAYER', playerId: 'B', name: 'Bruno' });
    sim.send({ type: 'UPDATE_CONFIG', config: { ...DEFAULT_CONFIG, finalRoundMultiplier: 4 } });
    sim.send({ type: 'SET_FIRST_PLAYER', playerId: 'C' });
    expect([sim.round.isFinalRound, sim.round.multiplier]).toEqual([true, 4]);
  });

  test('terminer puis réinitialiser conserve les participants à la demande', () => {
    const sim = started(['A', 'B', 'C']);
    expect(sim.send({ type: 'FINISH_GAME' }).error).toBe('invalid_status');
    endRound(sim);
    sim.send({ type: 'ELIMINATE_PLAYER', playerId: 'C' });
    sim.send({ type: 'FINISH_GAME' });
    expect(sim.state.status).toBe('finished');
    sim.send({ type: 'RESET_GAME', keepSetup: true });
    expect(sim.state).toMatchObject({ status: 'configuration', prizePool: 0, history: [], completedRounds: [] });
    expect(sim.state.players.map((p) => p.status)).toEqual(['active', 'active', 'active']);
    sim.send({ type: 'RESET_GAME', keepSetup: false });
    expect(sim.state.players).toHaveLength(8);
  });

  test('un tour rétabli par annulation reçoit un nouvel identifiant', () => {
    const sim = createSimulation();
    sim.start();
    const stale = turnContext(sim.state);
    sim.correct();
    sim.send({ type: 'PAUSE_ROUND' });
    sim.send({ type: 'UNDO_LAST_ACTION' });
    sim.send({ type: 'RESUME_ROUND' });
    expect(sim.send({ type: 'CORRECT_ANSWER', actionId: 'en-retard', expected: stale }).error).toBe('stale_action');
  });

  test('avant le départ, seul le premier joueur se choisit', () => {
    const sim = createSimulation();
    sim.send({ type: 'START_GAME' });
    expect(sim.send({ type: 'SELECT_PLAYER', playerId: 'C' }).error).toBe('invalid_status');
  });
});
