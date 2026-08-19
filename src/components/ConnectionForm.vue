<script setup lang="ts">
import { ref } from "vue";

defineProps<{ error: string; connecting: boolean }>();

const emit = defineEmits<{
  connect: [connection: { port: number; token: string }];
}>();

const port = ref(19532);
const token = ref("");
const validationError = ref("");

function submit() {
  validationError.value = "";
  if (!Number.isInteger(port.value) || port.value < 1 || port.value > 65535) {
    validationError.value = "Enter a port from 1 to 65535.";
    return;
  }
  if (!token.value.trim()) {
    validationError.value = "Paste the Local API token from Heaper.";
    return;
  }
  emit("connect", { port: port.value, token: token.value });
}
</script>

<template>
  <form class="connection-form flex flex-col" @submit.prevent="submit">
    <main class="px-5 py-5">
      <div class="flex items-center gap-3">
        <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-muted)]">
          <img
            src="/icons/icon-128.png"
            alt=""
            aria-hidden="true"
            class="h-9 w-9 object-contain"
          />
        </div>
        <h1 class="text-lg font-semibold tracking-[-0.02em] text-[var(--text-strong)]">
          Connect to Heaper
        </h1>
      </div>
      <p class="mt-3 text-sm leading-5 text-[var(--text-muted)]">
        Enable the Local API in Heaper Desktop, then paste its token here.
      </p>

      <div class="mt-5 grid min-w-0 grid-cols-[96px_minmax(0,1fr)] gap-3">
        <label class="field-label" for="port">Port</label>
        <label class="field-label" for="token">Local API token</label>
        <input
          id="port"
          v-model.number="port"
          class="field-input"
          type="number"
          min="1"
          max="65535"
          inputmode="numeric"
          autocomplete="off"
        />
        <input
          id="token"
          v-model="token"
          class="field-input"
          type="password"
          autocomplete="off"
          placeholder="Paste token"
        />
      </div>

      <p class="mt-3 text-xs leading-4 text-[var(--text-subtle)]">
        The token stays in this browser's extension storage. The clipper only connects to 127.0.0.1.
      </p>

      <p v-if="validationError || error" class="error-message mt-4" role="alert">
        {{ validationError || error }}
      </p>
    </main>

    <footer class="popup-footer">
      <button class="primary-button w-full" type="submit" :disabled="connecting">
        <span v-if="connecting" class="spinner" aria-hidden="true"></span>
        {{ connecting ? "Connecting" : "Connect" }}
      </button>
    </footer>
  </form>
</template>
