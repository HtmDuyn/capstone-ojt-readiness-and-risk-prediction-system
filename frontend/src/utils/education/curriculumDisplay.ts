export const curriculumPrerequisiteText = (value?: string | null) => {
  const text = value?.trim() ?? '';
  return /^(?:none|no|n\s*\/\s*a|na|không(?: có)?|[-–—])?$/iu.test(text) ? '' : text;
};

export const groupCurriculumCombos = <T extends { code: string }>(combos: T[]) => {
  const groups = new Map<string, T[]>();
  for (const combo of combos) {
    const prefix = combo.code.trim().split('_')[0].toUpperCase();
    const items = groups.get(prefix) ?? [];
    items.push(combo);
    groups.set(prefix, items);
  }
  const names: Record<string, string> = {
    PHE: 'Combo thể chất',
    IS: 'Combo chuyên ngành Hệ thống thông tin',
    TMI: 'Combo nhạc cụ truyền thống',
  };
  return [...groups].map(([prefix, items]) => ({
    prefix,
    label: names[prefix] ?? `Combo ${prefix}`,
    items,
  }));
};

export const curriculumEntryKindLabel = (kind: string) =>
  kind === 'COURSE' ? 'Môn học' : kind === 'COMBO_SLOT' ? 'Slot combo' : kind === 'ELECTIVE_SLOT' ? 'Slot tự chọn' : kind;
