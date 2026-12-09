import {
  TYPE_ADD_NEW,
  TYPE_OTHER,
  type DiaryConfig,
  type DiaryDraft,
  type ExtraConfig,
  type TypeConfig,
} from './types';

export function localNowInput(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

export function getDefaultTypeName(config: DiaryConfig): string {
  const explicit = config.types.find((t) => t.isDefault);
  return explicit?.name ?? config.types[0]?.name ?? TYPE_OTHER;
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

      const addRow = document.createElement('div');
      addRow.className = 'tag-add-row';

      const addInput = document.createElement('input');
      addInput.type = 'text';
      addInput.name = `${name}_custom`;
      addInput.placeholder = 'Add tag...';
      addInput.maxLength = 100;

      const addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.className = 'btn btn-secondary';
      addBtn.textContent = 'Add';

      const commitCustomTags = () => {
        const raw = addInput.value.trim();
        if (!raw) return;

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
            chips.append(createTagChip(name, tag, true));
          }
        }

        addInput.value = '';
        addInput.focus();
      };

      addBtn.addEventListener('click', commitCustomTags);
      addInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          commitCustomTags();
        }
      });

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
  configSheetUrl?: string
): void {
  container.replaceChildren();

  const defaultType = getDefaultTypeName(config);
  const initialTimestamp = draft?.timestamp || localNowInput();
  const hasDraftType =
    draft?.selectedType &&
    (draft.selectedType === TYPE_OTHER ||
      draft.selectedType === TYPE_ADD_NEW ||
      config.types.some((t) => t.name === draft.selectedType));
  const initialType = hasDraftType ? draft!.selectedType : defaultType;

  // 1. Timestamp (editable, defaults to current local date & time)
  const timeGroup = document.createElement('div');
  timeGroup.className = 'field';
  const timeLabel = document.createElement('label');
  timeLabel.className = 'field-label';
  timeLabel.htmlFor = 'gdiary-timestamp';
  timeLabel.textContent = 'Date';
  const timeInput = document.createElement('input');
  timeInput.type = 'datetime-local';
  timeInput.id = 'gdiary-timestamp';
  timeInput.name = 'timestamp';
  timeInput.value = initialTimestamp;
  timeInput.required = true;
  timeInput.addEventListener('change', () => {
    timeInput.dataset.dirty = '1';
  });
  timeGroup.append(timeLabel, timeInput);

  // 2. Type (mandatory)
  const typeGroup = document.createElement('div');
  typeGroup.className = 'field';
  const typeLabel = document.createElement('label');
  typeLabel.className = 'field-label';
  typeLabel.htmlFor = 'gdiary-type';
  typeLabel.textContent = 'Type';

  const typeSelect = document.createElement('select');
  typeSelect.id = 'gdiary-type';
  typeSelect.name = 'typeSelect';
  typeSelect.required = true;

  for (const t of config.types) {
    const opt = document.createElement('option');
    opt.value = t.name;
    opt.textContent = t.name;
    typeSelect.append(opt);
  }

  const otherOpt = document.createElement('option');
  otherOpt.value = TYPE_OTHER;
  otherOpt.textContent = 'Other...';
  typeSelect.append(otherOpt);

  const addNewOpt = document.createElement('option');
  addNewOpt.value = TYPE_ADD_NEW;
  addNewOpt.textContent = 'Add new...';
  typeSelect.append(addNewOpt);

  typeSelect.value = initialType;

  const typeRow = document.createElement('div');
  typeRow.className = 'type-row';

  const editTypesLink = document.createElement('a');
  editTypesLink.className = 'btn-icon';
  editTypesLink.dataset.editTypesLink = '1';
  editTypesLink.target = '_blank';
  editTypesLink.rel = 'noopener noreferrer';
  editTypesLink.title = 'Edit types in Google Sheet (Config tab)';
  editTypesLink.setAttribute('aria-label', 'Edit types in Google Sheet (Config tab)');
  editTypesLink.innerHTML = `
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>
      <path d="m15 5 4 4"/>
    </svg>
  `;
  if (configSheetUrl) {
    editTypesLink.href = configSheetUrl;
  } else {
    editTypesLink.hidden = true;
  }

  typeRow.append(typeSelect, editTypesLink);
  typeGroup.append(typeLabel, typeRow);

  // 2b. Custom Type input (shown for Other / Add new...)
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
    const sel = typeSelect.value;
    const isCustom = sel === TYPE_OTHER || sel === TYPE_ADD_NEW;
    customTypeGroup.hidden = !isCustom;
    customTypeInput.required = isCustom;

    if (sel === TYPE_OTHER) {
      customTypeLabel.textContent = 'Other type (temporary) ';
      const star = document.createElement('span');
      star.className = 'req';
      star.textContent = '*';
      customTypeLabel.append(star);
      customTypeInput.placeholder = 'One-off type (not added to Config)';
    } else if (sel === TYPE_ADD_NEW) {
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

  typeSelect.addEventListener('change', () => {
    updateTypeDependents();
    if (typeSelect.value === TYPE_OTHER || typeSelect.value === TYPE_ADD_NEW) {
      customTypeInput.focus();
    }
  });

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
  const timeEl = form.querySelector<HTMLInputElement>('[name="timestamp"]');
  const typeEl = form.querySelector<HTMLSelectElement>('[name="typeSelect"]');
  const customTypeEl = form.querySelector<HTMLInputElement>('[name="customType"]');
  const textEl = form.querySelector<HTMLTextAreaElement>('[name="diaryText"]');

  const timestamp = timeEl?.value.trim() || localNowInput();
  const selectedType = typeEl?.value ?? '';
  const customType = customTypeEl?.value.trim() ?? '';
  const text = textEl?.value ?? '';

  const isOther = selectedType === TYPE_OTHER;
  const isAddNew = selectedType === TYPE_ADD_NEW;

  let resolvedType = selectedType;
  let error: string | null = null;

  if (!selectedType) {
    error = 'Please select a Type.';
  } else if (isOther || isAddNew) {
    resolvedType = customType;
    if (!resolvedType) {
      error = isAddNew ? 'Please enter a name for the new Type.' : 'Please enter the Other Type.';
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
  const timeEl = form.querySelector<HTMLInputElement>('[name="timestamp"]');
  const defaultType = getDefaultTypeName(config);
  return (
    timeEl?.dataset.dirty === '1' ||
    draft.selectedType !== defaultType ||
    draft.customType.length > 0 ||
    draft.text.trim().length > 0 ||
    Object.keys(draft.extraValues).length > 0
  );
}
