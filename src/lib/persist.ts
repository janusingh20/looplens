import { byId } from '../content/problems';
import { initSession, type SessionState } from '../sim/session';
import { simulate } from '../sim/simulate';

// Problem attempts are kept in this browser (localStorage), next to the
// journey, so a learner can close the tab and pick up later (constraint C1).
// Anything that doesn't match the current problem bank exactly is dropped
// instead of trusted.

const KEY = 'looplens.sessions.v2';

export function parseSessions(raw: string | null): Record<string, SessionState> {
  if (!raw) return {};
  try {
    const data = JSON.parse(raw) as Record<string, SessionState>;
    const out: Record<string, SessionState> = {};
    for (const [key, s] of Object.entries(data)) {
      try {
        const p = s && typeof s.problemId === 'string' ? byId(s.problemId) : undefined;
        if (!p || !['worked', 'faded', 'independent', 'watch'].includes(s.mode)) continue;
        const fresh = initSession(p, s.mode, simulate(p));
        if (!Array.isArray(s.records) || s.records.length !== fresh.slots.length) continue;
        if (JSON.stringify(s.slots) !== JSON.stringify(fresh.slots)) continue;
        out[key] = s;
      } catch {
        /* skip this entry */
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function loadSessions(): Record<string, SessionState> {
  try {
    return parseSessions(localStorage.getItem(KEY));
  } catch {
    return {};
  }
}

export function saveSessions(all: Record<string, SessionState>) {
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* storage blocked or full: progress just won't survive a reload */
  }
}
