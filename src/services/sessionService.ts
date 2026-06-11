import type { PersistedSession } from '@/types/common';

const SESSION_KEY = 'ms_session';
const STATS_PROCESSED_KEY = 'ms_total_processed';
const STATS_EXPORTED_KEY = 'ms_total_exported';
const RECENT_ACTIVITY_KEY = 'ms_recent_activity';

export function saveSession(session: PersistedSession): void {
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch (e) {
    console.warn('Failed to save session:', e);
  }
}

export function loadSession(): PersistedSession | null {
  try {
    const saved = localStorage.getItem(SESSION_KEY);
    if (saved) return JSON.parse(saved);
  } catch {}
  return null;
}

export function clearSession(): void {
  localStorage.removeItem(SESSION_KEY);
}

export function incrementProcessed(count: number = 1): void {
  const current = parseInt(localStorage.getItem(STATS_PROCESSED_KEY) || '0');
  localStorage.setItem(STATS_PROCESSED_KEY, (current + count).toString());
}

export function getStats() {
  return {
    totalProcessed: parseInt(localStorage.getItem(STATS_PROCESSED_KEY) || '0'),
    totalExported: parseInt(localStorage.getItem(STATS_EXPORTED_KEY) || '0'),
  };
}

export function addRecentActivity(activity: string): void {
  try {
    const saved = localStorage.getItem(RECENT_ACTIVITY_KEY);
    const activities: Array<{ text: string; time: string }> = saved ? JSON.parse(saved) : [];
    activities.unshift({ text: activity, time: new Date().toLocaleString() });
    // Keep only last 20
    localStorage.setItem(RECENT_ACTIVITY_KEY, JSON.stringify(activities.slice(0, 20)));
  } catch {}
}

export function getRecentActivities(): Array<{ text: string; time: string }> {
  try {
    const saved = localStorage.getItem(RECENT_ACTIVITY_KEY);
    if (saved) return JSON.parse(saved);
  } catch {}
  return [];
}
