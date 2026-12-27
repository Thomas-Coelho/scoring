/** Tous les montants restent des entiers sûrs (§16). */
function assertSafe(value: number): number {
  if (!Number.isSafeInteger(value)) throw new RangeError('numeric_overflow');
  return value;
}

export const safeAdd = (a: number, b: number): number => assertSafe(a + b);

export const safeMultiply = (a: number, b: number): number => assertSafe(a * b);

export const sum = (values: readonly number[]): number => values.reduce(safeAdd, 0);
