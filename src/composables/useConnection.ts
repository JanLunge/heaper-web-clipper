import { ref, shallowRef } from "vue";
import { ApiError, errorMessage } from "@/api/errors";
import type { ApiInfo, HeaperApi } from "@/api/types";
import type { ConnectionSettings, ExtensionStorage } from "@/browser/storage";

export type ConnectionState = "booting" | "required" | "connecting" | "ready";
export type ClientFactory = (connection: ConnectionSettings) => HeaperApi;

export function useConnection(storage: ExtensionStorage, createClient: ClientFactory) {
  const state = ref<ConnectionState>("booting");
  const client = shallowRef<HeaperApi | null>(null);
  const error = ref("");
  const info = shallowRef<ApiInfo | null>(null);

  async function useConnectionSettings(connection: ConnectionSettings, remember: boolean) {
    state.value = "connecting";
    error.value = "";
    const nextClient = createClient(connection);
    try {
      info.value = await nextClient.connect();
      if (remember) await storage.saveConnection(connection);
      client.value = nextClient;
      state.value = "ready";
      return true;
    } catch (cause) {
      client.value = null;
      state.value = "required";
      error.value = errorMessage(cause);
      if (cause instanceof ApiError && cause.kind === "unauthorized" && !remember) {
        await storage.clearConnection();
      }
      return false;
    }
  }

  async function initialize() {
    const saved = await storage.loadConnection();
    if (!saved) {
      state.value = "required";
      return;
    }
    await useConnectionSettings(saved, false);
  }

  async function connect(connection: ConnectionSettings) {
    return useConnectionSettings(connection, true);
  }

  async function disconnect() {
    await storage.clearConnection();
    client.value = null;
    error.value = "";
    state.value = "required";
  }

  return { state, client, info, error, initialize, connect, disconnect };
}

