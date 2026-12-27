import { describe, expect, test } from 'vitest';
import { createSimulation, turnContext } from '../../tests/helpers';
import { safeAdd } from '../shared/safe-math';
import { reduceGame } from './game-reducer';
import { checkInvariants } from './invariants';

function started(config = {}, names = ['A', 'B', 'C']) {
  const sim = createSimulation(names, config);
  sim.start();
  return sim;
}

/** Ce que l'annulation doit restaurer (§21) ; le temps en est exclu. */
function scoringView(sim: ReturnType<typeof createSimulation>) {
  const r = sim.round;
  return {
    chainLevel: r.chainLevel,
    chainContributions: r.chainContributions,
    bankedPoints: r.bankedPoints,
    activePlayerId: r.activePlayerId,
    statistics: r.statistics,
    losses: r.losses,
    maxChainLevel: r.maxChainLevel,
  };
}

describe('actions invalides', () => {
  test('une action déjà traitée est refusée', () => {
    const sim = started();
    const action = { type: 'CORRECT_ANSWER', actionId: 'x', expected: turnContext(sim.state) } as const;
    sim.send(action);
    expect(sim.send(action).error).toBe('duplicate_action');
    expect(sim.stats('A').correctAnswers).toBe(1);
  });

  test('une action visant un tour ou une manche passés est refusée', () => {
    const sim = started();
    const stale = turnContext(sim.state);
    sim.correct();
    expect(sim.send({ type: 'CORRECT_ANSWER', actionId: 'y', expected: stale }).error).toBe('stale_action');
    const otherRound = { ...turnContext(sim.state), roundId: 'ancienne' };
    expect(sim.send({ type: 'BANK', actionId: 'z', expected: otherRound }).error).toBe('stale_action');
    expect(sim.potential).toBe(100);
  });

  test('deux bonnes réponses sur deux tours successifs passent, sans délai', () => {
    const sim = started();
    expect([sim.correct().error, sim.correct().error]).toEqual([null, null]);
  });

  test('une configuration invalide ne provoque aucune mutation', () => {
    const sim = createSimulation();
    const before = sim.state;
    const config = { ...before.config, chainValues: [200, 100] };
    expect(sim.send({ type: 'UPDATE_CONFIG', config }).error).toBe('invalid_config');
    expect(sim.state).toBe(before);
  });

  test('l’addition refuse de dépasser la capacité numérique', () => {
    expect(() => safeAdd(Number.MAX_SAFE_INTEGER, 1)).toThrow(RangeError);
  });

  test('un dépassement numérique annule toute la transition', () => {
    const sim = started();
    sim.correct();
    sim.bank();
    const inflated = { ...sim.state, prizePool: Number.MAX_SAFE_INTEGER };
    const result = reduceGame(inflated, { type: 'END_ROUND', reason: 'manual' }, sim.now);
    expect(result.error).toBe('numeric_overflow');
    expect(result.state).toBe(inflated);
  });
});

describe('annulation', () => {
  const scenarios = [
    ['une bonne réponse', {}, ['correct'], 'correct'],
    ['une mauvaise réponse', {}, ['correct', 'correct'], 'incorrect'],
    ['une Banque', {}, ['correct', 'correct'], 'bank'],
    ['une Banque automatique', { chainValues: [100, 200] }, ['correct'], 'correct'],
  ] as const;

  test.each(scenarios)('restaure l’état après %s', (_label, config, setup, last) => {
    const sim = started(config);
    setup.forEach((step) => sim[step]());
    const before = scoringView(sim);
    sim.advance(1_000);
    sim[last]();
    sim.advance(1_000);
    sim.send({ type: 'PAUSE_ROUND' });
    expect(sim.send({ type: 'UNDO_LAST_ACTION' }).error).toBeNull();
    expect(scoringView(sim)).toEqual(before);
    expect(sim.round.remainingMs).toBe(88_000);
    expect(checkInvariants(sim.state)).toEqual([]);
  });

  test('laisse une trace explicite dans l’historique', () => {
    const sim = started({ chainValues: [100, 200] });
    sim.correct();
    sim.correct();
    sim.send({ type: 'PAUSE_ROUND' });
    sim.send({ type: 'UNDO_LAST_ACTION' });
    const reverted = sim.state.history.filter((e) => e.isReverted).map((e) => e.type);
    expect(reverted).toEqual(['correct_answer', 'auto_bank']);
    expect(sim.state.history.at(-1)).toMatchObject({ type: 'correction', bankAfter: 0, potentialAfter: 100 });
  });

  test('exige la pause, et ne touche pas une manche close', () => {
    const sim = started();
    sim.correct();
    expect(sim.send({ type: 'UNDO_LAST_ACTION' }).error).toBe('round_not_paused');
    sim.send({ type: 'END_ROUND', reason: 'manual' });
    expect(sim.send({ type: 'UNDO_LAST_ACTION' }).error).toBe('no_active_round');
  });

  test('s’arrête quand il n’y a plus rien à annuler', () => {
    const sim = started();
    sim.send({ type: 'PAUSE_ROUND' });
    expect(sim.send({ type: 'UNDO_LAST_ACTION' }).error).toBe('nothing_to_undo');
  });
});

/** Générateur déterministe, pour rejouer un échec. */
function seededRandom(seed: number) {
  let value = seed;
  return () => {
    value = (value * 48_271) % 2_147_483_647;
    return value / 2_147_483_647;
  };
}

describe('invariants sous simulation aléatoire (§16)', () => {
  test.each([1, 7, 42, 1234, 9999])('graine %i', (seed) => {
    const random = seededRandom(seed);
    const sim = createSimulation(['A', 'B', 'C', 'D', 'E'], {
      chainValues: [100, 200, 500],
      roundBankCap: 1_200,
      endRoundOnCapReached: seed % 2 === 0,
      autoBankOnMaxChain: seed % 3 !== 0,
    });
    sim.start();
    const moves = [
      sim.correct,
      sim.correct,
      sim.correct,
      sim.incorrect,
      sim.bank,
      () => sim.send({ type: 'PAUSE_ROUND' }),
      () => sim.send({ type: 'UNDO_LAST_ACTION' }),
      () => sim.send({ type: 'RESUME_ROUND' }),
      () => sim.send({ type: 'RESUME_ROUND' }),
    ];
    const problems: string[] = [];
    for (let step = 0; step < 600; step += 1) {
      if (!sim.state.currentRound) sim.nextRound();
      sim.advance(Math.floor(random() * 900));
      moves[Math.floor(random() * moves.length)]?.();
      problems.push(...checkInvariants(sim.state).map((p) => `étape ${step}: ${p}`));
      if (problems.length > 0) break;
    }
    expect(problems).toEqual([]);
    expect(sim.state.completedRounds.length).toBeGreaterThan(0);
  });
});
