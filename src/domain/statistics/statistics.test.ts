import { describe, expect, test } from 'vitest';
import { createSimulation } from '../../tests/helpers';
import { collectiveStatistics, derivePlayerMetrics, emptyStatistics } from './statistics-engine';

function started(config = {}, names = ['A', 'B']) {
  const sim = createSimulation(names, config);
  sim.start();
  return sim;
}

describe('statistiques individuelles', () => {
  test('les taux et moyennes sont indisponibles sans donnée', () => {
    expect(derivePlayerMetrics(emptyStatistics())).toMatchObject({
      successRate: null,
      failureRate: null,
      averageResponseTimeMs: null,
      averageBank: null,
      totalBankCount: 0,
      totalBankedPoints: 0,
    });
  });

  test('le temps de réponse exclut les pauses', () => {
    const sim = started();
    sim.advance(3_000);
    sim.send({ type: 'PAUSE_ROUND' });
    sim.advance(60_000);
    sim.send({ type: 'RESUME_ROUND' });
    sim.advance(1_000);
    sim.correct();
    expect(derivePlayerMetrics(sim.stats('A')).averageResponseTimeMs).toBe(4_000);
  });

  test('la série personnelle résiste aux Banques et aux erreurs des autres', () => {
    const sim = started();
    sim.correct(); // A : 1
    sim.incorrect(); // B
    sim.correct(); // A : 2
    sim.correct(); // B
    sim.bank(); // A
    sim.correct(); // A : 3
    sim.correct(); // B
    sim.incorrect(); // A : série cassée
    expect(sim.stats('A')).toMatchObject({ bestPersonalStreak: 3, currentPersonalStreak: 0 });
    expect(sim.stats('B')).toMatchObject({ bestPersonalStreak: 2, currentPersonalStreak: 2 });
  });

  test('banque moyenne et plus grosse Banque', () => {
    const sim = started();
    sim.correct();
    sim.bank();
    sim.correct();
    sim.correct();
    sim.correct();
    sim.bank();
    const b = derivePlayerMetrics(sim.stats('B'));
    expect([b.totalBankCount, b.totalBankedPoints, b.averageBank]).toEqual([1, 100, 100]);
    expect(sim.stats('A').largestBank).toBe(500);
  });
});

describe('statistiques collectives', () => {
  test('agrège plusieurs manches, avant et après multiplicateurs', () => {
    const sim = started({ defaultMultiplier: 2 });
    sim.correct();
    sim.bank();
    sim.send({ type: 'END_ROUND', reason: 'manual' });
    sim.nextRound();
    sim.correct();
    sim.correct();
    sim.bank();
    sim.advance(10_000);
    sim.send({ type: 'END_ROUND', reason: 'manual' });
    const totals = collectiveStatistics(sim.state.completedRounds);
    expect(totals).toMatchObject({
      generatedPoints: 300,
      securedPoints: 300,
      prizeAfterMultiplier: 600,
      manualBankCount: 2,
      averageBank: 150,
      largestBank: 200,
      maxChainLevel: 2,
    });
    expect(totals.capAttainment).toBeCloseTo(300 / 20_000);
    expect(totals.pointsPerMinute).toBeCloseTo(1_800);
    expect(sim.state.prizePool).toBe(600);
  });

  test('ventile les pertes par cause', () => {
    const sim = started();
    sim.correct();
    sim.incorrect();
    sim.correct();
    sim.advance(90_000);
    sim.send({ type: 'TICK' });
    const totals = collectiveStatistics(sim.state.completedRounds);
    expect(totals).toMatchObject({ lostOnError: 100, lostOnTimeout: 100, lostOnCap: 0, securedPoints: 0 });
    expect(totals.generatedPoints).toBe(totals.lostOnError + totals.lostOnTimeout);
  });
});
