import { getCachedToken, getLoginHint, getTokenRemainingMinutes } from './auth';
import { STORAGE_THEME_KEY } from './theme';

export interface StorageDialogOptions {
  storageSheetIdKey: string;
  storageSchemaKey: string;
  onClearLocalData: () => void;
}

function createModalShell(id: string, titleText: string): {
  dialog: HTMLDialogElement;
  body: HTMLDivElement;
} {
  const existing = document.getElementById(id) as HTMLDialogElement | null;
  if (existing) existing.remove();

  const dialog = document.createElement('dialog');
  dialog.id = id;
  dialog.className = 'privacy-dialog';

  const header = document.createElement('div');
  header.className = 'dialog-header';

  const title = document.createElement('h2');
  title.textContent = titleText;

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'btn-ghost';
  closeBtn.setAttribute('aria-label', 'Close');
  closeBtn.textContent = '✕';
  closeBtn.addEventListener('click', () => dialog.close());

  header.append(title, closeBtn);

  const body = document.createElement('div');
  body.className = 'dialog-body';

  dialog.append(header, body);

  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) {
      dialog.close();
    }
  });

  dialog.addEventListener('close', () => {
    dialog.remove();
  });

  return { dialog, body };
}

/**
 * Opens a simple About dialog describing what GDiary is and how it works.
 */
export function openAboutDialog(): void {
  const { dialog, body } = createModalShell('about-dialog', 'About');

  const whatSection = document.createElement('section');
  whatSection.className = 'dialog-section';

  const brand = document.createElement('div');
  brand.className = 'brand-row about-brand';

  const logo = document.createElement('img');
  logo.src = '/icon.svg';
  logo.alt = '';
  logo.width = 36;
  logo.height = 36;
  logo.className = 'brand-logo';

  const brandTitle = document.createElement('h1');
  brandTitle.textContent = 'GDiary';

  brand.append(logo, brandTitle);

  const whatText = document.createElement('p');
  whatText.className = 'dialog-text';
  whatText.textContent =
    'GDiary is a simple, fast personal diary that runs entirely in your browser and saves every entry directly into a "GDiary" Google Sheet in your own Google Drive.';
  whatSection.append(brand, whatText);

  const tabsSection = document.createElement('section');
  tabsSection.className = 'dialog-section';
  const tabsTitle = document.createElement('h3');
  tabsTitle.textContent = 'How Your Google Sheet Is Organized';
  const tabsList = document.createElement('ul');
  tabsList.className = 'trust-list';
  for (const item of [
    'Entries — your logged diary rows (Date, Type, Text, Extra).',
    'Config — customize your diary types, default type, and optional Extra fields (text, number, yes/no, tags).',
    'About — quick reference guide inside the spreadsheet.',
  ]) {
    const li = document.createElement('li');
    li.textContent = item;
    tabsList.append(li);
  }
  tabsSection.append(tabsTitle, tabsList);

  const privacySection = document.createElement('section');
  privacySection.className = 'dialog-section';
  const privacyTitle = document.createElement('h3');
  privacyTitle.textContent = 'Privacy';
  const privacyText = document.createElement('p');
  privacyText.className = 'dialog-text';
  privacyText.textContent =
    'There is no backend server or database. GDiary only asks Google for access to the single GDiary sheet it creates (drive.file scope) and cannot see your other Drive files.';
  privacySection.append(privacyTitle, privacyText);

  const authorSection = document.createElement('section');
  authorSection.className = 'dialog-section';
  const authorTitle = document.createElement('h3');
  authorTitle.textContent = 'Author & Source';
  const authorText = document.createElement('p');
  authorText.className = 'dialog-text';
  authorText.textContent = 'Created by Jokke Heikkilä.';

  const links = document.createElement('div');
  links.className = 'dialog-links';

  const githubLink = document.createElement('a');
  githubLink.className = 'sheet-link';
  githubLink.href = 'https://github.com/jokkeheikkila/gdiary';
  githubLink.target = '_blank';
  githubLink.rel = 'noopener noreferrer';
  githubLink.textContent = 'GitHub Repository ↗';

  const policyLink = document.createElement('a');
  policyLink.className = 'sheet-link';
  policyLink.href = '/privacy.html';
  policyLink.target = '_blank';
  policyLink.rel = 'noopener noreferrer';
  policyLink.textContent = 'Privacy Policy ↗';

  links.append(githubLink, policyLink);
  authorSection.append(authorTitle, authorText, links);

  body.append(whatSection, tabsSection, privacySection, authorSection);
  document.body.append(dialog);
  dialog.showModal();
}

function createInspectorRow(label: string, value: string): HTMLDivElement {
  const row = document.createElement('div');
  row.className = 'inspector-row';

  const dt = document.createElement('span');
  dt.className = 'inspector-label';
  dt.textContent = label;

  const dd = document.createElement('code');
  dd.className = 'inspector-value';
  dd.textContent = value;

  row.append(dt, dd);
  return row;
}

function getSchemaSummary(raw: string | null): string {
  if (!raw) return '(not set)';
  try {
    const parsed = JSON.parse(raw) as { types?: unknown[] };
    if (Array.isArray(parsed.types)) {
      return `${parsed.types.length} cached diary types (no diary entries)`;
    }
  } catch {
    // ignore
  }
  return '(cached)';
}

/**
 * Opens a modal dialog showing enforced CSP network destinations, live browser storage state,
 * and a one-click local data wipe button.
 */
export function openStorageDialog(options: StorageDialogOptions): void {
  const { dialog, body } = createModalShell('storage-dialog', 'CSP & Live Storage');

  // 1. Network lock section
  const netSection = document.createElement('section');
  netSection.className = 'dialog-section';
  const netTitle = document.createElement('h3');
  netTitle.textContent = 'Allowed Network Destinations (CSP)';
  const netDesc = document.createElement('p');
  netDesc.className = 'dialog-text';
  netDesc.textContent =
    'This app has no backend server. In production, the browser Content Security Policy restricts all requests to:';
  const netList = document.createElement('ul');
  netList.className = 'trust-list';
  for (const dest of [
    'accounts.google.com — Google Sign-In',
    'www.googleapis.com — Locate your GDiary spreadsheet',
    'sheets.googleapis.com — Read Config & append entries',
  ]) {
    const li = document.createElement('li');
    li.textContent = dest;
    netList.append(li);
  }
  netSection.append(netTitle, netDesc, netList);

  // 2. Live storage inspector
  const storageSection = document.createElement('section');
  storageSection.className = 'dialog-section';
  const storageTitle = document.createElement('h3');
  storageTitle.textContent = 'Live Browser Storage';

  const inspector = document.createElement('div');
  inspector.className = 'inspector';

  const renderInspector = () => {
    const hasToken = Boolean(getCachedToken());
    const minsLeft = getTokenRemainingMinutes();
    const cookieCount = document.cookie
      ? document.cookie.split(';').filter((c) => c.trim()).length
      : 0;
    const sheetId = localStorage.getItem(options.storageSheetIdKey);
    const schemaRaw = localStorage.getItem(options.storageSchemaKey);
    const themePref = localStorage.getItem(STORAGE_THEME_KEY);
    const loginHint = getLoginHint();

    inspector.replaceChildren(
      createInspectorRow(
        'OAuth Token (localStorage)',
        hasToken
          ? `Active (~${minsLeft} min left, cleared on sign-out)`
          : 'Expired / None (refreshes on Add Entry)'
      ),
      createInspectorRow('Cookies', cookieCount === 0 ? 'None (0)' : `${cookieCount} present`),
      createInspectorRow('localStorage: login hint', loginHint || '(not set)'),
      createInspectorRow('localStorage: sheet ID', sheetId || '(not set)'),
      createInspectorRow('localStorage: form cache', getSchemaSummary(schemaRaw)),
      createInspectorRow('localStorage: theme', themePref || 'light (default)'),
      createInspectorRow('Diary entries in browser', 'Never stored locally')
    );
  };

  renderInspector();

  const clearBtn = document.createElement('button');
  clearBtn.type = 'button';
  clearBtn.className = 'btn btn-danger-outline';
  clearBtn.textContent = 'Clear local browser data & sign out';
  clearBtn.addEventListener('click', () => {
    options.onClearLocalData();
    renderInspector();
    clearBtn.textContent = 'Cleared!';
    clearBtn.disabled = true;
  });

  storageSection.append(storageTitle, inspector, clearBtn);

  body.append(netSection, storageSection);
  document.body.append(dialog);
  dialog.showModal();
}
