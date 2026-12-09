export type ExtraFieldType = 'text' | 'number' | 'yes/no' | 'tags';

export interface ExtraConfig {
  name: string;
  type: ExtraFieldType;
  options: string[];
}

export interface TypeConfig {
  name: string;
  isDefault: boolean;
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

export const TYPE_OTHER = '__gdiary_other__';
export const TYPE_ADD_NEW = '__gdiary_add_new__';

export const ENTRY_HEADERS = ['Date', 'Type', 'Text', 'Extra'] as const;
export const CONFIG_HEADERS = ['Type', 'Default', 'Extra Name', 'Extra Type', 'Tags list'] as const;

export const DEFAULT_TYPES: TypeConfig[] = [
  {
    name: 'General',
    isDefault: true,
    extras: [],
  },
  {
    name: 'Sport',
    isDefault: false,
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
    extras: [
      {
        name: 'Note',
        type: 'text',
        options: [],
      },
    ],
  },
];
