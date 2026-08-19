export interface TagSelectionState {
  adHocTagIds: string[];
  excludedDefaultTagIds: string[];
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

export function effectiveTagIds(
  defaultTagIds: string[],
  state: TagSelectionState,
): string[] {
  const excluded = new Set(state.excludedDefaultTagIds);
  return unique([
    ...defaultTagIds.filter((id) => !excluded.has(id)),
    ...state.adHocTagIds,
  ]);
}

export function toggleTag(
  tagId: string,
  defaultTagIds: string[],
  state: TagSelectionState,
): TagSelectionState {
  const isDefault = defaultTagIds.includes(tagId);
  const selected = effectiveTagIds(defaultTagIds, state).includes(tagId);

  if (isDefault) {
    return {
      adHocTagIds: state.adHocTagIds.filter((id) => id !== tagId),
      excludedDefaultTagIds: selected
        ? unique([...state.excludedDefaultTagIds, tagId])
        : state.excludedDefaultTagIds.filter((id) => id !== tagId),
    };
  }

  return {
    adHocTagIds: selected
      ? state.adHocTagIds.filter((id) => id !== tagId)
      : unique([...state.adHocTagIds, tagId]),
    excludedDefaultTagIds: state.excludedDefaultTagIds,
  };
}

export function reconcileTagIds(ids: string[], availableTagIds: string[]): string[] {
  const available = new Set(availableTagIds);
  return unique(ids).filter((id) => available.has(id));
}

