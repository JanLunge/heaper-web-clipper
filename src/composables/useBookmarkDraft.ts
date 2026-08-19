import { computed, onBeforeUnmount, ref, watch } from "vue";
import { ApiError, errorMessage } from "@/api/errors";
import type { BlockSearchResult, HeaperApi, Heap } from "@/api/types";
import type { ActivePage, BrowserPlatform } from "@/browser/platform";
import type { ExtensionStorage, Preferences, StoredTagReference } from "@/browser/storage";
import { buildBookmarkRequest } from "@/domain/bookmark";
import { effectiveTagIds, reconcileTagIds, toggleTag } from "@/domain/tags";

export type SaveState = "editing" | "saving" | "uncertain" | "failed" | "saved";

export function useBookmarkDraft(
  api: HeaperApi,
  platform: BrowserPlatform,
  storage: ExtensionStorage,
) {
  const page = ref<ActivePage | null>(null);
  const pageError = ref("");
  const heaps = ref<Heap[]>([]);
  const heapsLoading = ref(true);
  const heapsError = ref("");
  const selectedHeapId = ref("");
  const tagResults = ref<BlockSearchResult[]>([]);
  const knownTagTargets = ref<BlockSearchResult[]>([]);
  const tagSearchLoading = ref(false);
  const tagSearchError = ref("");
  const note = ref("");
  const adHocTagIds = ref<string[]>([]);
  const excludedDefaultTagIds = ref<string[]>([]);
  const preferences = ref<Preferences>({ lastHeapId: null, defaultTagsByHeap: {} });
  const saveState = ref<SaveState>("editing");
  const saveError = ref("");
  const savedTitle = ref("");
  const ready = ref(false);

  let tagRequest = 0;
  let draftTimer: number | undefined;

  const defaultTags = computed(
    () => preferences.value.defaultTagsByHeap[selectedHeapId.value] ?? [],
  );
  const defaultTagIds = computed(() => defaultTags.value.map((tag) => tag.id));
  const selectedTagIds = computed(() =>
    effectiveTagIds(defaultTagIds.value, {
      adHocTagIds: adHocTagIds.value,
      excludedDefaultTagIds: excludedDefaultTagIds.value,
    }),
  );
  const canSave = computed(
    () => Boolean(page.value && selectedHeapId.value && !pageError.value && saveState.value !== "saving"),
  );

  function validatePage(activePage: ActivePage): string {
    try {
      const parsed = new URL(activePage.url);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return "Only regular web pages can be saved.";
      }
      return "";
    } catch {
      return "This page does not have a valid web address.";
    }
  }

  async function persistPreferences() {
    await storage.savePreferences(preferences.value);
  }

  function asSearchResult(reference: StoredTagReference): BlockSearchResult {
    return { ...reference, tagConnectionCount: 0 };
  }

  function mergeKnownTargets(targets: BlockSearchResult[]) {
    const merged = new Map(knownTagTargets.value.map((target) => [target.id, target]));
    for (const target of targets) merged.set(target.id, target);
    knownTagTargets.value = [...merged.values()];
  }

  function storedReference(target: BlockSearchResult): StoredTagReference {
    return { id: target.id, title: target.title, icon: target.icon, color: target.color };
  }

  async function searchTagTargets(query: string) {
    const heapId = selectedHeapId.value;
    if (!heapId) return;
    const request = ++tagRequest;
    tagSearchLoading.value = true;
    tagSearchError.value = "";

    try {
      const page = await api.searchBlocks(heapId, query.trim());
      if (request !== tagRequest || heapId !== selectedHeapId.value) return;
      tagResults.value = page.results;
      mergeKnownTargets(page.results);
    } catch (cause) {
      if (request !== tagRequest) return;
      tagSearchError.value = "Blocks could not be searched. You can still save without tags.";
      if (cause instanceof ApiError && cause.kind === "unauthorized") throw cause;
    } finally {
      if (request === tagRequest) tagSearchLoading.value = false;
    }
  }

  async function setHeap(heapId: string, resetSelection = true) {
    if (!heapId || heapId === selectedHeapId.value && ready.value) return;
    selectedHeapId.value = heapId;
    preferences.value = { ...preferences.value, lastHeapId: heapId };
    if (resetSelection) {
      adHocTagIds.value = [];
      excludedDefaultTagIds.value = [];
    }
    tagResults.value = [];
    knownTagTargets.value = (preferences.value.defaultTagsByHeap[heapId] ?? []).map(asSearchResult);
    await persistPreferences();
    await searchTagTargets("");
  }

  async function initialize() {
    heapsLoading.value = true;
    heapsError.value = "";
    try {
      const [activePage, nextHeaps, nextPreferences] = await Promise.all([
        platform.getActivePage(),
        api.getHeaps(),
        storage.loadPreferences(),
      ]);
      page.value = activePage;
      pageError.value = validatePage(activePage);
      heaps.value = nextHeaps;
      preferences.value = nextPreferences;
      const draft = await storage.loadDraft(activePage);

      const candidateHeapId = draft?.selectedHeapId || nextPreferences.lastHeapId || nextHeaps[0]?.id || "";
      const validHeapId = nextHeaps.some((heap) => heap.id === candidateHeapId)
        ? candidateHeapId
        : nextHeaps[0]?.id ?? "";
      const draftMatchesHeap = draft?.selectedHeapId === validHeapId;

      note.value = draft?.note ?? "";
      adHocTagIds.value = draftMatchesHeap ? draft.adHocTags.map((tag) => tag.id) : [];
      excludedDefaultTagIds.value = draftMatchesHeap ? draft.excludedDefaultTagIds : [];
      selectedHeapId.value = validHeapId;
      knownTagTargets.value = [
        ...(nextPreferences.defaultTagsByHeap[validHeapId] ?? []).map(asSearchResult),
        ...(draftMatchesHeap ? draft.adHocTags : []).map(asSearchResult),
      ];

      if (!nextHeaps.length) {
        heapsError.value = "No heaps are available in Heaper.";
      } else {
        preferences.value = { ...preferences.value, lastHeapId: validHeapId };
        await persistPreferences();
        await searchTagTargets("");
      }
    } catch (cause) {
      heapsError.value = errorMessage(cause);
    } finally {
      heapsLoading.value = false;
      ready.value = true;
    }
  }

  function toggleSelectedTag(tagId: string) {
    const next = toggleTag(tagId, defaultTagIds.value, {
      adHocTagIds: adHocTagIds.value,
      excludedDefaultTagIds: excludedDefaultTagIds.value,
    });
    adHocTagIds.value = next.adHocTagIds;
    excludedDefaultTagIds.value = next.excludedDefaultTagIds;
  }

  async function saveDefaults(ids: string[]) {
    const knownById = new Map(knownTagTargets.value.map((target) => [target.id, target]));
    const nextIds = reconcileTagIds(ids, knownTagTargets.value.map((target) => target.id));
    const nextTags = nextIds.map((id) => knownById.get(id)).filter((tag): tag is BlockSearchResult => Boolean(tag));
    preferences.value = {
      ...preferences.value,
      defaultTagsByHeap: {
        ...preferences.value.defaultTagsByHeap,
        [selectedHeapId.value]: nextTags.map(storedReference),
      },
    };
    excludedDefaultTagIds.value = excludedDefaultTagIds.value.filter((id) => nextIds.includes(id));
    adHocTagIds.value = adHocTagIds.value.filter((id) => !nextIds.includes(id));
    await persistPreferences();
  }

  async function save() {
    if (!page.value || !canSave.value) return;
    saveState.value = "saving";
    saveError.value = "";
    try {
      const request = buildBookmarkRequest({
        title: page.value.title,
        url: page.value.url,
        note: note.value,
        heapId: selectedHeapId.value,
        tagIds: selectedTagIds.value,
      });
      await api.createBlock(request);
      savedTitle.value = request.title;
      saveState.value = "saved";
      await storage.clearDraft(page.value);
    } catch (cause) {
      if (cause instanceof ApiError && cause.mayHaveCompleted) {
        saveState.value = "uncertain";
        saveError.value = "Heaper may have saved this bookmark, but the clipper could not confirm it.";
      } else {
        saveState.value = "failed";
        saveError.value = cause instanceof Error ? cause.message : errorMessage(cause);
      }
    }
  }

  async function clipAnother() {
    note.value = "";
    adHocTagIds.value = [];
    excludedDefaultTagIds.value = [];
    saveError.value = "";
    saveState.value = "editing";
    if (page.value) await storage.clearDraft(page.value);
  }

  async function discardDraft() {
    await clipAnother();
  }

  watch(
    [selectedHeapId, note, adHocTagIds, excludedDefaultTagIds],
    () => {
      if (!ready.value || !page.value || saveState.value === "saved") return;
      window.clearTimeout(draftTimer);
      draftTimer = window.setTimeout(() => {
        if (!page.value) return;
        void storage.saveDraft(page.value, {
          title: page.value.title,
          url: page.value.url,
          selectedHeapId: selectedHeapId.value,
          note: note.value,
          adHocTags: adHocTagIds.value
            .map((id) => knownTagTargets.value.find((target) => target.id === id))
            .filter((target): target is BlockSearchResult => Boolean(target))
            .map(storedReference),
          excludedDefaultTagIds: excludedDefaultTagIds.value,
        });
      }, 250);
    },
    { deep: true },
  );

  onBeforeUnmount(() => window.clearTimeout(draftTimer));

  return {
    page,
    pageError,
    heaps,
    heapsLoading,
    heapsError,
    selectedHeapId,
    tagResults,
    knownTagTargets,
    tagSearchLoading,
    tagSearchError,
    note,
    defaultTagIds,
    selectedTagIds,
    saveState,
    saveError,
    savedTitle,
    canSave,
    initialize,
    setHeap,
    searchTagTargets,
    toggleSelectedTag,
    saveDefaults,
    save,
    clipAnother,
    discardDraft,
  };
}
