<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import type { BlockSearchResult } from "@/api/types";
import UiIcon from "./UiIcon.vue";

const props = defineProps<{
  heapTitle: string;
  results: BlockSearchResult[];
  knownTargets: BlockSearchResult[];
  loading: boolean;
  error: string;
  defaultIds: string[];
}>();

const emit = defineEmits<{
  back: [];
  save: [ids: string[]];
  search: [query: string];
}>();

const search = ref("");
const selectedIds = ref([...props.defaultIds]);
const selectedTargets = computed(() =>
  selectedIds.value
    .map((id) => props.knownTargets.find((target) => target.id === id))
    .filter((target): target is BlockSearchResult => Boolean(target)),
);

let searchTimer: number | undefined;
watch(search, (value) => {
  window.clearTimeout(searchTimer);
  searchTimer = window.setTimeout(() => emit("search", value), 180);
});
onBeforeUnmount(() => window.clearTimeout(searchTimer));

function toggle(tagId: string) {
  selectedIds.value = selectedIds.value.includes(tagId)
    ? selectedIds.value.filter((id) => id !== tagId)
    : [...selectedIds.value, tagId];
}
</script>

<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <header class="popup-header">
      <button class="icon-button" type="button" aria-label="Back to bookmark" @click="emit('back')">
        <UiIcon name="arrow-left" />
      </button>
      <div class="min-w-0 flex-1">
        <h1 class="header-title">Default tags</h1>
        <p class="truncate text-xs text-[var(--text-subtle)]">{{ heapTitle }}</p>
      </div>
    </header>

    <main class="min-h-0 flex-1 overflow-y-auto px-4 py-4">
      <TransitionGroup
        v-if="selectedTargets.length"
        name="chip"
        tag="div"
        class="mb-3 flex flex-wrap gap-1.5"
        aria-label="Selected default tags"
      >
        <span v-for="target in selectedTargets" :key="target.id" class="tag-chip">
          <span class="tag-chip-label" :title="target.title">{{ target.title }}</span>
          <button type="button" :aria-label="`Remove ${target.title}`" @click="toggle(target.id)">
            <UiIcon name="x" :size="12" />
          </button>
        </span>
      </TransitionGroup>

      <div class="search-field">
        <UiIcon name="search" :size="16" />
        <input v-model="search" type="search" placeholder="Search blocks" autocomplete="off" autofocus />
      </div>

      <p class="my-2 text-xs text-[var(--text-subtle)]" aria-live="polite">
        <span v-if="loading">Searching blocks</span>
        <span v-else-if="error" class="warning-message">{{ error }}</span>
        <span v-else>{{ selectedIds.length }} selected</span>
      </p>

      <fieldset v-if="!error && results.length" class="tag-list max-h-none">
        <legend class="sr-only">Blocks available as default tags</legend>
        <label v-for="tag in results" :key="tag.id" class="tag-option">
          <input type="checkbox" :checked="selectedIds.includes(tag.id)" @change="toggle(tag.id)" />
          <span v-if="tag.color" class="tag-dot" :style="{ backgroundColor: tag.color }"></span>
          <span class="min-w-0 flex-1 truncate">{{ tag.title }}</span>
        </label>
      </fieldset>
      <p v-else-if="!loading && !error" class="empty-box">
        {{ search.trim() ? "No blocks match this search." : "No blocks are available in this heap." }}
      </p>
    </main>

    <footer class="popup-footer grid grid-cols-[auto_1fr] gap-2">
      <button class="secondary-button" type="button" @click="selectedIds = []">Clear</button>
      <button class="primary-button" type="button" @click="emit('save', selectedIds)">
        Save defaults
      </button>
    </footer>
  </div>
</template>
