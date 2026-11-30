// Small per viewer preferences. Every storage access is guarded: private
// windows and blocked storage must never break the page.

export type Theme = 'light' | 'dark';
export type Condition = 'predict' | 'watch';

const THEME_KEY = 'looplens.theme';

export function storedTheme(): Theme | null {
  try {
    const t = localStorage.getItem(THEME_KEY);
    return t === 'light' || t === 'dark' ? t : null;
  } catch {
    return null;
  }
}

export function systemTheme(): Theme {
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function applyTheme(t: Theme) {
  document.documentElement.dataset.theme = t;
  try {
    localStorage.setItem(THEME_KEY, t);
  } catch {
    /* ignore */
  }
}

const params = () => new URLSearchParams(window.location.search);

const ASSIGN_KEY = 'looplens.assigned.v1';

/** ?study: this browser is part of the evaluation and gets a random condition. */
export const urlStudy = (): boolean => params().has('study');

/**
 * ?condition=watch turns predictions off (the evaluation's comparison
 * condition). ?study assigns Predict or Watch at random, once per browser,
 * and keeps it (simple randomization: the analysis reports both group sizes).
 */
export function urlCondition(): Condition {
  const c = params().get('condition');
  if (c === 'watch' || c === 'predict') return c;
  if (!urlStudy()) return 'predict';
  try {
    const saved = localStorage.getItem(ASSIGN_KEY);
    if (saved === 'watch' || saved === 'predict') return saved;
  } catch {
    /* storage blocked: assign for this visit only */
  }
  const a = new Uint8Array(1);
  crypto.getRandomValues(a);
  const pick: Condition = a[0] % 2 ? 'watch' : 'predict';
  try {
    localStorage.setItem(ASSIGN_KEY, pick);
  } catch {
    /* ignore */
  }
  return pick;
}

/** ?notes shows the design notes overlay from the start (the Design notes button toggles it too). */
export function urlNotes(): boolean {
  const n = params().get('notes');
  return n !== null && n !== '0' && n !== 'false';
}
