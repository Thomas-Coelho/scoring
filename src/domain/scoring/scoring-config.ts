export interface GameConfig {
  chainValues: number[];
  initialRoundDurationMs: number;
  roundDurationReductionMs: number;
  minimumRoundDurationMs: number;
  roundBankCap: number;
  defaultMultiplier: number;
  finalRoundMultiplier: number;
  autoBankOnMaxChain: boolean;
  endRoundOnCapReached: boolean;
}

export const DEFAULT_CONFIG: GameConfig = {
  chainValues: [100, 200, 500, 1_000, 2_000, 3_000, 5_000, 10_000],
  initialRoundDurationMs: 90_000,
  roundDurationReductionMs: 10_000,
  minimumRoundDurationMs: 30_000,
  roundBankCap: 10_000,
  defaultMultiplier: 1,
  finalRoundMultiplier: 3,
  autoBankOnMaxChain: true,
  endRoundOnCapReached: true,
};

/** Bornes larges mais telles que montant × multiplicateur × manches reste un entier sûr. */
export const MAX_AMOUNT = 1_000_000_000_000;
export const MAX_MULTIPLIER = 100;
export const MAX_LEVELS = 30;
export const MAX_DURATION_MS = 24 * 60 * 60 * 1_000;

const isWithin = (value: number, min: number, max: number): boolean =>
  Number.isSafeInteger(value) && value >= min && value <= max;

function ladderErrors(values: readonly number[]): string[] {
  if (values.length === 0) return ['L’échelle doit contenir au moins un niveau.'];
  if (values.length > MAX_LEVELS) return [`L’échelle est limitée à ${MAX_LEVELS} niveaux.`];
  if (!values.every((value) => isWithin(value, 1, MAX_AMOUNT))) {
    return ['Chaque niveau doit être un entier strictement positif et raisonnable.'];
  }
  const increasing = values.every((value, index) => index === 0 || value > (values[index - 1] ?? 0));
  return increasing ? [] : ['Les niveaux doivent être strictement croissants.'];
}

export function validateConfig(config: GameConfig): string[] {
  const errors = ladderErrors(config.chainValues);
  const check = (isValid: boolean, message: string) => {
    if (!isValid) errors.push(message);
  };
  check(isWithin(config.roundBankCap, 1, MAX_AMOUNT), 'Le plafond doit être un entier strictement positif.');
  check(isWithin(config.defaultMultiplier, 1, MAX_MULTIPLIER), 'Le multiplicateur standard doit être un entier de 1 à 100.');
  check(isWithin(config.finalRoundMultiplier, 1, MAX_MULTIPLIER), 'Le multiplicateur final doit être un entier de 1 à 100.');
  check(isWithin(config.minimumRoundDurationMs, 1_000, MAX_DURATION_MS), 'La durée minimale doit être d’au moins 1 seconde.');
  check(isWithin(config.initialRoundDurationMs, 1_000, MAX_DURATION_MS), 'La durée initiale doit être d’au moins 1 seconde.');
  check(config.minimumRoundDurationMs <= config.initialRoundDurationMs, 'La durée minimale dépasse la durée initiale.');
  check(isWithin(config.roundDurationReductionMs, 0, MAX_DURATION_MS), 'La réduction de durée ne peut pas être négative.');
  return errors;
}

export function roundDurationMs(config: GameConfig, roundNumber: number): number {
  const reduced = config.initialRoundDurationMs - (roundNumber - 1) * config.roundDurationReductionMs;
  return Math.max(config.minimumRoundDurationMs, reduced);
}
