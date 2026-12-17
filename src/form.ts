import {
  TYPE_ADD_NEW,
  TYPE_COLOR_PALETTE,
  type DiaryConfig,
  type DiaryDraft,
  type ExtraConfig,
  type TypeConfig,
} from './types';

const FALLBACK_DOT_COLORS = Object.values(TYPE_COLOR_PALETTE);
const HEX_COLOR_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

function resolveTypeDotColor(type: TypeConfig, index: number): string {
  const raw = type.color?.trim();
  if (raw) {
    const named = TYPE_COLOR_PALETTE[raw.toLowerCase()];
    if (named) return named;
    if (HEX_COLOR_RE.test(raw)) return raw;
  }
  const lower = type.name.toLowerCase();
  if (lower === 'general') return TYPE_COLOR_PALETTE.slate;
  if (lower === 'sport') return TYPE_COLOR_PALETTE.green;
  if (lower === 'work') return TYPE_COLOR_PALETTE.blue;
  if (lower === 'health') return TYPE_COLOR_PALETTE.orange;
  return FALLBACK_DOT_COLORS[index % FALLBACK_DOT_COLORS.length];
}

export function localNowInput(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

function splitTimestamp(ts: string): { date: string; time: string } {
  const fallback = localNowInput();
  const normalized = (ts || fallback).replace(' ', 'T');
  const [datePart, timePart] = normalized.split('T');
  const [fallbackDate, fallbackTime] = fallback.split('T');
  return {
    date: datePart && /^\d{4}-\d{2}-\d{2}$/.test(datePart) ? datePart : fallbackDate,
    time: timePart && /^\d{2}:\d{2}/.test(timePart) ? timePart.slice(0, 5) : fallbackTime,
  };
}

export function getDefaultTypeName(config: DiaryConfig): string {
  const explicit = config.types.find((t) => t.isDefault);
  return explicit?.name ?? config.types[0]?.name ?? TYPE_ADD_NEW;
}

function findTypeConfig(config: DiaryConfig, selectedType: string): TypeConfig | undefined {
  return config.types.find((t) => t.name === selectedType);
}

function extraInputName(index: number): string {
  return `gdiary_extra_${index}`;
}

function createTagChip(name: string, value: string, checked: boolean): HTMLLabelElement {
  const chip = document.createElement('label');
  chip.className = 'chip';

  const cb = document.createElement('input');
  cb.type = 'checkbox';
  cb.name = name;
  cb.value = value;
  cb.checked = checked;

  const span = document.createElement('span');
  span.textContent = value;

  chip.append(cb, span);
  return chip;
}

function renderExtras(
  container: HTMLElement,
  extras: ExtraConfig[],
  initialValues?: Record<string, string>
): void {
  container.replaceChildren();
  container.hidden = extras.length === 0;
  if (extras.length === 0) return;

  extras.forEach((extra, index) => {
    const group = document.createElement('div');
    group.className = 'field';
    group.dataset.extraName = extra.name;
    group.dataset.extraType = extra.type;

    const id = `gdiary-extra-${index}`;
    const name = extraInputName(index);
    const val = initialValues?.[extra.name] ?? '';

    const label = document.createElement('label');
    label.className = 'field-label';
    if (extra.type !== 'tags' && extra.type !== 'yes/no') {
      label.htmlFor = id;
    }
    label.textContent = extra.name;
    group.append(label);

    if (extra.type === 'tags') {
      const selectedList = val
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const selectedSet = new Set(selectedList);

      const allTags = [...extra.options];
      for (const s of selectedList) {
        if (!allTags.some((t) => t.toLowerCase() === s.toLowerCase())) {
          allTags.push(s);
        }
      }

      const chips = document.createElement('div');
      chips.className = 'chip-group';

      for (const opt of allTags) {
        chips.append(createTagChip(name, opt, selectedSet.has(opt)));
      }

      const addTagBtn = document.createElement('button');
      addTagBtn.type = 'button';
      addTagBtn.className = 'chip-add-btn';
      addTagBtn.textContent = '+ tag';

      const addRow = document.createElement('div');
      addRow.className = 'tag-add-row';
      addRow.hidden = true;

      const addInput = document.createElement('input');
      addInput.type = 'text';
      addInput.name = `${name}_custom`;
      addInput.placeholder = 'New tag...';
      addInput.maxLength = 100;

      const addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.className = 'btn btn-secondary';
      addBtn.textContent = 'Add';

      const commitCustomTags = () => {
        const raw = addInput.value.trim();
        if (!raw) {
          addRow.hidden = true;
          addTagBtn.hidden = false;
          return;
        }

        const parts = raw
          .split(',')
          .map((p) => p.trim())
          .filter(Boolean);

        for (const tag of parts) {
          const existing = Array.from(
            chips.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')
          ).find((cb) => cb.value.toLowerCase() === tag.toLowerCase());

          if (existing) {
            existing.checked = true;
          } else {
            chips.insertBefore(createTagChip(name, tag, true), addTagBtn);
          }
        }

        addInput.value = '';
        addRow.hidden = true;
        addTagBtn.hidden = false;
      };

      addTagBtn.addEventListener('click', () => {
        addTagBtn.hidden = true;
        addRow.hidden = false;
        addInput.focus();
      });

      addBtn.addEventListener('click', commitCustomTags);
      addInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          commitCustomTags();
        } else if (e.key === 'Escape') {
          addInput.value = '';
          addRow.hidden = true;
          addTagBtn.hidden = false;
        }
      });

      chips.append(addTagBtn);
      addRow.append(addInput, addBtn);
      group.append(chips, addRow);
    } else if (extra.type === 'yes/no') {
      const hidden = document.createElement('input');
      hidden.type = 'hidden';
      hidden.name = name;
      hidden.value = val;

      const btnGroup = document.createElement('div');
      btnGroup.className = 'yesno-group';

      const buttons: HTMLButtonElement[] = [];
      for (const choice of ['Yes', 'No'] as const) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'yesno-btn';
        btn.textContent = choice;
        btn.setAttribute('aria-pressed', String(val === choice));

        btn.addEventListener('click', () => {
          const next = hidden.value === choice ? '' : choice;
          hidden.value = next;
          for (const b of buttons) {
            b.setAttribute('aria-pressed', String(b.textContent === next));
          }
        });

        buttons.push(btn);
        btnGroup.append(btn);
      }

      group.append(hidden, btnGroup);
    } else if (extra.type === 'number') {
      const input = document.createElement('input');
      input.type = 'number';
      input.step = 'any';
      input.id = id;
      input.name = name;
      input.value = val;
      group.append(input);
    } else {
      const input = document.createElement('input');
      input.type = 'text';
      input.id = id;
      input.name = name;
      input.value = val;
      input.maxLength = 1000;
      group.append(input);
    }

    container.append(group);
  });
}

export function renderDiaryForm(
  container: HTMLElement,
  config: DiaryConfig,
  draft?: DiaryDraft,
  configSheetUrl?: string,
  onRefreshTypes?: () => void
): void {
  container.replaceChildren();

  const defaultType = getDefaultTypeName(config);
  const { date: initialDate, time: initialTime } = splitTimestamp(draft?.timestamp || localNowInput());
  const hasDraftType =
    draft?.selectedType &&
    (draft.selectedType === TYPE_ADD_NEW ||
      config.types.some((t) => t.name === draft.selectedType));
  const initialType = hasDraftType ? draft!.selectedType : defaultType;

  // 1. Date & Time (separate side-by-side inputs)
  const timeGroup = document.createElement('div');
  timeGroup.className = 'field';
  const timeLabel = document.createElement('label');
  timeLabel.className = 'field-label';
  timeLabel.htmlFor = 'gdiary-date';
  timeLabel.textContent = 'Date';

  const datetimeRow = document.createElement('div');
  datetimeRow.className = 'datetime-row';

  const dateInput = document.createElement('input');
  dateInput.type = 'date';
  dateInput.id = 'gdiary-date';
  dateInput.name = 'entryDate';
  dateInput.value = initialDate;
  dateInput.required = true;
  dateInput.addEventListener('change', () => {
    dateInput.dataset.dirty = '1';
  });

  const timeInput = document.createElement('input');
  timeInput.type = 'time';
  timeInput.id = 'gdiary-time';
  timeInput.name = 'entryTime';
  timeInput.value = initialTime;
  timeInput.required = true;
  timeInput.setAttribute('aria-label', 'Time');
  timeInput.addEventListener('change', () => {
    timeInput.dataset.dirty = '1';
  });

  datetimeRow.append(dateInput, timeInput);
  timeGroup.append(timeLabel, datetimeRow);

  // 2. Type (colored pill chips + "+ New type" dashed pill)
  const typeGroup = document.createElement('div');
  typeGroup.className = 'field';

  const typeHeader = document.createElement('div');
  typeHeader.className = 'field-header';

  const typeLabel = document.createElement('span');
  typeLabel.className = 'field-label';
  typeLabel.textContent = 'Type';

  const typeActions = document.createElement('div');
  typeActions.className = 'field-header-actions';

  const refreshTypesBtn = document.createElement('button');
  refreshTypesBtn.type = 'button';
  refreshTypesBtn.className = 'btn-icon-inline';
  refreshTypesBtn.dataset.refreshTypesBtn = '1';
  refreshTypesBtn.title = 'Refresh types from Google Sheet';
  refreshTypesBtn.setAttribute('aria-label', 'Refresh types from Google Sheet');
  refreshTypesBtn.innerHTML = `
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/>
      <path d="M3 3v5h5"/>
      <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/>
      <path d="M16 16h5v5"/>
    </svg>
  `;
  if (onRefreshTypes) {
    refreshTypesBtn.addEventListener('click', onRefreshTypes);
  } else {
    refreshTypesBtn.hidden = true;
  }

  const editTypesLink = document.createElement('a');
  editTypesLink.className = 'btn-icon-inline';
  editTypesLink.dataset.editTypesLink = '1';
  editTypesLink.target = '_blank';
  editTypesLink.rel = 'noopener noreferrer';
  editTypesLink.title = 'Edit types in Google Sheet (Config tab)';
  editTypesLink.setAttribute('aria-label', 'Edit types in Google Sheet (Config tab)');
  editTypesLink.innerHTML = `
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>
      <path d="m15 5 4 4"/>
    </svg>
  `;
  if (configSheetUrl) {
    editTypesLink.href = configSheetUrl;
  } else {
    editTypesLink.hidden = true;
  }

  typeActions.append(refreshTypesBtn, editTypesLink);
  typeHeader.append(typeLabel, typeActions);

  const selectedTypeInput = document.createElement('input');
  selectedTypeInput.type = 'hidden';
  selectedTypeInput.name = 'typeSelect';
  selectedTypeInput.value = initialType;

  const typeChips = document.createElement('div');
  typeChips.className = 'type-chip-group';
  typeChips.setAttribute('role', 'radiogroup');
  typeChips.setAttribute('aria-label', 'Type');

  const typeButtons: HTMLButtonElement[] = [];

  config.types.forEach((t, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'type-chip';
    btn.dataset.typeValue = t.name;
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-checked', String(initialType === t.name));

    const dot = document.createElement('span');
    dot.className = 'type-dot';
    dot.style.backgroundColor = resolveTypeDotColor(t, idx);

    const text = document.createElement('span');
    text.textContent = t.name;

    btn.append(dot, text);
    typeButtons.push(btn);
    typeChips.append(btn);
  });

  const newTypeBtn = document.createElement('button');
  newTypeBtn.type = 'button';
  newTypeBtn.className = 'type-chip type-chip-add';
  newTypeBtn.dataset.typeValue = TYPE_ADD_NEW;
  newTypeBtn.setAttribute('role', 'radio');
  newTypeBtn.setAttribute('aria-checked', String(initialType === TYPE_ADD_NEW));
  newTypeBtn.textContent = '+ New type';
  typeButtons.push(newTypeBtn);
  typeChips.append(newTypeBtn);

  typeGroup.append(typeHeader, selectedTypeInput, typeChips);

  // 2b. Custom Type input (shown when "+ New type" is selected)
  const customTypeGroup = document.createElement('div');
  customTypeGroup.className = 'field';
  const customTypeLabel = document.createElement('label');
  customTypeLabel.className = 'field-label';
  customTypeLabel.htmlFor = 'gdiary-custom-type';
  const customTypeInput = document.createElement('input');
  customTypeInput.type = 'text';
  customTypeInput.id = 'gdiary-custom-type';
  customTypeInput.name = 'customType';
  customTypeInput.value = draft?.customType ?? '';
  customTypeInput.maxLength = 100;
  customTypeGroup.append(customTypeLabel, customTypeInput);

  // 3. Extra container (dynamic per selected Type)
  const extraContainer = document.createElement('div');
  extraContainer.className = 'fields extra-fields';

  const updateTypeDependents = (preserveExtras?: Record<string, string>) => {
    const sel = selectedTypeInput.value;
    const isNewType = sel === TYPE_ADD_NEW;

    for (const btn of typeButtons) {
      btn.setAttribute('aria-checked', String(btn.dataset.typeValue === sel));
    }

    customTypeGroup.hidden = !isNewType;
    customTypeInput.required = isNewType;

    if (isNewType) {
      customTypeLabel.textContent = 'New type name ';
      const star = document.createElement('span');
      star.className = 'req';
      star.textContent = '*';
      customTypeLabel.append(star);
      customTypeInput.placeholder = 'Saved to Config tab for future entries';
    } else {
      customTypeInput.value = '';
    }

    const typeCfg = findTypeConfig(config, sel);
    renderExtras(extraContainer, typeCfg?.extras ?? [], preserveExtras);
  };

  for (const btn of typeButtons) {
    btn.addEventListener('click', () => {
      const next = btn.dataset.typeValue ?? defaultType;
      if (selectedTypeInput.value === next) return;
      selectedTypeInput.value = next;
      updateTypeDependents();
      if (next === TYPE_ADD_NEW) {
        customTypeInput.focus();
      }
    });
  }

  updateTypeDependents(draft?.extraValues);

  // 4. Text (optional)
  const textGroup = document.createElement('div');
  textGroup.className = 'field';
  const textLabel = document.createElement('label');
  textLabel.className = 'field-label';
  textLabel.htmlFor = 'gdiary-text';
  textLabel.textContent = 'Text';
  const textArea = document.createElement('textarea');
  textArea.id = 'gdiary-text';
  textArea.name = 'diaryText';
  textArea.rows = 4;
  textArea.maxLength = 40000;
  textArea.placeholder = 'What happened?';
  textArea.value = draft?.text ?? '';
  textGroup.append(textLabel, textArea);

  container.append(timeGroup, typeGroup, customTypeGroup, extraContainer, textGroup);
}

export interface ReadDiaryResult {
  draft: DiaryDraft;
  resolvedType: string;
  isAddNew: boolean;
  formattedExtra: string;
  error: string | null;
}

export function readDiaryForm(form: HTMLFormElement, config: DiaryConfig): ReadDiaryResult {
  const dateEl = form.querySelector<HTMLInputElement>('[name="entryDate"]');
  const timeEl = form.querySelector<HTMLInputElement>('[name="entryTime"]');
  const typeEl = form.querySelector<HTMLInputElement>('[name="typeSelect"]');
  const customTypeEl = form.querySelector<HTMLInputElement>('[name="customType"]');
  const textEl = form.querySelector<HTMLTextAreaElement>('[name="diaryText"]');

  const fallback = splitTimestamp(localNowInput());
  const dateVal = dateEl?.value.trim() || fallback.date;
  const timeVal = timeEl?.value.trim() || fallback.time;
  const timestamp = `${dateVal}T${timeVal}`;

  const selectedType = typeEl?.value ?? '';
  const customType = customTypeEl?.value.trim() ?? '';
  const text = textEl?.value ?? '';

  const isAddNew = selectedType === TYPE_ADD_NEW;

  let resolvedType = selectedType;
  let error: string | null = null;

  if (!selectedType) {
    error = 'Please select a Type.';
  } else if (isAddNew) {
    resolvedType = customType;
    if (!resolvedType) {
      error = 'Please enter a name for the new Type.';
    }
  }

  const extraValues: Record<string, string> = {};
  const extraParts: string[] = [];

  const typeCfg = findTypeConfig(config, selectedType);
  if (typeCfg) {
    typeCfg.extras.forEach((extra, index) => {
      const name = extraInputName(index);
      let val = '';

      if (extra.type === 'tags') {
        const checked = Array.from(
          form.querySelectorAll<HTMLInputElement>(
            `input[type="checkbox"][name="${CSS.escape(name)}"]:checked`
          )
        ).map((el) => el.value);

        const customInput = form.querySelector<HTMLInputElement>(
          `[name="${CSS.escape(`${name}_custom`)}"]`
        );
        const pendingTags = (customInput?.value ?? '')
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean);

        const combined = [...checked];
        for (const tag of pendingTags) {
          if (!combined.some((t) => t.toLowerCase() === tag.toLowerCase())) {
            combined.push(tag);
          }
        }
        val = combined.join(', ');
      } else {
        const input = form.querySelector<HTMLInputElement>(`[name="${CSS.escape(name)}"]`);
        val = input?.value.trim() ?? '';
      }

      if (val) {
        extraValues[extra.name] = val;
        extraParts.push(`${extra.name}: ${val}`);
      }
    });
  }

  return {
    draft: {
      timestamp,
      selectedType,
      customType,
      text,
      extraValues,
    },
    resolvedType,
    isAddNew,
    formattedExtra: extraParts.join('; '),
    error,
  };
}

export function hasNonDefaultDraft(form: HTMLFormElement, config: DiaryConfig): boolean {
  const { draft } = readDiaryForm(form, config);
  const dateEl = form.querySelector<HTMLInputElement>('[name="entryDate"]');
  const timeEl = form.querySelector<HTMLInputElement>('[name="entryTime"]');
  const defaultType = getDefaultTypeName(config);
  return (
    dateEl?.dataset.dirty === '1' ||
    timeEl?.dataset.dirty === '1' ||
    draft.selectedType !== defaultType ||
    draft.customType.length > 0 ||
    draft.text.trim().length > 0 ||
    Object.keys(draft.extraValues).length > 0
  );
}
