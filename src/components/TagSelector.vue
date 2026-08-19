<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import type { BlockSearchResult } from "@/api/types";
import UiIcon from "./UiIcon.vue";

const props = defineProps<{
  results: BlockSearchResult[];
  knownTargets: BlockSearchResult[];
  selectedIds: string[];
  defaultIds: string[];
  loading: boolean;
  error: string;
}>();

const emit = defineEmits<{
  toggle: [tagId: string];
  search: [query: string];
  editDefaults: [];
}>();

const search = ref("");
const defaultsButton = ref<HTMLButtonElement | null>(null);

const selectedTags = computed(() =>
  props.selectedIds
    .map((id) => props.knownTargets.find((target) => target.id === id))
    .filter((target): target is BlockSearchResult => Boolean(target)),
);

let searchTimer: number | undefined;
watch(search, (value) => {
  window.clearTimeout(searchTimer);
  searchTimer = window.setTimeout(() => emit("search", value), 180);
});
onBeforeUnmount(() => window.clearTimeout(searchTimer));

function focusDefaults() {
  defaultsButton.value?.focus();
}

defineExpose({ focusDefaults });
</script>

<template>
  <section class="min-w-0" aria-labelledby="tags-label">
    <div class="mb-1.5 flex items-center justify-between gap-3">
      <label id="tags-label" class="field-label m-0" for="tag-search">Tags</label>
      <button
        ref="defaultsButton"
        class="quiet-button -mr-1"
        type="button"
        @click="emit('editDefaults')"
      >
        <UiIcon name="settings" :size="15" />
        Defaults
      </button>
    </div>

    <TransitionGroup
      v-if="selectedTags.length"
      name="chip"
      tag="div"
      class="mb-2 flex flex-wrap gap-1.5"
      aria-label="Selected tags"
    >
      <span v-for="tag in selectedTags" :key="tag.id" class="tag-chip">
        <span class="tag-chip-label" :title="tag.title">{{ tag.title }}</span>
        <button
          type="button"
          :aria-label="`Remove ${tag.title}`"
          @click="emit('toggle', tag.id)"
        >
          <UiIcon name="x" :size="12" />
        </button>
      </span>
    </TransitionGroup>

    <div class="search-field">
      <UiIcon name="search" :size="16" />
      <input
        id="tag-search"
        v-model="search"
        type="search"
        placeholder="Search blocks"
        autocomplete="off"
      />
    </div>

    <p v-if="loading" class="status-line mt-2" aria-live="polite">
      <span class="spinner spinner-dark"></span>Searching blocks
    </p>
    <p v-else-if="error" class="warning-message mt-2" role="alert">{{ error }}</p>
    <p v-else class="sr-only" aria-live="polite">{{ results.length }} matching blocks</p>

    <fieldset v-if="!error && results.length" class="tag-list">
      <legend class="sr-only">Blocks available as tags</legend>
      <label v-for="tag in results" :key="tag.id" class="tag-option">
        <input
          type="checkbox"
          :checked="selectedIds.includes(tag.id)"
          @change="emit('toggle', tag.id)"
        />
        <span v-if="tag.color" class="tag-dot" :style="{ backgroundColor: tag.color }"></span>
        <span class="min-w-0 flex-1 truncate">{{ tag.title }}</span>
        <span v-if="defaultIds.includes(tag.id)" class="default-label shrink-0">Default</span>
      </label>
    </fieldset>

    <p v-else-if="!loading && !error && !results.length" class="empty-box">
      {{ search.trim() ? "No blocks match this search." : "No blocks are available in this heap." }}
    </p>
  </section>
</template>
