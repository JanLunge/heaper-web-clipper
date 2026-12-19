<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from "vue";
import type { HeaperApi } from "@/api/types";
import type { BrowserPlatform } from "@/browser/platform";
import type { ExtensionStorage } from "@/browser/storage";
import { useBookmarkDraft } from "@/composables/useBookmarkDraft";
import DefaultTagsView from "./DefaultTagsView.vue";
import TagSelector from "./TagSelector.vue";
import UiIcon from "./UiIcon.vue";

const props = defineProps<{
  api: HeaperApi;
  platform: BrowserPlatform;
  storage: ExtensionStorage;
  browserCaptures?: boolean;
}>();

const emit = defineEmits<{ disconnect: [] }>();

const editor = useBookmarkDraft(props.api, props.platform, props.storage, { browserCaptures: props.browserCaptures ?? false });
const showDefaults = ref(false);
const tagSelector = ref<InstanceType<typeof TagSelector> | null>(null);
const successHeading = ref<HTMLHeadingElement | null>(null);

const selectedHeap = computed(() =>
  editor.heaps.value.find((heap) => heap.id === editor.selectedHeapId.value),
);
const hostname = computed(() => {
  try {
    return editor.page.value ? new URL(editor.page.value.url).hostname : "";
  } catch {
    return "";
  }
});
const hasDraftContent = computed(
  () => Boolean(editor.note.value || editor.selectedTagIds.value.length !== editor.defaultTagIds.value.length),
);

async function closeDefaults() {
  showDefaults.value = false;
  void editor.searchTagTargets("");
  await nextTick();
  tagSelector.value?.focusDefaults();
}

function openDefaults() {
  showDefaults.value = true;
  void editor.searchTagTargets("");
}

async function saveDefaults(ids: string[]) {
  await editor.saveDefaults(ids);
  await closeDefaults();
}

function focusSuccessHeading() {
  if (editor.saveState.value !== "saved") return;
  successHeading.value?.focus();
}

onMounted(editor.initialize);
</script>

<template>
  <div
    class="flex flex-col"
    :class="{ 'min-h-[500px] max-h-[600px]': editor.saveState.value !== 'saved' }"
  >
    <Transition name="view" mode="out-in" @after-enter="focusSuccessHeading">
      <DefaultTagsView
        v-if="showDefaults"
        :heap-title="selectedHeap?.title ?? 'Heap'"
        :results="editor.tagResults.value"
        :known-targets="editor.knownTagTargets.value"
        :loading="editor.tagSearchLoading.value"
        :error="editor.tagSearchError.value"
        :default-ids="editor.defaultTagIds.value"
        @back="closeDefaults"
        @save="saveDefaults"
        @search="editor.searchTagTargets"
      />

      <div
        v-else-if="editor.saveState.value === 'saved'"
        class="saved-confirmation flex flex-col"
        key="saved"
      >
        <main class="flex min-w-0 items-center gap-3 px-4 py-4">
          <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--success-soft)] text-[var(--success)]">
            <UiIcon name="check" :size="18" />
          </div>
          <div class="min-w-0 flex-1">
            <h1 ref="successHeading" tabindex="-1" class="text-sm font-semibold text-[var(--text-strong)]">
              Bookmark saved
            </h1>
            <p
              class="saved-message mt-0.5 truncate text-xs text-[var(--text-muted)]"
              :title="selectedHeap?.title"
            >
              Saved to {{ selectedHeap?.title || "Heaper" }}
            </p>
            <p v-if="editor.captureNotice.value" class="capture-notice mt-1 text-xs text-[var(--text-muted)]">
              {{ editor.captureNotice.value }}
            </p>
          </div>
        </main>
        <footer class="popup-footer grid grid-cols-2 gap-2">
          <button class="secondary-button" type="button" @click="props.platform.closePopup()">Done</button>
          <button class="primary-button" type="button" @click="editor.clipAnother">Clip another</button>
        </footer>
      </div>

      <div v-else class="flex min-h-0 flex-1 flex-col" key="editor">
        <header class="popup-header">
          <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--surface-muted)]">
            <img
              src="/icons/icon-128.png"
              alt=""
              aria-hidden="true"
              class="h-7 w-7 object-contain"
            />
          </div>
          <div class="min-w-0 flex-1">
            <h1 class="header-title">Save bookmark</h1>
            <p class="text-xs text-[var(--text-subtle)]">Heaper Web Clipper</p>
          </div>
          <button class="icon-button" type="button" aria-label="Disconnect from Heaper" @click="emit('disconnect')">
            <UiIcon name="logout" />
          </button>
        </header>

        <main class="min-h-0 flex-1 overflow-y-auto px-4 py-3">
          <div v-if="editor.heapsLoading.value" class="space-y-3" aria-label="Loading bookmark editor">
            <div class="skeleton h-16"></div>
            <div class="skeleton h-10"></div>
            <div class="skeleton h-32"></div>
          </div>

          <div v-else class="space-y-3">
            <section class="page-card">
              <div class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-muted)] text-[var(--text-muted)]">
                <UiIcon name="bookmark" :size="16" />
              </div>
              <div class="min-w-0 flex-1">
                <h2 class="truncate text-sm font-medium text-[var(--text-strong)]" :title="editor.page.value?.title">
                  {{ editor.page.value?.title || "Untitled page" }}
                </h2>
                <p class="mt-0.5 truncate text-xs text-[var(--text-subtle)]" :title="editor.page.value?.url">
                  {{ hostname || editor.page.value?.url }}
                </p>
              </div>
            </section>

            <p v-if="editor.pageError.value" class="error-message" role="alert">
              {{ editor.pageError.value }}
            </p>

            <div>
              <label class="field-label" for="heap">Heap</label>
              <select
                id="heap"
                class="field-input mt-1 w-full"
                :value="editor.selectedHeapId.value"
                :disabled="!editor.heaps.value.length"
                @change="editor.setHeap(($event.target as HTMLSelectElement).value)"
              >
                <option v-for="heap in editor.heaps.value" :key="heap.id" :value="heap.id">
                  {{ heap.title }}
                </option>
              </select>
              <p v-if="editor.heapsError.value" class="error-message mt-2" role="alert">
                {{ editor.heapsError.value }}
              </p>
            </div>

            <div>
              <label class="field-label" for="note">Note</label>
              <textarea
                id="note"
                v-model="editor.note.value"
                class="field-input note-field mt-1 w-full"
                rows="2"
                maxlength="10000"
                placeholder="Add a note before saving"
              ></textarea>
            </div>

            <TagSelector
              ref="tagSelector"
              :results="editor.tagResults.value"
              :known-targets="editor.knownTagTargets.value"
              :selected-ids="editor.selectedTagIds.value"
              :default-ids="editor.defaultTagIds.value"
              :loading="editor.tagSearchLoading.value"
              :error="editor.tagSearchError.value"
              @toggle="editor.toggleSelectedTag"
              @search="editor.searchTagTargets"
              @edit-defaults="openDefaults"
            />
          </div>
        </main>

        <footer class="popup-footer">
          <p
            v-if="editor.saveError.value"
            class="mb-3 text-xs leading-4"
            :class="editor.saveState.value === 'uncertain' ? 'warning-message' : 'error-message'"
            role="alert"
          >
            {{ editor.saveError.value }}
            <span v-if="editor.saveState.value === 'uncertain'">
              Check Heaper before saving again to avoid a duplicate.
            </span>
          </p>
          <div class="flex items-center gap-2">
            <button
              v-if="hasDraftContent"
              class="quiet-button"
              type="button"
              :disabled="editor.saveState.value === 'saving'"
              @click="editor.discardDraft"
            >
              Discard
            </button>
            <button
              class="primary-button flex-1"
              type="button"
              :disabled="!editor.canSave.value"
              @click="editor.save"
            >
              <span v-if="editor.saveState.value === 'saving'" class="spinner" aria-hidden="true"></span>
              {{ editor.saveState.value === "saving" ? (editor.capturing.value ? "Capturing page" : "Saving") : editor.saveState.value === "uncertain" ? "Save again" : "Save bookmark" }}
            </button>
          </div>
        </footer>
      </div>
    </Transition>
  </div>
</template>
