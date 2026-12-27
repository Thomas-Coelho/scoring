import { describe, expect, test } from 'vitest';
import { createSimulation } from '../../tests/helpers';
import { DEFAULT_CONFIG, validateConfig } from './scoring-config';

const LADDER = DEFAULT_CONFIG.chainValues;

function started(config = {}, names = ['A', 'B', 'C', 'D']) {
  const sim = createSimulation(names, config);
  sim.start();
  return sim;
}

describe('chaîne', () => {
  test('chaque bonne réponse monte d’un niveau et vaut la valeur du niveau', () => {
    const sim = started({ autoBankOnMaxChain: false });
    const seen = LADDER.map(() => {
      sim.correct();
      return [sim.round.chainLevel, sim.potential];
    });
    expect(seen).toEqual(LADDER.map((value, index) => [index + 1, value]));
  });

  test('une mauvaise réponse remet la chaîne à zéro et conserve la banque', () => {
    const sim = started();
    sim.correct();
    sim.correct();
    sim.bank();
    sim.correct();
    sim.incorrect();
    expect([sim.round.chainLevel, sim.potential, sim.round.bankedPoints]).toEqual([0, 0, 200]);
  });

  test('la Banque sécurise, ne compte pas comme question et ne passe pas le tour', () => {
    const sim = started();
    sim.correct();
    sim.bank();
    expect(sim.round.activePlayerId).toBe('B');
    expect(sim.round.bankedPoints).toBe(100);
    expect(sim.stats('B')).toMatchObject({ questionsAnswered: 0, manualBankCount: 1, manuallyBankedPoints: 100 });
  });

  test('la Banque est refusée sans gains potentiels', () => {
    const sim = started();
    const before = sim.state;
    expect(sim.bank().error).toBe('nothing_to_bank');
    expect(sim.state).toBe(before);
  });
});

describe('dernier niveau', () => {
  test('la Banque automatique sécurise et crédite le joueur qui complète la chaîne', () => {
    const sim = started({ chainValues: [100, 200] });
    sim.correct();
    sim.correct();
    expect([sim.round.chainLevel, sim.round.bankedPoints]).toEqual([0, 200]);
    expect(sim.stats('B')).toMatchObject({ automaticBankCount: 1, automaticallyBankedPoints: 200, manualBankCount: 0 });
    expect(sim.stats('A').securedContribution).toBe(100);
  });

  test('sans Banque automatique, une bonne réponse au maximum ne génère rien', () => {
    const sim = started({ chainValues: [100, 200], autoBankOnMaxChain: false });
    sim.correct();
    sim.correct();
    sim.correct();
    expect([sim.round.chainLevel, sim.potential]).toEqual([2, 200]);
    expect(sim.stats('C')).toMatchObject({ correctAnswers: 1, generatedPoints: 0 });
  });
});

describe('plafond', () => {
  const capped = { chainValues: [1_000, 2_000, 9_000] };
  const bankNineThousand = (sim: ReturnType<typeof createSimulation>) => {
    sim.correct();
    sim.correct();
    sim.correct();
  };

  test('ne sécurise que la place restante et enregistre l’excédent à part', () => {
    const sim = started(capped);
    bankNineThousand(sim);
    sim.correct();
    sim.correct();
    sim.bank();
    expect(sim.lastRound).toMatchObject({ bankedPoints: 10_000, endReason: 'cap_reached' });
    expect(sim.lastRound.losses.cap).toBe(1_000);
    expect(sim.stats('A').lostPointsOnError).toBe(0);
    expect(sim.state.prizePool).toBe(10_000);
  });

  test('sécurise les contributions dans leur ordre de génération', () => {
    const sim = started({ chainValues: [1_000, 2_000], roundBankCap: 1_500, autoBankOnMaxChain: false });
    sim.correct();
    sim.correct();
    sim.bank();
    expect(sim.stats('A')).toMatchObject({ securedContribution: 1_000, lostContribution: 0 });
    expect(sim.stats('B')).toMatchObject({ securedContribution: 500, lostContribution: 500 });
  });

  test('sans arrêt automatique, la manche continue mais plus rien n’est sécurisé', () => {
    const sim = started({ chainValues: [100, 200], roundBankCap: 100, endRoundOnCapReached: false, autoBankOnMaxChain: false });
    sim.correct();
    sim.bank();
    sim.correct();
    expect(sim.bank().error).toBe('cap_reached');
    expect([sim.round.status, sim.potential, sim.round.bankedPoints]).toEqual(['running', 100, 100]);
  });

  test('la Banque automatique au plafond perd les gains sans compter de Banque', () => {
    const sim = started({ chainValues: [100, 200], roundBankCap: 200, endRoundOnCapReached: false });
    sim.correct();
    sim.correct();
    sim.correct();
    sim.correct();
    expect([sim.round.chainLevel, sim.round.bankedPoints, sim.round.losses.cap]).toEqual([0, 200, 200]);
    expect(sim.stats('D').automaticBankCount).toBe(0);
  });
});

describe('multiplicateurs et clôture', () => {
  test('la dernière manche collective triple la cagnotte sans toucher aux points bruts', () => {
    const sim = createSimulation();
    sim.send({ type: 'START_GAME' });
    sim.send({ type: 'SET_FINAL_ROUND', isFinal: true });
    sim.send({ type: 'START_ROUND' });
    sim.correct();
    sim.bank();
    sim.send({ type: 'END_ROUND', reason: 'manual' });
    expect(sim.state.prizePool).toBe(300);
    expect(sim.lastRound.bankedPoints).toBe(100);
    expect(sim.stats('A')).toMatchObject({ securedContribution: 100, securedContributionAfterMultiplier: 300 });
  });

  test('une manche close n’est pas créditée deux fois', () => {
    const sim = started();
    sim.correct();
    sim.bank();
    sim.send({ type: 'END_ROUND', reason: 'manual' });
    expect(sim.send({ type: 'END_ROUND', reason: 'manual' }).error).not.toBeNull();
    expect(sim.state.prizePool).toBe(100);
  });
});

describe('validation de la configuration', () => {
  test('accepte la configuration par défaut', () => {
    expect(validateConfig(DEFAULT_CONFIG)).toEqual([]);
  });

  test.each([
    ['échelle vide', { chainValues: [] }],
    ['valeur nulle', { chainValues: [0, 100] }],
    ['non croissante', { chainValues: [100, 100] }],
    ['non entière', { chainValues: [1.5] }],
    ['hors limite numérique', { chainValues: [Number.MAX_SAFE_INTEGER] }],
    ['plafond nul', { roundBankCap: 0 }],
    ['multiplicateur décimal', { finalRoundMultiplier: 2.5 }],
    ['durée minimale supérieure à la durée initiale', { minimumRoundDurationMs: 120_000 }],
    ['réduction négative', { roundDurationReductionMs: -1 }],
  ])('refuse : %s', (_label, override) => {
    expect(validateConfig({ ...DEFAULT_CONFIG, ...override })).not.toEqual([]);
  });
});
