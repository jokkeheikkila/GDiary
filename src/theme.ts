export type Theme = 'light' | 'dark';

export const STORAGE_THEME_KEY = 'gdiary_theme';

const THEME_COLORS: Record<Theme, string> = {
  light: '#f2eee7',
  dark: '#1c1a17',
};

let currentTheme: Theme = 'light';

function readStoredTheme(): Theme {
  try {
    const raw = localStorage.getItem(STORAGE_THEME_KEY);
    if (raw === 'dark' || raw === 'light') return raw;
  } catch {
    // ignore storage errors
  }
  return 'light';
}

function applyTheme(theme: Theme): void {
  currentTheme = theme;
  document.documentElement.dataset.theme = theme;

  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) {
    meta.content = THEME_COLORS[theme];
  }
}

export function initTheme(): void {
  applyTheme(readStoredTheme());
}

export function getTheme(): Theme {
  return currentTheme;
}

export function toggleTheme(): Theme {
  const next: Theme = currentTheme === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  try {
    localStorage.setItem(STORAGE_THEME_KEY, next);
  } catch {
    // ignore storage errors
  }
  return next;
}

export function resetTheme(): void {
  try {
    localStorage.removeItem(STORAGE_THEME_KEY);
  } catch {
    // ignore storage errors
  }
  applyTheme('light');
}

function updateToggleButton(btn: HTMLButtonElement): void {
  const isDark = currentTheme === 'dark';
  btn.textContent = isDark ? '☀ Light' : '☾ Dark';
  btn.setAttribute('aria-label', isDark ? 'Switch to light theme' : 'Switch to dark theme');
  btn.title = isDark ? 'Switch to light theme' : 'Switch to dark theme';
}

export function createThemeToggleButton(className = 'btn-link'): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = className;
  updateToggleButton(btn);
  btn.addEventListener('click', () => {
    toggleTheme();
    updateToggleButton(btn);
  });
  return btn;
}
