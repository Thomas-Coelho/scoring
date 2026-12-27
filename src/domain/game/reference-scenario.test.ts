import { describe, expect, test } from 'vitest';
import { createSimulation } from '../../tests/helpers';
import { collectiveStatistics } from '../statistics/statistics-engine';

describe('scénario de référence (§23)', () => {
  const sim = createSimulation(['A', 'B', 'C', 'D']);
  sim.start();

  const steps = [
    ['A', sim.correct, 100, 0],
    ['B', sim.correct, 200, 0],
    ['C', sim.correct, 500, 0],
    ['D', sim.bank, 0, 500],
    ['D', sim.correct, 100, 500],
    ['A', sim.correct, 200, 500],
    ['B', sim.incorrect, 0, 500],
    ['C', sim.correct, 100, 500],
    ['D', sim.correct, 200, 500],
    ['A', sim.bank, 0, 700],
    ['A', sim.incorrect, 0, 700],
  ] as const;

  const trace = steps.map(([, act]) => {
    const player = sim.round.activePlayerId;
    sim.advance(1_000);
    const { error } = act();
    return [player, error, sim.potential, sim.round.bankedPoints];
  });

  test('suit la séquence étape par étape', () => {
    expect(trace).toEqual(steps.map(([player, , potential, bank]) => [player, null, potential, bank]));
  });

  test.each([
    ['A', 2, 1, 1, 200, 200, 0, 100, 100],
    ['B', 1, 1, 0, 100, 0, 200, 100, 0],
    ['C', 2, 0, 0, 400, 0, 0, 400, 0],
    ['D', 2, 0, 1, 200, 500, 0, 100, 100],
  ])('résultats individuels de %s', (id, correct, incorrect, banks, generated, banked, lost, secured, destroyed) => {
    const s = sim.stats(id);
    expect([
      s.correctAnswers,
      s.incorrectAnswers,
      s.manualBankCount + s.automaticBankCount,
      s.generatedPoints,
      s.manuallyBankedPoints + s.automaticallyBankedPoints,
      s.lostPointsOnError,
      s.securedContribution,
      s.lostContribution,
    ]).toEqual([correct, incorrect, banks, generated, banked, lost, secured, destroyed]);
  });

  test('résultats collectifs', () => {
    const totals = collectiveStatistics([sim.round]);
    expect(totals).toMatchObject({
      questionsAnswered: 9,
      correctAnswers: 7,
      incorrectAnswers: 2,
      generatedPoints: 900,
      securedPoints: 700,
      lostOnError: 200,
      pendingPoints: 0,
      bankedPoints: 700,
    });
    expect(totals.successRate).toBeCloseTo(0.7778, 4);
    expect(totals.securingEfficiency).toBeCloseTo(0.7778, 4);
  });

  test('crédite la cagnotte à la clôture', () => {
    sim.send({ type: 'END_ROUND', reason: 'manual' });
    expect(sim.state.prizePool).toBe(700);
    expect(sim.state.status).toBe('between_rounds');
  });
});
