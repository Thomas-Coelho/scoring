/** Part d'un joueur dans les gains potentiels non encore résolus (§14.4). */
export interface ChainContribution {
  playerId: string;
  turnId: string;
  actionId: string;
  amount: number;
}

export type LossCause = 'error' | 'timeout' | 'manual' | 'cap';

export type BankKind = 'manual' | 'automatic';
