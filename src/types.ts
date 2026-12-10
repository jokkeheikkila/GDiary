export type ExtraFieldType = 'text' | 'number' | 'yes/no' | 'tags';

export interface ExtraConfig {
  name: string;
  type: ExtraFieldType;
  options: string[];
}

export interface TypeConfig {
  name: string;
  isDefault: boolean;
  color?: string;
  extras: ExtraConfig[];
}

export interface DiaryConfig {
  types: TypeConfig[];
}

export interface DiaryDraft {
  timestamp: string;
  selectedType: string;
  customType: string;
  text: string;
  extraValues: Record<string, string>;
}

export const SPREADSHEET_TITLE = 'GDiary';
export const ENTRIES_SHEET = 'Entries';
export const CONFIG_SHEET = 'Config';
export const ABOUT_SHEET = 'About';

export const TYPE_ADD_NEW = '__gdiary_add_new__';

export const ENTRY_HEADERS = ['Date', 'Type', 'Text', 'Extra'] as const;
export const CONFIG_HEADERS = ['Type', 'Default', 'Color', 'Extra Name', 'Extra Type', 'Tags list'] as const;

export const TYPE_COLOR_PALETTE: Record<string, string> = {
  slate: '#94a3b8',
  green: '#4ade80',
  blue: '#60a5fa',
  orange: '#fb923c',
  purple: '#c084fc',
  pink: '#f472b6',
  teal: '#2dd4bf',
  yellow: '#facc15',
  red: '#f87171',
};

export const TYPE_COLOR_NAMES = Object.keys(TYPE_COLOR_PALETTE);

export const DEFAULT_TYPES: TypeConfig[] = [
  {
    name: 'General',
    isDefault: true,
    color: 'slate',
    extras: [],
  },
  {
    name: 'Sport',
    isDefault: false,
    color: 'green',
    extras: [
      {
        name: 'Activity',
        type: 'tags',
        options: ['Run', 'Gym', 'Walk', 'Cycling'],
      },
      {
        name: 'Outdoor',
        type: 'yes/no',
        options: [],
      },
    ],
  },
  {
    name: 'Work',
    isDefault: false,
    color: 'blue',
    extras: [
      {
        name: 'Hours',
        type: 'number',
        options: [],
      },
    ],
  },
  {
    name: 'Health',
    isDefault: false,
    color: 'orange',
    extras: [
      {
        name: 'Note',
        type: 'text',
        options: [],
      },
    ],
  },
];
