export type PlayerStatus = 'active' | 'eliminated';

export interface Player {
  id: string;
  name: string;
  color: string;
  status: PlayerStatus;
  turnOrder: number;
}

export type NewPlayer = Pick<Player, 'id' | 'name' | 'color'>;

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 20;
export const MAX_NAME_LENGTH = 30;

export const PLAYER_COLORS = [
  '#4ea8ff', '#ff7a59', '#4fd1a1', '#c792ea', '#ffd166', '#ff6b9a', '#5ee0e6', '#a3d65c', '#f4a261', '#8d9bff',
  '#e76f51', '#2ec4b6', '#f15bb5', '#90be6d', '#43aaff', '#ffca3a', '#b388eb', '#ff9f9f', '#72efdd', '#d4a373',
];

export const colorAt = (index: number): string => PLAYER_COLORS[index % PLAYER_COLORS.length] ?? '#888888';

export const createDefaultPlayers = (count = 8): NewPlayer[] =>
  Array.from({ length: count }, (_, index) => ({
    id: `p${index + 1}`,
    name: `Joueur ${index + 1}`,
    color: colorAt(index),
  }));
