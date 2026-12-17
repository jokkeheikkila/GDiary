import './style.css';
import { clearToken, getCachedToken, getValidToken, requestToken, signOut } from './auth';
import { hasNonDefaultDraft, readDiaryForm, renderDiaryForm } from './form';
import {
  ApiError,
  appendConfigType,
  appendEntry,
  createSpreadsheet,
  fetchConfig,
  findSpreadsheet,
  getConfigSheetUrl,
  getSpreadsheetUrl,
} from './sheets';
import { createThemeToggleButton, initTheme, resetTheme } from './theme';
import { openAboutDialog, openStorageDialog } from './transparency';
import type { DiaryConfig } from './types';

const STORAGE_SHEET_ID = 'gdiary_spreadsheet_id';
const STORAGE_CONFIG = 'gdiary_config_cache_v2';
const STORAGE_RETURNING = 'gdiary_returning';

const CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '').trim();

interface AppState {
  signedIn: boolean;
  spreadsheetId: string | null;
  config: DiaryConfig | null;
  busy: boolean;
  syncing: boolean;
}

const state: AppState = {
  signedIn: false,
  spreadsheetId: localStorage.getItem(STORAGE_SHEET_ID),
  config: loadCachedConfig(),
  busy: false,
  syncing: false,
};

const app = document.getElementById('app') as HTMLElement;

let statusEl: HTMLParagraphElement | null = null;
let statusTimer: number | null = null;
let savedBtnTimer: number | null = null;
let formEl: HTMLFormElement | null = null;
let fieldsContainerEl: HTMLDivElement | null = null;
let submitBtnEl: HTMLButtonElement | null = null;
let sheetBannerEl: HTMLDivElement | null = null;
let sheetLinkEl: HTMLAnchorElement | null = null;

function loadCachedConfig(): DiaryConfig | null {
  try {
    const raw = localStorage.getItem(STORAGE_CONFIG);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DiaryConfig;
    if (Array.isArray(parsed.types)) {
      return parsed;
    }
  } catch {
    // ignore corrupt cache
  }
  return null;
}

function saveCachedConfig(config: DiaryConfig): void {
  state.config = config;
  localStorage.setItem(STORAGE_CONFIG, JSON.stringify(config));
}

function saveSpreadsheetId(id: string | null): void {
  state.spreadsheetId = id;
  if (id) {
    localStorage.setItem(STORAGE_SHEET_ID, id);
  } else {
    localStorage.removeItem(STORAGE_SHEET_ID);
  }
}

function setStatus(message: string, tone: 'neutral' | 'ok' | 'error' = 'neutral'): void {
  if (statusTimer !== null) {
    window.clearTimeout(statusTimer);
    statusTimer = null;
  }
  if (!statusEl) return;
  statusEl.textContent = message;
  statusEl.className = `status status-${tone}`;
  statusEl.hidden = !message;

  if (message && tone === 'ok') {
    statusTimer = window.setTimeout(() => {
      if (statusEl) {
        statusEl.textContent = '';
        statusEl.hidden = true;
      }
      statusTimer = null;
    }, 4000);
  }
}

async function withAuthRetry<T>(fn: (token: string) => Promise<T>): Promise<T> {
  const token = await getValidToken(CLIENT_ID);
  try {
    return await fn(token);
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) {
      clearToken();
      const freshToken = await requestToken(CLIENT_ID, '');
      return fn(freshToken);
    }
    throw err;
  }
}

async function ensureSpreadsheetId(): Promise<string> {
  if (state.spreadsheetId) return state.spreadsheetId;

  const existing = await withAuthRetry((token) => findSpreadsheet(token));
  if (existing) {
    saveSpreadsheetId(existing);
    return existing;
  }

  setStatus('Creating your GDiary spreadsheet (Entries, Config, About)...');
  const created = await withAuthRetry((token) => createSpreadsheet(token));
  saveSpreadsheetId(created);
  return created;
}

function configsEqual(a: DiaryConfig | null, b: DiaryConfig): boolean {
  if (!a) return false;
  return JSON.stringify(a.types) === JSON.stringify(b.types);
}

function setRefreshButtonBusy(busy: boolean): void {
  const btn = fieldsContainerEl?.querySelector<HTMLButtonElement>('[data-refresh-types-btn]');
  if (!btn) return;
  btn.disabled = busy;
  btn.classList.toggle('is-spinning', busy);
}

async function syncFromSheet(manual = false): Promise<void> {
  if (state.syncing) return;
  state.syncing = true;
  if (manual) {
    setRefreshButtonBusy(true);
    setStatus('Refreshing types...');
  }

  try {
    let sheetId = await ensureSpreadsheetId();
    let freshConfig: DiaryConfig;

    try {
      freshConfig = await withAuthRetry((token) => fetchConfig(token, sheetId));
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        saveSpreadsheetId(null);
        localStorage.removeItem(STORAGE_CONFIG);
        sheetId = await ensureSpreadsheetId();
        freshConfig = await withAuthRetry((token) => fetchConfig(token, sheetId));
      } else {
        throw err;
      }
    }

    const configUrl = getConfigSheetUrl(sheetId);

    if (sheetLinkEl && sheetBannerEl) {
      sheetLinkEl.href = getSpreadsheetUrl(sheetId);
      sheetBannerEl.hidden = false;
    }

    const changed = !configsEqual(state.config, freshConfig);
    const prevConfig = state.config;
    saveCachedConfig(freshConfig);

    if (fieldsContainerEl && formEl && (changed || fieldsContainerEl.childElementCount === 0)) {
      const draft =
        prevConfig && hasNonDefaultDraft(formEl, prevConfig)
          ? readDiaryForm(formEl, prevConfig).draft
          : undefined;
      renderDiaryForm(fieldsContainerEl, freshConfig, draft, configUrl, handleRefreshTypes);
    } else if (fieldsContainerEl) {
      const editLink = fieldsContainerEl.querySelector<HTMLAnchorElement>('[data-edit-types-link]');
      if (editLink) {
        editLink.href = configUrl;
        editLink.hidden = false;
      }
    }

    if (submitBtnEl) {
      submitBtnEl.disabled = false;
    }

    if (manual) {
      setStatus(changed ? 'Types updated.' : 'Types are up to date.', 'ok');
    } else if (statusEl?.classList.contains('status-neutral')) {
      setStatus('');
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load Config tab.';
    setStatus(message, 'error');
  } finally {
    state.syncing = false;
    setRefreshButtonBusy(false);
  }
}

function handleRefreshTypes(): void {
  void syncFromSheet(true);
}

async function handleSubmit(event: SubmitEvent): Promise<void> {
  event.preventDefault();
  if (!formEl || !fieldsContainerEl || !state.config || state.busy) return;

  const result = readDiaryForm(formEl, state.config);
  if (result.error) {
    setStatus(result.error, 'error');
    return;
  }

  state.busy = true;
  if (savedBtnTimer !== null) {
    window.clearTimeout(savedBtnTimer);
    savedBtnTimer = null;
  }
  if (submitBtnEl) {
    submitBtnEl.disabled = true;
    submitBtnEl.classList.remove('btn-saved');
    submitBtnEl.textContent = 'Saving...';
  }
  setStatus('');

  let savedOk = false;
  try {
    const hadValidToken = Boolean(getCachedToken());
    const sheetId = await ensureSpreadsheetId();

    if (result.isAddNew) {
      const exists = state.config.types.some(
        (t) => t.name.toLowerCase() === result.resolvedType.toLowerCase()
      );
      if (!exists) {
        await withAuthRetry((token) => appendConfigType(token, sheetId, result.resolvedType));
        const updatedConfig: DiaryConfig = {
          types: [
            ...state.config.types,
            { name: result.resolvedType, isDefault: false, extras: [] },
          ],
        };
        saveCachedConfig(updatedConfig);
      }
    }

    await withAuthRetry((token) =>
      appendEntry(token, sheetId, {
        timestamp: result.draft.timestamp,
        type: result.resolvedType,
        text: result.draft.text,
        extra: result.formattedExtra,
      })
    );

    savedOk = true;
    renderDiaryForm(
      fieldsContainerEl,
      state.config,
      undefined,
      getConfigSheetUrl(sheetId),
      handleRefreshTypes
    );

    if (submitBtnEl) {
      submitBtnEl.classList.add('btn-saved');
      submitBtnEl.textContent = '✓ Saved';
      savedBtnTimer = window.setTimeout(() => {
        if (submitBtnEl && !state.busy) {
          submitBtnEl.classList.remove('btn-saved');
          submitBtnEl.textContent = 'Add Entry';
        }
        savedBtnTimer = null;
      }, 1500);
    }

    // If the token had expired before submit, we just re-authenticated — sync latest Config from Sheet.
    if (!hadValidToken) {
      void syncFromSheet();
    }
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      saveSpreadsheetId(null);
      setStatus('Spreadsheet was not found in Drive. Reload the page to recreate it (draft kept).', 'error');
    } else {
      const message = err instanceof Error ? err.message : 'Failed to save entry.';
      setStatus(`${message} Your draft was kept.`, 'error');
    }
  } finally {
    state.busy = false;
    if (submitBtnEl) {
      submitBtnEl.disabled = false;
      if (!savedOk) {
        submitBtnEl.classList.remove('btn-saved');
        submitBtnEl.textContent = 'Add Entry';
      }
    }
  }
}

async function handleSignIn(): Promise<void> {
  setStatus('Signing in...');
  try {
    await requestToken(CLIENT_ID, '');
    localStorage.setItem(STORAGE_RETURNING, '1');
    state.signedIn = true;
    renderSignedIn();
    await syncFromSheet();
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Sign-in cancelled.';
    setStatus(message, 'error');
  }
}

function handleSignOut(): void {
  localStorage.removeItem(STORAGE_RETURNING);
  signOut();
  state.signedIn = false;
  renderSignedOut();
}

function clearAllLocalData(): void {
  localStorage.removeItem(STORAGE_RETURNING);
  resetTheme();
  signOut();
  state.signedIn = false;
  state.config = null;
  saveSpreadsheetId(null);
  localStorage.removeItem(STORAGE_CONFIG);
  renderSignedOut();
}

function showStorageDialog(): void {
  openStorageDialog({
    storageSheetIdKey: STORAGE_SHEET_ID,
    storageSchemaKey: STORAGE_CONFIG,
    onClearLocalData: clearAllLocalData,
  });
}

function renderMissingConfig(): void {
  app.innerHTML = `
    <section class="card">
      <h1>GDiary</h1>
      <p class="subtitle">Missing <code>VITE_GOOGLE_CLIENT_ID</code>.</p>
      <p class="help">
        Copy <code>.env.example</code> to <code>.env.local</code>, add your Google OAuth 2.0 Web Client ID, and restart Vite.
      </p>
    </section>
  `;
}

function createBrandRow(size: number): HTMLDivElement {
  const brand = document.createElement('div');
  brand.className = 'brand-row';

  const logo = document.createElement('img');
  logo.src = '/icon.svg';
  logo.alt = '';
  logo.width = size;
  logo.height = size;
  logo.className = 'brand-logo';

  const title = document.createElement('h1');
  title.textContent = 'GDiary';

  brand.append(logo, title);
  return brand;
}

function renderSignedOut(): void {
  app.replaceChildren();
  formEl = null;
  fieldsContainerEl = null;
  submitBtnEl = null;
  sheetBannerEl = null;
  sheetLinkEl = null;

  const card = document.createElement('section');
  card.className = 'card auth-card';

  const authHeader = document.createElement('div');
  authHeader.className = 'auth-header';
  authHeader.append(createBrandRow(36), createThemeToggleButton());

  const subtitle = document.createElement('p');
  subtitle.className = 'subtitle';
  subtitle.textContent = 'A fast, private diary saved directly to your own Google Sheet.';

  const note = document.createElement('p');
  note.className = 'auth-note';
  note.textContent = 'Everything runs locally in your browser — no server, no tracking.';

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn btn-google';
  btn.innerHTML = `
    <svg class="google-icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path fill="#4285F4" d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/>
      <path fill="#34A853" d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.615 24 12.255 24z"/>
      <path fill="#FBBC05" d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 0 0 0 10.76l3.98-3.09z"/>
      <path fill="#EA4335" d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.64 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/>
    </svg>
    <span>Sign in with Google</span>
  `;
  btn.addEventListener('click', () => {
    void handleSignIn();
  });

  statusEl = document.createElement('p');
  statusEl.className = 'status';
  statusEl.hidden = true;

  card.append(authHeader, subtitle, note, btn);

  const footer = document.createElement('div');
  footer.className = 'auth-footer';

  const aboutBtn = document.createElement('button');
  aboutBtn.type = 'button';
  aboutBtn.className = 'btn-link';
  aboutBtn.textContent = 'About';
  aboutBtn.addEventListener('click', openAboutDialog);

  const storageBtn = document.createElement('button');
  storageBtn.type = 'button';
  storageBtn.className = 'btn-link';
  storageBtn.textContent = 'CSP & Storage';
  storageBtn.addEventListener('click', showStorageDialog);

  const privacyLink = document.createElement('a');
  privacyLink.className = 'privacy-link';
  privacyLink.href = '/privacy.html';
  privacyLink.textContent = 'Privacy Policy';

  footer.append(aboutBtn, storageBtn, privacyLink);

  card.append(statusEl, footer);
  app.append(card);
}

function renderSignedIn(): void {
  app.replaceChildren();

  const header = document.createElement('header');
  header.className = 'topbar';

  const brand = createBrandRow(36);

  const tools = document.createElement('div');
  tools.className = 'topbar-actions';

  const signOutBtn = document.createElement('button');
  signOutBtn.type = 'button';
  signOutBtn.className = 'btn-ghost';
  signOutBtn.textContent = 'Sign out';
  signOutBtn.addEventListener('click', handleSignOut);

  tools.append(createThemeToggleButton(), signOutBtn);
  header.append(brand, tools);

  const card = document.createElement('section');
  card.className = 'card';

  sheetBannerEl = document.createElement('div');
  sheetBannerEl.className = 'sheet-banner';

  const sheetNote = document.createElement('p');
  sheetNote.className = 'sheet-note';
  sheetNote.textContent = 'Save diary entries to your Google Drive.';

  sheetLinkEl = document.createElement('a');
  sheetLinkEl.className = 'sheet-link sheet-link-with-icon';
  sheetLinkEl.target = '_blank';
  sheetLinkEl.rel = 'noopener noreferrer';
  sheetLinkEl.innerHTML = `
    <svg class="sheets-icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path fill="#0F9D58" d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6z"/>
      <path fill="#87CEAC" d="M14 2v6h6l-6-6z"/>
      <path fill="#ffffff" d="M8 12h8v1.6H8V12zm0 3h8v1.6H8V15zm3-3h1.6v4.6H11V12z"/>
    </svg>
    <span>Open GDiary sheet ↗</span>
  `;
  if (state.spreadsheetId) {
    sheetLinkEl.href = getSpreadsheetUrl(state.spreadsheetId);
  } else {
    sheetBannerEl.hidden = true;
  }
  sheetBannerEl.append(sheetNote, sheetLinkEl);

  formEl = document.createElement('form');
  formEl.className = 'diary-form';
  formEl.addEventListener('submit', (e) => {
    void handleSubmit(e);
  });

  // Allow Ctrl+Enter / Cmd+Enter to submit quickly from textarea
  formEl.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      formEl?.requestSubmit();
    }
  });

  fieldsContainerEl = document.createElement('div');
  fieldsContainerEl.className = 'fields';

  const actions = document.createElement('div');
  actions.className = 'actions';

  submitBtnEl = document.createElement('button');
  submitBtnEl.type = 'submit';
  submitBtnEl.className = 'btn btn-primary';
  submitBtnEl.textContent = 'Add Entry';

  actions.append(submitBtnEl);

  statusEl = document.createElement('p');
  statusEl.className = 'status';
  statusEl.hidden = true;

  formEl.append(fieldsContainerEl, actions);
  card.append(sheetBannerEl, formEl, statusEl);

  const footer = document.createElement('div');
  footer.className = 'privacy-footer';

  const aboutBtn = document.createElement('button');
  aboutBtn.type = 'button';
  aboutBtn.className = 'btn-link';
  aboutBtn.textContent = 'About';
  aboutBtn.addEventListener('click', openAboutDialog);

  const storageBtn = document.createElement('button');
  storageBtn.type = 'button';
  storageBtn.className = 'btn-link';
  storageBtn.textContent = 'CSP & Storage';
  storageBtn.addEventListener('click', showStorageDialog);

  footer.append(aboutBtn, storageBtn);
  app.append(header, card, footer);

  if (state.config) {
    renderDiaryForm(
      fieldsContainerEl,
      state.config,
      undefined,
      state.spreadsheetId ? getConfigSheetUrl(state.spreadsheetId) : undefined,
      handleRefreshTypes
    );
    submitBtnEl.disabled = false;
  } else {
    submitBtnEl.disabled = true;
    setStatus('Loading types from your Google Sheet...');
  }
}

function init(): void {
  initTheme();

  if (!CLIENT_ID) {
    renderMissingConfig();
    return;
  }

  const hasToken = Boolean(getCachedToken());
  const isReturning =
    localStorage.getItem(STORAGE_RETURNING) === '1' &&
    Boolean(state.spreadsheetId) &&
    Boolean(state.config);

  if (hasToken || isReturning) {
    state.signedIn = true;
    renderSignedIn();
    if (hasToken) {
      void syncFromSheet();
    }
  } else {
    renderSignedOut();
  }

  // Silently sync Config when returning to the tab (e.g. after editing Config in Google Sheets)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && state.signedIn && getCachedToken()) {
      void syncFromSheet();
    }
  });
}

init();
