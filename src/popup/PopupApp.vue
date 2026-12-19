<script setup lang="ts">
import { onMounted } from "vue";
import { HeaperClient } from "@/api/client";
import type { BrowserPlatform } from "@/browser/platform";
import { ExtensionStorage, type ConnectionSettings } from "@/browser/storage";
import { useConnection, type ClientFactory } from "@/composables/useConnection";
import BookmarkEditor from "@/components/BookmarkEditor.vue";
import ConnectionForm from "@/components/ConnectionForm.vue";

const props = defineProps<{
  platform: BrowserPlatform;
  clientFactory?: ClientFactory;
}>();

const createClient =
  props.clientFactory ??
  ((connection: ConnectionSettings) => new HeaperClient(connection.port, connection.token));

const storage = new ExtensionStorage(props.platform);
const connection = useConnection(storage, createClient);

onMounted(connection.initialize);
</script>

<template>
  <div class="clipper-shell">
    <Transition name="view" mode="out-in">
      <div
        v-if="connection.state.value === 'booting'"
        class="flex min-h-[240px] items-center justify-center"
        aria-label="Loading Heaper Web Clipper"
      >
        <span class="spinner spinner-dark"></span>
      </div>
      <ConnectionForm
        v-else-if="connection.state.value !== 'ready' || !connection.client.value"
        :error="connection.error.value"
        :connecting="connection.state.value === 'connecting'"
        @connect="connection.connect"
      />
      <BookmarkEditor
        v-else
        :api="connection.client.value"
        :platform="platform"
        :storage="storage"
        :browser-captures="connection.info.value?.browserCaptures ?? false"
        @disconnect="connection.disconnect"
      />
    </Transition>
  </div>
</template>
