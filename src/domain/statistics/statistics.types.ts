/** Données brutes (§14.3) : taux, moyennes et totaux en sont dérivés. */
export interface PlayerStatistics {
  questionsAnswered: number;
  correctAnswers: number;
  incorrectAnswers: number;
  manualBankCount: number;
  automaticBankCount: number;
  manuallyBankedPoints: number;
  automaticallyBankedPoints: number;
  generatedPoints: number;
  lostPointsOnError: number;
  securedContribution: number;
  lostContribution: number;
  pendingContribution: number;
  securedContributionAfterMultiplier: number;
  largestBank: number;
  totalResponseTimeMs: number;
  currentPersonalStreak: number;
  bestPersonalStreak: number;
}

export interface PlayerMetrics extends PlayerStatistics {
  successRate: number | null;
  failureRate: number | null;
  averageResponseTimeMs: number | null;
  totalBankCount: number;
  totalBankedPoints: number;
  averageBank: number | null;
}

export interface CollectiveStatistics {
  questionsAnswered: number;
  correctAnswers: number;
  incorrectAnswers: number;
  successRate: number | null;
  generatedPoints: number;
  securedPoints: number;
  bankedPoints: number;
  lostOnError: number;
  lostOnTimeout: number;
  lostOnCap: number;
  pendingPoints: number;
  manualBankCount: number;
  automaticBankCount: number;
  averageBank: number | null;
  largestBank: number;
  maxChainLevel: number;
  securingEfficiency: number | null;
  capAttainment: number | null;
  pointsPerMinute: number | null;
  activeTimeMs: number;
  prizeAfterMultiplier: number;
}
