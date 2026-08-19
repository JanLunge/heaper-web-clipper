<script setup lang="ts">
import { computed } from "vue";

type IconName = "arrow-left" | "bookmark" | "check" | "logout" | "search" | "settings" | "tag" | "x";

const props = withDefaults(defineProps<{ name: IconName; size?: number }>(), { size: 18 });

const paths: Record<IconName, string> = {
  "arrow-left": "M15 18l-6-6 6-6",
  bookmark: "M7 4h10a1 1 0 011 1v15l-6-4-6 4V5a1 1 0 011-1z",
  check: "M5 12l4 4L19 6",
  logout: "M10 17l5-5-5-5M15 12H3M21 3v18h-6",
  search: "M11 19a8 8 0 100-16 8 8 0 000 16zm6-2 4 4",
  settings: "M12 15.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7zm0-12v2m0 13v2m8.5-8.5h-2m-13 0h-2m14.5-6L16.5 7.5m-9 9L6 18m12 0-1.5-1.5m-9-9L6 6",
  tag: "M20 13l-7 7-9-9V4h7l9 9zM8.5 8.5h.01",
  x: "M6 6l12 12M18 6L6 18",
};

const viewBox = computed(() => "0 0 24 24");
</script>

<template>
  <svg
    :width="size"
    :height="size"
    :viewBox="viewBox"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path :d="paths[name]" />
  </svg>
</template>

