import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });

const confirm = async (page: Page, trigger: string) => {
  await button(page, trigger).click();
  await button(page, 'Confirmer').click();
};

async function startGame(page: Page) {
  await button(page, 'Démarrer la partie').click();
  await button(page, /^Démarrer la manche/).click();
}

test.beforeEach(async ({ page }) => {
  await page.clock.install();
  await page.goto('/');
});

test('parcours complet d’une partie (§24)', async ({ page }) => {
  const potential = page.getByTestId('potentiel');
  const bank = page.getByTestId('banque-manche');
  const active = page.getByTestId('joueur-actif');
  const prize = page.getByTestId('cagnotte');
  const timer = page.getByRole('timer');

  await test.step('1. configurer et démarrer', async () => {
    const name = page.getByRole('textbox', { name: 'Nom du participant 1' });
    await name.fill('Alice');
    await name.press('Enter');
    await button(page, 'Supprimer Joueur 8').click();
    await startGame(page);
    await expect(active).toHaveText('Alice');
    await expect(timer).toHaveText('01:30');
  });

  await test.step('2 à 4. répondre, sécuriser, vérifier la rotation', async () => {
    await button(page, /^Bonne réponse/).click();
    await expect(active).toHaveText('Joueur 2');
    await page.keyboard.press('ArrowRight');
    await expect(potential).toHaveText('200');
    await page.keyboard.press('b');
    await expect(bank).toHaveText('200');
    await expect(active).toHaveText('Joueur 3');
    await page.keyboard.press('ArrowLeft');
    await expect(active).toHaveText('Joueur 4');
  });

  await test.step('5. pause et reprise', async () => {
    await page.keyboard.press('Space');
    const frozen = await timer.textContent();
    await page.clock.fastForward(20_000);
    await expect(timer).toHaveText(frozen ?? '');
    await expect(button(page, /^Bonne réponse/)).toBeDisabled();
    await page.keyboard.press('Space');
    await expect(button(page, /^Bonne réponse/)).toBeEnabled();
  });

  await test.step('6. consulter les statistiques', async () => {
    const table = page.getByRole('table', { name: 'Statistiques individuelles' });
    await expect(table.getByRole('row', { name: /Alice/ })).toContainText('100 %');
    await page.getByRole('tab', { name: 'Graphiques' }).click();
    await expect(page.locator('.recharts-surface').first()).toBeVisible();
    await page.getByRole('tab', { name: 'Historique' }).click();
    await expect(page.getByRole('table', { name: 'Historique des actions' })).toContainText('Banque');
  });

  await test.step('7. terminer la manche', async () => {
    await confirm(page, 'Terminer la manche');
    await expect(page.getByRole('heading', { name: 'Bilan de la manche 1' })).toBeVisible();
    await expect(prize).toHaveText('200');
  });

  await test.step('8 à 10. éliminer, enchaîner, conserver la cagnotte', async () => {
    await confirm(page, 'Éliminer Joueur 3');
    await button(page, 'Préparer la manche 2').click();
    await expect(timer).toHaveText('01:20');
    await button(page, /^Démarrer la manche/).click();
    await expect(prize).toHaveText('200');
    await expect(page.getByRole('article', { name: 'Joueur 3' })).toContainText('Éliminé');
    await button(page, /^Bonne réponse/).click();
  });

  await test.step('11. recharger et restaurer en pause', async () => {
    await page.reload();
    await expect(potential).toHaveText('100');
    await expect(prize).toHaveText('200');
    await expect(button(page, /^Reprendre/)).toBeVisible();
    await expect(timer).not.toHaveText('01:30');
  });

  await test.step('expiration du chronomètre', async () => {
    await button(page, /^Reprendre/).click();
    await page.clock.fastForward(90_000);
    await expect(page.getByRole('heading', { name: 'Bilan de la manche 2' })).toBeVisible();
    await expect(prize).toHaveText('200');
  });

  await test.step('12. exporter les résultats', async () => {
    await page.getByRole('tab', { name: 'Données' }).click();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      button(page, 'Partie complète (JSON)').click(),
    ]);
    const data = JSON.parse(await readFile(await download.path(), 'utf8'));
    expect(data.game.completedRounds).toHaveLength(2);
    expect(data.game.prizePool).toBe(200);
    const [csv] = await Promise.all([
      page.waitForEvent('download'),
      button(page, 'Statistiques individuelles (CSV)').click(),
    ]);
    expect(await readFile(await csv.path(), 'utf8')).toContain('Alice');
  });

  await test.step('13. terminer et réinitialiser', async () => {
    await confirm(page, 'Terminer la partie');
    await expect(page.getByRole('heading', { name: 'Partie terminée' })).toBeVisible();
    await confirm(page, 'Réinitialiser');
    await expect(button(page, 'Démarrer la partie')).toBeVisible();
    await expect(prize).toHaveText('0');
  });
});

test('une touche maintenue ou un double clic ne comptent qu’une fois', async ({ page }) => {
  await startGame(page);
  await page.keyboard.down('ArrowRight');
  await page.keyboard.down('ArrowRight');
  await page.keyboard.up('ArrowRight');
  await expect(page.getByTestId('potentiel')).toHaveText('100');
  await button(page, /^Bonne réponse/).dblclick();
  await expect(page.getByTestId('potentiel')).toHaveText('200');
});

test('Espace ne déclenche pas en plus le bouton qui a le focus', async ({ page }) => {
  await startGame(page);
  await button(page, /^Bonne réponse/).click();
  await page.keyboard.press('Space');
  await expect(page.getByTestId('potentiel')).toHaveText('100');
  await expect(button(page, /^Reprendre/)).toBeVisible();
});

for (const width of [320, 768, 1024, 1440]) {
  test(`aucun débordement horizontal à ${width} px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await startGame(page);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await page.screenshot({ path: info.outputPath(`plateau-${width}.png`), fullPage: true });
  });
}

test('un second onglet inactif n’écrase pas la partie, et chaque onglet est prévenu', async ({ page, context }) => {
  const other = await context.newPage();
  await other.goto('/');
  await startGame(other);
  await button(other, /^Bonne réponse/).click();
  await expect(page.getByRole('alert')).toContainText('autre onglet');
  // En pause, le second onglet n'écrit plus : la sauvegarde ne doit alors plus changer.
  await button(other, /^Mettre en pause/).click();
  const saved = () => other.evaluate(() => localStorage.getItem('chain-scoring:save'));
  const beforeClosing = await saved();
  // Le premier onglet, resté sur son écran d'origine, se cache puis se ferme.
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  const closed = page.waitForEvent('close');
  await page.close({ runBeforeUnload: true });
  await closed;
  expect(await saved()).toBe(beforeClosing);
  await other.reload();
  await expect(other.getByTestId('potentiel')).toHaveText('100');
});

