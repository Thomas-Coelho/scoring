import { z } from 'zod';
import type { GameState } from '../domain/game/game.types';
import type { GameConfig } from '../domain/scoring/scoring-config';

/** Forme des données lues de l'extérieur (sauvegarde, import). */
const amount = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const duration = z.number().min(0);
const text = z.string().max(200);

export const configSchema = z.object({
  chainValues: z.array(amount).min(1).max(30),
  initialRoundDurationMs: amount,
  roundDurationReductionMs: amount,
  minimumRoundDurationMs: amount,
  roundBankCap: amount,
  defaultMultiplier: amount,
  finalRoundMultiplier: amount,
  autoBankOnMaxChain: z.boolean(),
  endRoundOnCapReached: z.boolean(),
}) satisfies z.ZodType<GameConfig>;

const statistics = z.object({
  questionsAnswered: amount,
  correctAnswers: amount,
  incorrectAnswers: amount,
  manualBankCount: amount,
  automaticBankCount: amount,
  manuallyBankedPoints: amount,
  automaticallyBankedPoints: amount,
  generatedPoints: amount,
  lostPointsOnError: amount,
  securedContribution: amount,
  lostContribution: amount,
  pendingContribution: amount,
  securedContributionAfterMultiplier: amount,
  largestBank: amount,
  totalResponseTimeMs: duration,
  currentPersonalStreak: amount,
  bestPersonalStreak: amount,
});

const scoringFields = {
  chainLevel: amount,
  chainContributions: z.array(z.object({ playerId: text, turnId: text, actionId: text, amount })),
  bankedPoints: amount,
  activePlayerId: text,
  currentTurnId: text,
  turnNumber: amount,
  turnStartedElapsedMs: duration,
  statistics: z.record(z.string(), statistics),
  losses: z.object({ timeout: amount, cap: amount }),
  maxChainLevel: amount,
};

const round = z.object({
  ...scoringFields,
  id: text,
  number: amount,
  config: configSchema,
  status: z.enum(['ready', 'running', 'paused', 'ended']),
  durationMs: duration,
  remainingMs: duration,
  elapsedActiveTimeMs: duration,
  clockAnchorMs: z.number().nullable(),
  multiplier: amount,
  isFinalRound: z.boolean(),
  turnSequence: amount,
  undoStack: z.array(z.object({ transactionId: text, before: z.object(scoringFields) })),
  endReason: z.enum(['timeout', 'cap_reached', 'manual']).optional(),
});

const event = z.object({
  id: text,
  transactionId: text,
  type: z.enum([
    'round_started',
    'round_paused',
    'round_resumed',
    'correct_answer',
    'incorrect_answer',
    'manual_bank',
    'auto_bank',
    'round_ended',
    'player_selected',
    'player_eliminated',
    'correction',
  ]),
  roundNumber: amount,
  turnNumber: amount,
  playerId: text.nullable(),
  remainingMs: duration,
  elapsedMs: duration,
  chainLevelBefore: amount,
  chainLevelAfter: amount,
  potentialBefore: amount,
  potentialAfter: amount,
  bankBefore: amount,
  bankAfter: amount,
  generatedPoints: amount,
  securedPoints: amount,
  lostPoints: amount,
  lossCause: z.enum(['error', 'timeout', 'manual', 'cap']).nullable(),
  prizePoolAfter: amount,
  isReverted: z.boolean(),
});

export const gameStateSchema = z.object({
  id: text,
  status: z.enum(['configuration', 'in_progress', 'between_rounds', 'finished']),
  config: configSchema,
  players: z
    .array(
      z.object({
        id: text,
        name: text,
        color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
        status: z.enum(['active', 'eliminated']),
        turnOrder: amount,
      }),
    )
    .min(2)
    .max(20),
  firstPlayerId: text,
  currentRound: round.nullable(),
  completedRounds: z.array(round),
  prizePool: amount,
  revision: amount,
  history: z.array(event),
}) satisfies z.ZodType<GameState>;
