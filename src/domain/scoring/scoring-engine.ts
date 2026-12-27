import { sum } from '../shared/safe-math';
import type { ChainContribution } from './scoring.types';

export const potentialPoints = (contributions: readonly ChainContribution[]): number =>
  sum(contributions.map((contribution) => contribution.amount));

/** Niveau 0 = 0 point ; le niveau n vaut la n-ième valeur de l'échelle (non cumulée). */
export const levelValue = (chainValues: readonly number[], level: number): number =>
  level === 0 ? 0 : (chainValues[level - 1] ?? 0);

export function advanceChain(
  chainValues: readonly number[],
  level: number,
  contributions: ChainContribution[],
  author: Omit<ChainContribution, 'amount'>,
): { level: number; contributions: ChainContribution[]; generated: number } {
  if (level >= chainValues.length) return { level, contributions, generated: 0 };
  const generated = levelValue(chainValues, level + 1) - potentialPoints(contributions);
  return { level: level + 1, contributions: [...contributions, { ...author, amount: generated }], generated };
}

export const securableAmount = (potential: number, cap: number, banked: number): number =>
  Math.max(0, Math.min(potential, cap - banked));

/** Sécurise les contributions dans leur ordre de génération (§6.5) ; le reste est perdu. */
export function splitContributions(
  contributions: readonly ChainContribution[],
  securedAmount: number,
): { secured: ChainContribution[]; lost: ChainContribution[] } {
  let room = securedAmount;
  const secured: ChainContribution[] = [];
  const lost: ChainContribution[] = [];
  for (const contribution of contributions) {
    const kept = Math.min(room, contribution.amount);
    room -= kept;
    if (kept > 0) secured.push({ ...contribution, amount: kept });
    if (contribution.amount > kept) lost.push({ ...contribution, amount: contribution.amount - kept });
  }
  return { secured, lost };
}
