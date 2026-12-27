import type { CollectiveStatistics, PlayerMetrics } from '../domain/statistics/statistics.types';

export type ValueFormat = 'count' | 'points' | 'percent' | 'seconds' | 'rate';

export interface MetricDefinition<T> {
  key: keyof T & string;
  label: string;
  format: ValueFormat;
}

/** Colonnes du tableau et de l'export individuels, dans le même ordre (§6). */
export const PLAYER_METRICS: MetricDefinition<PlayerMetrics>[] = [
  { key: 'questionsAnswered', label: 'Questions', format: 'count' },
  { key: 'correctAnswers', label: 'Bonnes', format: 'count' },
  { key: 'incorrectAnswers', label: 'Mauvaises', format: 'count' },
  { key: 'successRate', label: 'Réussite', format: 'percent' },
  { key: 'failureRate', label: 'Échec', format: 'percent' },
  { key: 'averageResponseTimeMs', label: 'Temps moyen', format: 'seconds' },
  { key: 'bestPersonalStreak', label: 'Meilleure série', format: 'count' },
  { key: 'generatedPoints', label: 'Générés', format: 'points' },
  { key: 'manualBankCount', label: 'Banques man.', format: 'count' },
  { key: 'automaticBankCount', label: 'Banques auto', format: 'count' },
  { key: 'totalBankCount', label: 'Banques', format: 'count' },
  { key: 'manuallyBankedPoints', label: 'Banqués man.', format: 'points' },
  { key: 'automaticallyBankedPoints', label: 'Banqués auto', format: 'points' },
  { key: 'totalBankedPoints', label: 'Total banqués', format: 'points' },
  { key: 'lostPointsOnError', label: 'Perdus', format: 'points' },
  { key: 'securedContribution', label: 'Contrib. sécurisée', format: 'points' },
  { key: 'lostContribution', label: 'Contrib. perdue', format: 'points' },
  { key: 'pendingContribution', label: 'Contrib. en attente', format: 'points' },
  { key: 'securedContributionAfterMultiplier', label: 'Sécurisée × mult.', format: 'points' },
  { key: 'averageBank', label: 'Banque moyenne', format: 'points' },
  { key: 'largestBank', label: 'Plus grosse Banque', format: 'points' },
];

export const COLLECTIVE_METRICS: MetricDefinition<CollectiveStatistics>[] = [
  { key: 'questionsAnswered', label: 'Questions résolues', format: 'count' },
  { key: 'correctAnswers', label: 'Bonnes réponses', format: 'count' },
  { key: 'incorrectAnswers', label: 'Mauvaises réponses', format: 'count' },
  { key: 'successRate', label: 'Taux de réussite', format: 'percent' },
  { key: 'generatedPoints', label: 'Points générés', format: 'points' },
  { key: 'securedPoints', label: 'Points sécurisés', format: 'points' },
  { key: 'lostOnError', label: 'Perdus sur erreur', format: 'points' },
  { key: 'lostOnTimeout', label: 'Perdus à la clôture', format: 'points' },
  { key: 'lostOnCap', label: 'Perdus sur plafond', format: 'points' },
  { key: 'pendingPoints', label: 'En attente', format: 'points' },
  { key: 'manualBankCount', label: 'Banques manuelles', format: 'count' },
  { key: 'automaticBankCount', label: 'Banques automatiques', format: 'count' },
  { key: 'averageBank', label: 'Banque moyenne', format: 'points' },
  { key: 'largestBank', label: 'Plus grosse Banque', format: 'points' },
  { key: 'maxChainLevel', label: 'Chaîne maximale', format: 'count' },
  { key: 'securingEfficiency', label: 'Efficacité de sécurisation', format: 'percent' },
  { key: 'capAttainment', label: 'Objectif de manche atteint', format: 'percent' },
  { key: 'pointsPerMinute', label: 'Points par minute', format: 'rate' },
  { key: 'prizeAfterMultiplier', label: 'Gains après multiplicateurs', format: 'points' },
];

const integer = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
const percent = new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 2 });
const decimal = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });

export const NOT_AVAILABLE = '—';

export const formatPoints = (value: number): string => integer.format(value);

export function formatValue(value: number | null, format: ValueFormat): string {
  if (value === null) return NOT_AVAILABLE;
  if (format === 'percent') return percent.format(value);
  if (format === 'seconds') return `${decimal.format(value / 1_000)} s`;
  return integer.format(value);
}
