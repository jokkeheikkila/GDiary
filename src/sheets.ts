import {
  ABOUT_SHEET,
  CONFIG_HEADERS,
  CONFIG_SHEET,
  DEFAULT_TYPES,
  ENTRIES_SHEET,
  ENTRY_HEADERS,
  SPREADSHEET_TITLE,
  TYPE_COLOR_NAMES,
  type DiaryConfig,
  type ExtraFieldType,
  type TypeConfig,
} from './types';

const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const SHEETS_API = 'https://sheets.googleapis.com/v4/spreadsheets';

const VALID_EXTRA_TYPES = new Set<ExtraFieldType>(['text', 'number', 'yes/no', 'tags']);

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function apiFetch<T>(url: string, token: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      const data = (await res.json()) as { error?: { message?: string } };
      if (data.error?.message) message = data.error.message;
    } catch {
      // ignore JSON parse failure on error body
    }
    throw new ApiError(res.status, message);
  }

  return (await res.json()) as T;
}

export function getSpreadsheetUrl(spreadsheetId: string): string {
  return `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}/edit#gid=0`;
}

export function getConfigSheetUrl(spreadsheetId: string): string {
  return `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}/edit#gid=1`;
}

export async function fetchUserEmail(token: string): Promise<string | null> {
  try {
    const data = await apiFetch<{ user?: { emailAddress?: string } }>(
      `${DRIVE_API}/about?fields=user(emailAddress)`,
      token
    );
    return data.user?.emailAddress?.trim() || null;
  } catch {
    return null;
  }
}

export async function findSpreadsheet(token: string): Promise<string | null> {
  const q = `name='${SPREADSHEET_TITLE}' and mimeType='application/vnd.google-apps.spreadsheet' and trashed=false`;
  const params = new URLSearchParams({
    q,
    fields: 'files(id,name)',
    orderBy: 'modifiedTime desc',
    pageSize: '1',
  });

  const data = await apiFetch<{ files?: Array<{ id: string; name: string }> }>(
    `${DRIVE_API}/files?${params.toString()}`,
    token
  );

  return data.files?.[0]?.id ?? null;
}

function buildDefaultConfigRows(): string[][] {
  const rows: string[][] = [[...CONFIG_HEADERS]];
  for (const type of DEFAULT_TYPES) {
    if (type.extras.length === 0) {
      rows.push([type.name, type.isDefault ? 'TRUE' : 'FALSE', type.color ?? '', '', '', '']);
    } else {
      type.extras.forEach((extra, idx) => {
        rows.push([
          type.name,
          idx === 0 && type.isDefault ? 'TRUE' : 'FALSE',
          idx === 0 ? (type.color ?? '') : '',
          extra.name,
          extra.type,
          extra.options.join(', '),
        ]);
      });
    }
  }
  return rows;
}

function buildAboutRows(): string[][] {
  return [
    ['GDiary — About This Spreadsheet', ''],
    ['', ''],
    ['Origin', 'Created automatically by GDiary (https://gdiary.johei.fi), a lightweight browser-only diary web app.'],
    ['How It Works', 'Your browser sends entries directly to this Google Sheet. There is no GDiary backend server or database.'],
    ['', ''],
    ['Tabs in This File', ''],
    ['Entries', 'All logged diary entries (Date, Type, Text, Extra). Safe to sort, filter, edit, or chart.'],
    ['Config', 'Defines the Type dropdown, default Type, and optional Extra fields shown in GDiary. Edit here, then reload GDiary.'],
    ['About', 'This reference sheet. GDiary does not overwrite this tab after creating the file.'],
    ['', ''],
    ['How to Edit the Config Tab', ''],
    ['Type', 'Name of the diary entry type (shown in the Type dropdown).'],
    ['Default', 'Set to TRUE on the one type you want pre-selected by default.'],
    ['Color', `Optional dot color for the Type chip (${TYPE_COLOR_NAMES.join(', ')} or any #hex color like #ff5500). Leave blank for an automatic color.`],
    ['Extra Name', 'Optional label shown for this type (e.g. "Activity" or "Hours"). Saved in Entries as "<Extra Name>: <value>".'],
    ['Extra Type', 'Input type for Extra: text, number, yes/no, or tags. Leave blank if this type needs no Extra field.'],
    ['Tags list', 'Comma-separated predefined choices used when Extra Type is tags (e.g. "Run, Gym, Walk"). You can also add extra tags when logging an entry.'],
    ['Multiple Extras', 'You can add another row with the same Type name to attach multiple Extra fields to that type.'],
    ['+ New type', 'In the GDiary app, "+ New type" saves a new type into the Config tab for future entries.'],
    ['', ''],
    ['Privacy & Access Control', ''],
    ['Permissions', 'GDiary only requests Google\'s minimal drive.file scope — it can only access this single spreadsheet it created.'],
    ['Privacy Policy', 'https://gdiary.johei.fi/privacy.html'],
    ['Revoke Access', 'https://myaccount.google.com/permissions'],
    ['Support', 'gdiary@googlegroups.com'],
  ];
}

function columnWidthRequest(sheetId: number, colIndex: number, pixelSize: number) {
  return {
    updateDimensionProperties: {
      range: {
        sheetId,
        dimension: 'COLUMNS',
        startIndex: colIndex,
        endIndex: colIndex + 1,
      },
      properties: { pixelSize },
      fields: 'pixelSize',
    },
  };
}

export async function createSpreadsheet(token: string): Promise<string> {
  const created = await apiFetch<{ spreadsheetId: string }>(SHEETS_API, token, {
    method: 'POST',
    body: JSON.stringify({
      properties: { title: SPREADSHEET_TITLE },
      sheets: [
        {
          properties: {
            sheetId: 0,
            title: ENTRIES_SHEET,
            gridProperties: { frozenRowCount: 1 },
          },
        },
        {
          properties: {
            sheetId: 1,
            title: CONFIG_SHEET,
            gridProperties: { frozenRowCount: 1 },
          },
        },
        {
          properties: {
            sheetId: 2,
            title: ABOUT_SHEET,
          },
        },
      ],
    }),
  });

  const spreadsheetId = created.spreadsheetId;
  const configRows = buildDefaultConfigRows();
  const aboutRows = buildAboutRows();

  await apiFetch(`${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`, token, {
    method: 'POST',
    body: JSON.stringify({
      valueInputOption: 'USER_ENTERED',
      data: [
        { range: `${ENTRIES_SHEET}!A1:D1`, values: [[...ENTRY_HEADERS]] },
        { range: `${CONFIG_SHEET}!A1:F${configRows.length}`, values: configRows },
        { range: `${ABOUT_SHEET}!A1:B${aboutRows.length}`, values: aboutRows },
      ],
    }),
  });

  // Enable header filter on Entries, add dropdown lists on Config, set readable column widths, and wrap text on About
  await apiFetch(`${SHEETS_API}/${encodeURIComponent(spreadsheetId)}:batchUpdate`, token, {
    method: 'POST',
    body: JSON.stringify({
      requests: [
        // Default filter on Entries header row (Date, Type, Text, Extra)
        {
          setBasicFilter: {
            filter: {
              range: {
                sheetId: 0,
                startRowIndex: 0,
                startColumnIndex: 0,
                endColumnIndex: ENTRY_HEADERS.length,
              },
            },
          },
        },
        // Config dropdowns: Default (col B), Color (col C), Extra Type (col E)
        {
          setDataValidation: {
            range: {
              sheetId: 1,
              startRowIndex: 1,
              endRowIndex: 200,
              startColumnIndex: 1,
              endColumnIndex: 2,
            },
            rule: {
              condition: {
                type: 'ONE_OF_LIST',
                values: [{ userEnteredValue: 'TRUE' }, { userEnteredValue: 'FALSE' }],
              },
              showCustomUi: true,
              strict: false,
            },
          },
        },
        {
          setDataValidation: {
            range: {
              sheetId: 1,
              startRowIndex: 1,
              endRowIndex: 200,
              startColumnIndex: 2,
              endColumnIndex: 3,
            },
            rule: {
              condition: {
                type: 'ONE_OF_LIST',
                values: TYPE_COLOR_NAMES.map((c) => ({ userEnteredValue: c })),
              },
              showCustomUi: true,
              strict: false,
            },
          },
        },
        {
          setDataValidation: {
            range: {
              sheetId: 1,
              startRowIndex: 1,
              endRowIndex: 200,
              startColumnIndex: 4,
              endColumnIndex: 5,
            },
            rule: {
              condition: {
                type: 'ONE_OF_LIST',
                values: [
                  { userEnteredValue: 'text' },
                  { userEnteredValue: 'number' },
                  { userEnteredValue: 'yes/no' },
                  { userEnteredValue: 'tags' },
                ],
              },
              showCustomUi: true,
              strict: false,
            },
          },
        },
        // Entries column widths (Date, Type, Text, Extra)
        columnWidthRequest(0, 0, 150),
        columnWidthRequest(0, 1, 130),
        columnWidthRequest(0, 2, 380),
        columnWidthRequest(0, 3, 260),
        // Config column widths (Type, Default, Color, Extra Name, Extra Type, Tags list)
        columnWidthRequest(1, 0, 140),
        columnWidthRequest(1, 1, 90),
        columnWidthRequest(1, 2, 110),
        columnWidthRequest(1, 3, 160),
        columnWidthRequest(1, 4, 120),
        columnWidthRequest(1, 5, 320),
        // About column widths + text wrap + bold section headings
        columnWidthRequest(2, 0, 180),
        columnWidthRequest(2, 1, 620),
        {
          repeatCell: {
            range: {
              sheetId: 2,
              startRowIndex: 0,
              endRowIndex: aboutRows.length,
              startColumnIndex: 1,
              endColumnIndex: 2,
            },
            cell: { userEnteredFormat: { wrapStrategy: 'WRAP' } },
            fields: 'userEnteredFormat.wrapStrategy',
          },
        },
        ...aboutRows
          .map((row, idx) => (row[0] && !row[1] ? idx : -1))
          .filter((idx) => idx >= 0)
          .map((rowIndex) => ({
            repeatCell: {
              range: {
                sheetId: 2,
                startRowIndex: rowIndex,
                endRowIndex: rowIndex + 1,
                startColumnIndex: 0,
                endColumnIndex: 1,
              },
              cell: { userEnteredFormat: { textFormat: { bold: true } } },
              fields: 'userEnteredFormat.textFormat.bold',
            },
          })),
      ],
    }),
  });

  return spreadsheetId;
}

function parseExtraType(raw: string | undefined): ExtraFieldType {
  const normalized = (raw ?? '').trim().toLowerCase();
  if (normalized === 'yes/no' || normalized === 'yesno' || normalized === 'boolean') return 'yes/no';
  if (normalized === 'tags' || normalized === 'tag' || normalized === 'multiselect') return 'tags';
  return VALID_EXTRA_TYPES.has(normalized as ExtraFieldType) ? (normalized as ExtraFieldType) : 'text';
}

function parseBoolean(raw: string | undefined): boolean {
  const normalized = (raw ?? '').trim().toLowerCase();
  return normalized === 'true' || normalized === 'yes' || normalized === '1' || normalized === 'x';
}

function parseOptions(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export async function fetchConfig(token: string, spreadsheetId: string): Promise<DiaryConfig> {
  const range = encodeURIComponent(`${CONFIG_SHEET}!A2:F`);
  const data = await apiFetch<{ values?: string[][] }>(
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values/${range}`,
    token
  );

  const rows = data.values ?? [];
  const byLowerName = new Map<string, TypeConfig>();
  const types: TypeConfig[] = [];

  for (const row of rows) {
    const typeName = (row[0] ?? '').trim();
    if (!typeName) continue;

    const lower = typeName.toLowerCase();
    let typeConfig = byLowerName.get(lower);
    if (!typeConfig) {
      typeConfig = {
        name: typeName,
        isDefault: false,
        extras: [],
      };
      byLowerName.set(lower, typeConfig);
      types.push(typeConfig);
    }

    if (parseBoolean(row[1])) {
      typeConfig.isDefault = true;
    }

    const colorRaw = (row[2] ?? '').trim();
    if (colorRaw && !typeConfig.color) {
      typeConfig.color = colorRaw;
    }

    const extraName = (row[3] ?? '').trim();
    if (extraName) {
      typeConfig.extras.push({
        name: extraName,
        type: parseExtraType(row[4]),
        options: parseOptions(row[5]),
      });
    }
  }

  return { types };
}

function escapeSheetText(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

export async function appendConfigType(
  token: string,
  spreadsheetId: string,
  typeName: string
): Promise<void> {
  await apiFetch(
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`${CONFIG_SHEET}!A1`)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({
        values: [[escapeSheetText(typeName), 'FALSE', '', '', '', '']],
      }),
    }
  );
}

function formatLocalTimestamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export interface EntryPayload {
  timestamp: string;
  type: string;
  text: string;
  extra: string;
}

export async function appendEntry(
  token: string,
  spreadsheetId: string,
  entry: EntryPayload
): Promise<void> {
  const timestamp = entry.timestamp
    ? entry.timestamp.replace('T', ' ')
    : formatLocalTimestamp(new Date());
  const row = [
    timestamp,
    escapeSheetText(entry.type),
    escapeSheetText(entry.text),
    escapeSheetText(entry.extra),
  ];

  await apiFetch(
    `${SHEETS_API}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`${ENTRIES_SHEET}!A1`)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    token,
    {
      method: 'POST',
      body: JSON.stringify({ values: [row] }),
    }
  );
}
