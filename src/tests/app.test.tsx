import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, test, vi } from 'vitest';
import { App } from '../App';
import { createGameController } from '../application/game-controller';
import { DEFAULT_CONFIG } from '../domain/scoring/scoring-config';
import { configJson } from '../application/export';

function mount() {
  let now = 0;
  let ids = 0;
  const controller = createGameController({
    clock: { now: () => now },
    storage: localStorage,
    createId: () => `partie${(ids += 1)}`,
    date: () => new Date('2026-01-01T00:00:00.000Z'),
  });
  const view = render(<App controller={controller} />);
  return { ...view, controller, advance: (ms: number) => act(() => void (now += ms)) };
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });
/** Un appui volontaire : un geste distinct, donc `detail` = 1. */
const press = (name: string | RegExp) => fireEvent.click(button(name), { detail: 1 });
const tab = (name: string) => fireEvent.click(screen.getByRole('tab', { name }));
const value = (testId: string) => screen.getByTestId(testId).textContent?.replace(/\s/g, '');

function startRound() {
  press('Démarrer la partie');
  press('Démarrer la manche');
}

function endRound() {
  press('Terminer la manche');
  press('Confirmer');
}

describe('configuration', () => {
  test('propose huit joueurs et permet d’ajouter, retirer et renommer', async () => {
    const user = userEvent.setup();
    mount();
    expect(screen.getAllByRole('textbox', { name: /Nom du participant/ })).toHaveLength(8);
    await user.click(button('Supprimer Joueur 8'));
    await user.click(button('Ajouter un participant'));
    const first = screen.getByRole('textbox', { name: 'Nom du participant 1' });
    await user.clear(first);
    await user.type(first, 'Alice{Enter}');
    expect(screen.getByRole('article', { name: 'Alice' })).toBeInTheDocument();
    expect(screen.getAllByRole('article')).toHaveLength(8);
  });

  test('refuse une échelle invalide et bloque le départ tant que rien n’est appliqué', async () => {
    const user = userEvent.setup();
    mount();
    const level = screen.getByRole('spinbutton', { name: 'Gain du niveau 2' });
    await user.clear(level);
    await user.type(level, '50');
    expect(screen.getByRole('alert')).toHaveTextContent('strictement croissants');
    expect(button('Appliquer les règles')).toBeDisabled();
    expect(button('Démarrer la partie')).toBeDisabled();
    await user.clear(level);
    await user.type(level, '300');
    await user.click(button('Appliquer les règles'));
    expect(button('Démarrer la partie')).toBeEnabled();
  });
});

describe('manche', () => {
  test('les boutons pilotent chaîne, banque et rotation', () => {
    mount();
    startRound();
    expect(button('Banque')).toBeDisabled();
    press('Bonne réponse');
    press('Bonne réponse');
    expect(value('potentiel')).toBe('200');
    expect(value('joueur-actif')).toBe('Joueur3');
    press('Banque');
    expect([value('potentiel'), value('banque-manche'), value('joueur-actif')]).toEqual(['0', '200', 'Joueur3']);
    press('Mauvaise réponse');
    expect(value('joueur-actif')).toBe('Joueur4');
  });

  test('un double clic ne compte qu’une réponse', async () => {
    const user = userEvent.setup();
    mount();
    startRound();
    await user.dblClick(button('Bonne réponse'));
    expect(value('potentiel')).toBe('100');
  });

  test('raccourcis clavier, sans répétition ni saisie', () => {
    const { controller } = mount();
    press('Démarrer la partie');
    const key = (code: string, target: Element | Window = window, repeat = false) =>
      fireEvent.keyDown(target, { code, key: code === 'KeyB' ? 'b' : code, repeat });
    key('Space');
    key('ArrowRight');
    key('ArrowRight', window, true);
    expect(value('potentiel')).toBe('100');
    key('KeyB');
    expect(value('banque-manche')).toBe('100');
    key('ArrowLeft');
    expect(controller.getState().history.at(-1)?.type).toBe('incorrect_answer');
    key('Space');
    expect(controller.getState().currentRound?.status).toBe('paused');
    key('ArrowRight', screen.getByRole('combobox', { name: 'Joueur actif' }));
    key('ArrowRight');
    expect(value('potentiel')).toBe('0');
  });

  test('annule la dernière action en pause seulement', () => {
    mount();
    startRound();
    press('Bonne réponse');
    expect(button('Annuler la dernière action')).toBeDisabled();
    press('Mettre en pause');
    press('Annuler la dernière action');
    expect([value('potentiel'), value('joueur-actif')]).toEqual(['0', 'Joueur1']);
  });

  test('à l’expiration, affiche le bilan sans autre action', async () => {
    const { advance } = mount();
    startRound();
    press('Bonne réponse');
    press('Banque');
    advance(90_000);
    expect(await screen.findByRole('heading', { name: 'Bilan de la manche 1' })).toBeInTheDocument();
    expect(value('cagnotte')).toBe('100');
  });

  test('élimine un joueur entre deux manches et enchaîne', () => {
    mount();
    startRound();
    press('Bonne réponse');
    endRound();
    press('Éliminer Joueur 1');
    press('Confirmer');
    expect(within(screen.getByRole('article', { name: 'Joueur 1' })).getByText('Éliminé')).toBeInTheDocument();
    press('Préparer la manche 2');
    expect(value('joueur-actif')).toBe('Joueur2');
    expect(screen.getByRole('timer')).toHaveTextContent('01:20');
  });
});

describe('clavier et fenêtres', () => {
  const press_ = (code: string, target: Element) => fireEvent.keyDown(target, { code, key: code });

  test('laisse Espace au bouton focalisé et les flèches aux onglets', () => {
    const { controller } = mount();
    startRound();
    press('Bonne réponse');
    press('Mettre en pause');
    press_('Space', button('Annuler la dernière action'));
    expect(controller.getState().currentRound?.status).toBe('paused');
    press('Reprendre');
    press_('ArrowRight', screen.getByRole('tab', { name: 'Statistiques' }));
    expect(value('potentiel')).toBe('100');
  });

  test('un clic à la souris ne garde pas le focus, pour que les raccourcis restent actifs', async () => {
    const user = userEvent.setup();
    mount();
    press('Démarrer la partie');
    await user.click(screen.getByRole('checkbox', { name: /Dernière manche/ }));
    expect(document.body).toHaveFocus();
    await user.click(button('Démarrer la manche'));
    await user.click(button('Bonne réponse'));
    expect(document.body).toHaveFocus();
  });

  test('prévient avant d’abandonner des règles non appliquées', async () => {
    const user = userEvent.setup();
    const { controller } = mount();
    press('Démarrer la partie');
    press('Configuration');
    const cap = screen.getByRole('spinbutton', { name: 'Plafond de manche' });
    await user.clear(cap);
    await user.type(cap, '5000');
    press('Fermer');
    expect(screen.getByRole('dialog')).toHaveTextContent('ne sont pas appliquées');
    press('Abandonner les modifications');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(controller.getState().config.roundBankCap).toBe(10_000);
  });

  test('isole le reste de la page et se ferme avec Échap après application', async () => {
    const user = userEvent.setup();
    mount();
    press('Démarrer la partie');
    press('Configuration');
    expect(button('Démarrer la manche').closest('[inert]')).not.toBeNull();
    const cap = screen.getByRole('spinbutton', { name: 'Plafond de manche' });
    await user.clear(cap);
    await user.type(cap, '5000');
    press('Appliquer les règles');
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(button('Démarrer la manche').closest('[inert]')).toBeNull();
  });

  test('avertit quand un autre onglet modifie la même partie', () => {
    mount();
    fireEvent(window, new StorageEvent('storage', { key: 'chain-scoring:save' }));
    expect(screen.getByRole('alert')).toHaveTextContent('autre onglet');
  });

  test('garde le champ quand un nom est validé avec Entrée', async () => {
    const user = userEvent.setup();
    mount();
    const first = screen.getByRole('textbox', { name: 'Nom du participant 1' });
    await user.clear(first);
    await user.type(first, 'Alice{Enter}');
    expect(first).toHaveFocus();
    expect(first).toHaveValue('Alice');
  });
});

describe('analyse et données', () => {
  function playedGame() {
    const session = mount();
    startRound();
    press('Bonne réponse');
    press('Bonne réponse');
    press('Banque');
    press('Mauvaise réponse');
    endRound();
    return session;
  }

  test('trie le tableau par colonne', () => {
    playedGame();
    tab('Statistiques');
    const table = screen.getByRole('table', { name: 'Statistiques individuelles' });
    press(/Total banqués/);
    const firstRow = () => within(table).getAllByRole('row')[1];
    expect(firstRow()).toHaveTextContent('Joueur 3');
    press(/Total banqués/);
    expect(firstRow()).not.toHaveTextContent('Joueur 3');
  });

  test('filtre l’historique par type d’action', async () => {
    const user = userEvent.setup();
    playedGame();
    tab('Historique');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Type d’action' }), 'manual_bank');
    const table = screen.getByRole('table', { name: 'Historique des actions' });
    expect(within(table).getAllByRole('row')).toHaveLength(2);
  });

  test('affiche graphiques et comparaison', async () => {
    playedGame();
    tab('Graphiques');
    expect(await screen.findByRole('heading', { name: 'Cagnotte collective' })).toBeInTheDocument();
    tab('Comparaison');
    expect(screen.getByRole('table', { name: 'Comparaison des manches' })).toBeInTheDocument();
  });

  test('exporte, importe une configuration puis réinitialise', async () => {
    const user = userEvent.setup();
    const createUrl = vi.fn(() => 'blob:x');
    Object.assign(URL, { createObjectURL: createUrl, revokeObjectURL: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const { controller } = playedGame();
    tab('Données');
    for (const name of [/individuelles/, /collectives/, /^Historique \(CSV\)/, /Partie complète/, /^Configuration \(JSON\)/]) {
      await user.click(button(name));
    }
    expect(createUrl).toHaveBeenCalledTimes(5);

    const file = new File([configJson({ ...DEFAULT_CONFIG, roundBankCap: 7_000 })], 'c.json');
    await user.upload(screen.getByLabelText('Importer une configuration'), file);
    await waitFor(() => expect(controller.getState().config.roundBankCap).toBe(7_000));

    press('Réinitialiser');
    press('Confirmer');
    expect(button('Démarrer la partie')).toBeInTheDocument();
    expect(controller.getState().completedRounds).toEqual([]);
    click.mockRestore();
  });

  test('termine la partie', () => {
    playedGame();
    press('Terminer la partie');
    press('Confirmer');
    expect(screen.getByRole('heading', { name: 'Partie terminée' })).toBeInTheDocument();
  });
});
