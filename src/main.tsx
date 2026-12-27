import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { createGameController } from './application/game-controller';
import './index.css';

/** `crypto.randomUUID` n'existe pas hors contexte sécurisé (accès par IP locale). */
const createId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** Accéder à `localStorage` peut lever une exception si le navigateur le bloque. */
function browserStorage(): Storage {
  try {
    return window.localStorage;
  } catch (error) {
    console.error('Stockage local bloqué', error);
    const unavailable = () => {
      throw new Error('stockage indisponible');
    };
    return { getItem: unavailable, setItem: unavailable, removeItem: unavailable } as unknown as Storage;
  }
}

const controller = createGameController({
  clock: { now: () => performance.now() },
  storage: browserStorage(),
  createId,
  date: () => new Date(),
});

const root = document.getElementById('root');
if (!root) throw new Error('Élément #root introuvable');

createRoot(root).render(
  <StrictMode>
    <App controller={controller} />
  </StrictMode>,
);
