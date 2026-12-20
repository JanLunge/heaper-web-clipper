import { ApiError } from "./errors";
import type { BlockSearchPage, CreateBlockRequest, CreateBlockResponse, HeaperApi, Heap, PageCaptureResult, PageCaptureUpload } from "./types";
import { parseBlockSearchPage, parseCreateBlock, parseHeaps, parseInfo, parseLegacyBlockSearchPage, parsePageCaptureQueued, parseSuccess } from "./validate";

type FetchLike = typeof fetch;
type Parser<T> = (value: unknown) => T | null;

export class HeaperClient implements HeaperApi {
  private readonly baseUrl: string;
  private readonly fetcher: FetchLike;

  constructor(
    port: number,
    private readonly token: string,
    fetcher: FetchLike = globalThis.fetch,
    private readonly timeoutMs = 7000,
  ) {
    this.baseUrl = `http://127.0.0.1:${port}/api`;
    this.fetcher = fetcher.bind(globalThis);
  }

  private async request<T>(
    path: string,
    parser: Parser<T>,
    init: RequestInit = {},
    options: { timeoutMs?: number; conflict?: Parser<T> } = {},
  ): Promise<T> {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), options.timeoutMs ?? this.timeoutMs);
    const method = init.method ?? "GET";
    const mayHaveCompleted = method !== "GET";

    try {
      const response = await this.fetcher(`${this.baseUrl}${path}`, {
        ...init,
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${this.token}`,
          "Content-Type": "application/json",
          ...init.headers,
        },
      });

      if (response.status === 401) throw new ApiError("unauthorized");
      if (response.status === 409 && options.conflict) {
        const answer = options.conflict(await response.json().catch(() => null));
        if (answer !== null) return answer;
      }
      if (!response.ok) throw new ApiError("server");

      let body: unknown;
      try {
        body = await response.json();
      } catch {
        throw new ApiError("invalid-response");
      }
      const parsed = parser(body);
      if (parsed === null) throw new ApiError("invalid-response");
      return parsed;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (error instanceof DOMException && error.name === "AbortError") {
        throw new ApiError("timeout", mayHaveCompleted);
      }
      throw new ApiError("offline", mayHaveCompleted);
    } finally {
      window.clearTimeout(timer);
    }
  }

  async connect() {
    const info = await this.request("/info", parseInfo);
    if (info.apiContractVersion < 2) throw new ApiError("incompatible");
    return info;
  }

  getHeaps(): Promise<Heap[]> {
    return this.request("/heaps", parseHeaps);
  }

  async searchBlocks(heapId: string, query: string): Promise<BlockSearchPage> {
    const params = new URLSearchParams({ heap: heapId, q: query, limit: "50" });

    try {
      return await this.request(`/search?${params.toString()}`, parseBlockSearchPage);
    } catch (error) {
      if (!(error instanceof ApiError) || error.kind !== "server") throw error;

      // Search fallback: older Local API builds expose heap-scoped block search
      // without connection-count ranking. Keep this in searchBlocks so callers
      // can use the ranked endpoint exclusively once the fallback is removed.
      const fallbackParams = new URLSearchParams({ q: query, limit: "50" });
      return this.request(
        `/heaps/${encodeURIComponent(heapId)}/blocks?${fallbackParams.toString()}`,
        parseLegacyBlockSearchPage,
      );
    }
  }

  createBlock(request: CreateBlockRequest): Promise<CreateBlockResponse> {
    return this.request("/blocks", parseCreateBlock, {
      method: "POST",
      body: JSON.stringify(request),
    });
  }

  async appendNote(blockId: string, note: string): Promise<void> {
    await this.request(`/blocks/${encodeURIComponent(blockId)}/document`, parseSuccess, {
      method: "PATCH",
      body: JSON.stringify({ mode: "append", content: note, format: "plain" }),
    });
  }

  /**
   * Hands the browser's own capture to Heaper Desktop, which uploads it to the
   * heap's server as a new capture of the bookmark. The command ID makes a
   * repeated upload of the same capture harmless.
   */
  uploadPageCapture(blockId: string, capture: PageCaptureUpload): Promise<PageCaptureResult> {
    return this.request(
      `/blocks/${encodeURIComponent(blockId)}/browser-captures`,
      parsePageCaptureQueued,
      { method: "POST", body: JSON.stringify(capture) },
      {
        timeoutMs: 60_000,
        conflict: (body) =>
          typeof body === "object" && body !== null && (body as { error?: unknown }).error === "local_heap"
            ? { queued: false, reason: "local-heap" }
            : null,
      },
    );
  }
}
