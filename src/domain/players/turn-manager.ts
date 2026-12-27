import type { Player } from './player.types';

export const inTurnOrder = (players: readonly Player[]): Player[] =>
  [...players].sort((a, b) => a.turnOrder - b.turnOrder);

export const activePlayers = (players: readonly Player[]): Player[] =>
  inTurnOrder(players).filter((player) => player.status === 'active');

/** Joueur actif suivant dans l'ordre circulaire ; les éliminés sont ignorés. */
export function nextActivePlayerId(players: readonly Player[], currentId: string): string {
  const ordered = inTurnOrder(players);
  const from = ordered.findIndex((player) => player.id === currentId);
  for (let step = 1; step <= ordered.length; step += 1) {
    const candidate = ordered[(from + step) % ordered.length];
    if (candidate?.status === 'active') return candidate.id;
  }
  return currentId;
}

/** Le joueur préféré s'il est actif, sinon le suivant dans l'ordre. */
export function openingPlayerId(players: readonly Player[], preferredId: string): string {
  const preferred = players.find((player) => player.id === preferredId);
  if (preferred?.status === 'active') return preferred.id;
  if (preferred) return nextActivePlayerId(players, preferred.id);
  return activePlayers(players)[0]?.id ?? '';
}

export const renumber = (players: readonly Player[]): Player[] =>
  players.map((player, index) => ({ ...player, turnOrder: index }));
