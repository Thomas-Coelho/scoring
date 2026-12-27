import { describe, expect, test } from 'vitest';
import { collectiveStatistics } from '../domain/statistics/statistics-engine';
import { createSimulation, turnContext } from '../tests/helpers';
import { collectiveCsv, configJson, csvCell, gameJson, historyCsv, parseConfigJson, playersCsv } from './export';
import { createGameController } from './game-controller';
import { CORRUPT_KEY, SAVE_KEY, loadGame, serializeSave } from './persistence';
import { roundsInScope, timeSeries } from './selectors';

const DATE = () => new Date('2026-01-01T00:00:00.000Z');

function controllerWith(storage: Storage = localStorage) {
  let now = 0;
  const clock = { now: () => now };
  const controller = createGameController({ clock, storage, createId: () => 'partie', date: DATE });
  return { controller, advance: (ms: number) => (now += ms) };
}

function playOneAnswer() {
  const session = controllerWith();
  const { controller } = session;
  controller.dispatch({ type: 'START_GAME' });
  controller.dispatch({ type: 'START_ROUND' });
  session.advance(5_000);
  controller.dispatch({ type: 'CORRECT_ANSWER', actionId: 'a', expected: turnContext(controller.getState()) });
  return session;
}

describe('sauvegarde locale', () => {
  test('restaure une manche active en pause, sans décompter le temps passé dehors', () => {
    const { controller, advance } = playOneAnswer();
    advance(2_000);
    controller.save();
    advance(3_600_000);
    const restored = controllerWith().controller.getState();
    expect(restored.currentRound).toMatchObject({ status: 'paused', remainingMs: 83_000, clockAnchorMs: null });
    expect(restored.history).toEqual(controller.getState().history);
    expect(restored.players).toHaveLength(8);
  });

  test.each([
    ['du JSON cassé', '{oups'],
    ['une version inconnue', JSON.stringify({ version: 99, state: {} })],
    ['un état incomplet', JSON.stringify({ version: 1, savedAt: '', state: { id: 'x' } })],
  ])('ignore %s et en garde une copie', (_label, raw) => {
    localStorage.setItem(SAVE_KEY, raw);
    const { controller } = controllerWith();
    expect(controller.getState().status).toBe('configuration');
    expect(controller.getStorageIssue()).toMatch(/illisible/);
    expect(localStorage.getItem(CORRUPT_KEY)).toBe(raw);
  });

  test('rejette un état bien formé mais incohérent', () => {
    const sim = createSimulation();
    sim.start();
    const save = JSON.parse(serializeSave(sim.state, sim.now, DATE()));
    save.state.prizePool = 123;
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    expect(loadGame(localStorage).state).toBeNull();
  });

  test('signale un stockage en échec sans interrompre la partie', () => {
    const failing = {
      getItem: () => null,
      removeItem: () => {},
      setItem: () => {
        throw new Error('quota');
      },
    } as unknown as Storage;
    const { controller } = controllerWith(failing);
    expect(controller.dispatch({ type: 'START_GAME' }).error).toBeNull();
    expect(controller.getStorageIssue()).toMatch(/sauvegard/i);
  });

  test('archive la partie terminée pour comparaison, une seule fois', () => {
    const { controller } = playOneAnswer();
    controller.dispatch({ type: 'END_ROUND', reason: 'manual' });
    controller.dispatch({ type: 'FINISH_GAME' });
    controller.dispatch({ type: 'RESET_GAME', keepSetup: true });
    expect(controller.getArchive()).toHaveLength(1);
    controller.clearArchive();
    expect(controller.getArchive()).toEqual([]);
  });

  test('un onglet resté inactif n’écrase pas la sauvegarde en se fermant', () => {
    const { controller: playing } = playOneAnswer();
    playing.dispatch({ type: 'PAUSE_ROUND' });
    const idle = controllerWith().controller;
    playing.dispatch({ type: 'END_ROUND', reason: 'manual' });
    const saved = localStorage.getItem(SAVE_KEY);
    idle.save();
    expect(localStorage.getItem(SAVE_KEY)).toBe(saved);
  });

  test('signale aussi l’échec d’une sauvegarde automatique', () => {
    let isFull = false;
    const storage = {
      getItem: () => null,
      removeItem: () => {},
      setItem: () => {
        if (isFull) throw new Error('quota');
      },
    } as unknown as Storage;
    const { controller } = controllerWith(storage);
    controller.dispatch({ type: 'START_GAME' });
    controller.dispatch({ type: 'START_ROUND' });
    let calls = 0;
    controller.subscribe(() => (calls += 1));
    isFull = true;
    controller.save();
    controller.save();
    expect(controller.getStorageIssue()).toMatch(/sauvegard/i);
    expect(calls).toBe(1);
  });

  test('notifie les abonnés seulement quand l’état change', () => {
    const { controller } = controllerWith();
    let calls = 0;
    const unsubscribe = controller.subscribe(() => (calls += 1));
    controller.dispatch({ type: 'TICK' });
    controller.dispatch({ type: 'START_GAME' });
    unsubscribe();
    controller.dispatch({ type: 'START_ROUND' });
    expect(calls).toBe(1);
  });
});

describe('export et import', () => {
  function playedGame() {
    const sim = createSimulation(['=HYPERLINK("x")', 'Bob;Jr']);
    sim.start();
    sim.correct();
    sim.bank();
    sim.send({ type: 'END_ROUND', reason: 'manual' });
    return sim;
  }

  test('neutralise les formules et échappe les séparateurs', () => {
    expect(csvCell('=1+1')).toBe("'=1+1");
    expect(csvCell('a;"b"')).toBe('"a;""b"""');
    expect(csvCell(-5)).toBe('-5');
    expect(csvCell(null)).toBe('');
  });

  test('exporte les statistiques individuelles par manche et pour la partie', () => {
    const csv = playersCsv(playedGame().state);
    expect(csv.startsWith('﻿Portée;Joueur;')).toBe(true);
    expect(csv.split('\r\n')).toHaveLength(1 + 2 + 2);
    expect(csv).toContain('"\'=HYPERLINK(""x"")"');
  });

  test('exporte l’historique et la partie complète', () => {
    const { state } = playedGame();
    expect(historyCsv(state).split('\r\n')).toHaveLength(1 + state.history.length);
    const parsed = JSON.parse(gameJson(state, DATE()));
    expect(parsed).toMatchObject({ type: 'chain-scoring-game', version: 1 });
    expect(parsed.statistics.total.securedPoints).toBe(100);
    expect(parsed.game.history).toHaveLength(state.history.length);
  });

  test('réimporte une configuration exportée et refuse les autres', () => {
    const { config } = playedGame().state;
    expect(parseConfigJson(configJson(config))).toEqual({ ok: true, config });
    expect(parseConfigJson('{')).toMatchObject({ ok: false });
    expect(parseConfigJson('{"chainValues":[1]}')).toMatchObject({ ok: false });
    expect(parseConfigJson(configJson({ ...config, chainValues: [2, 1] }))).toMatchObject({ ok: false });
  });

  test('une manche préparée mais non lancée reste hors des totaux de la partie', () => {
    const sim = createSimulation(['A', 'B'], { roundBankCap: 100 });
    sim.start();
    sim.correct();
    sim.bank();
    sim.send({ type: 'PREPARE_ROUND' });
    expect(collectiveStatistics(roundsInScope(sim.state, 'game')).capAttainment).toBe(1);
    expect(collectiveCsv(sim.state)).not.toContain('Manche 2');
    expect(playersCsv(sim.state)).not.toContain('Manche 2');
    expect(JSON.parse(gameJson(sim.state, DATE())).statistics.total.capAttainment).toBe(1);
  });

  test('écrit les nombres du CSV pour un tableur en français, avec l’unité du temps', () => {
    expect(csvCell(0.5)).toBe('0,5');
    expect(csvCell(-1.25)).toBe('-1,25');
    expect(playersCsv(playedGame().state)).toContain(';Temps moyen (ms);');
  });

  test('les courbes suivent banque et cagnotte et ignorent les actions annulées', () => {
    const sim = createSimulation();
    sim.start();
    sim.advance(1_000);
    sim.correct();
    sim.send({ type: 'PAUSE_ROUND' });
    sim.send({ type: 'UNDO_LAST_ACTION' });
    sim.send({ type: 'RESUME_ROUND' });
    sim.correct();
    sim.bank();
    sim.send({ type: 'END_ROUND', reason: 'manual' });
    const points = timeSeries(sim.state, 'game');
    expect(points.at(-1)).toMatchObject({ potential: 0, bank: 100, prize: 100, time: 1 });
    expect(points.filter((p) => p.potential > 0)).toHaveLength(1);
  });
});
