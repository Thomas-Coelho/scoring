/** Source de temps monotone, injectable pour des tests déterministes (§17). */
export interface Clock {
  now(): number;
}

export interface TimedState {
  status: 'ready' | 'running' | 'paused' | 'ended';
  durationMs: number;
  remainingMs: number;
  elapsedActiveTimeMs: number;
  /** Instant monotone du dernier calcul ; `null` hors exécution. */
  clockAnchorMs: number | null;
}

export function elapsedAt(timer: TimedState, now: number): number {
  const isRunning = timer.status === 'running' && timer.clockAnchorMs !== null;
  const delta = isRunning ? Math.max(0, now - (timer.clockAnchorMs ?? now)) : 0;
  return Math.min(timer.durationMs, timer.elapsedActiveTimeMs + delta);
}

export const remainingAt = (timer: TimedState, now: number): number => timer.durationMs - elapsedAt(timer, now);

export function syncClock<T extends TimedState>(timer: T, now: number): T {
  const elapsed = elapsedAt(timer, now);
  return {
    ...timer,
    elapsedActiveTimeMs: elapsed,
    remainingMs: timer.durationMs - elapsed,
    clockAnchorMs: timer.status === 'running' ? now : null,
  };
}

export function formatClock(ms: number): string {
  const seconds = Math.ceil(Math.max(0, ms) / 1_000);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`;
}

export type TimerPhase = 'normal' | 'warning' | 'critical';

const WARNING_SECONDS = 30;
const CRITICAL_SECONDS = 10;

export function timerPhase(ms: number): TimerPhase {
  const seconds = Math.ceil(ms / 1_000);
  if (seconds > WARNING_SECONDS) return 'normal';
  return seconds > CRITICAL_SECONDS ? 'warning' : 'critical';
}
