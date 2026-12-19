export interface ApiInfo {
  version: string;
  apiContractVersion: number;
  /** The desktop app queues the browser's own page capture for upload. */
  browserCaptures: boolean;
}

export interface Heap {
  id: string;
  title: string;
  icon: string | null;
  color: string | null;
}

export interface BlockSearchResult {
  id: string;
  title: string;
  icon: string | null;
  color: string | null;
  tagConnectionCount: number;
}

export interface BlockSearchPage {
  results: BlockSearchResult[];
  total: number;
}

export interface TagRelation {
  to_id: string;
  type: "tag";
}

export interface CreateBlockRequest {
  title: string;
  content: string;
  format: "tiptap-json";
  workspace_id: string;
  relations: TagRelation[];
  /** Binds the page as the bookmark's source. Sent only to apps that capture pages. */
  source_url?: string;
  /** "none" when the clipper supplies the capture itself. */
  capture_preset?: "none";
}

export interface CreateBlockResponse {
  success: true;
  id: string;
}

export interface HeaperApi {
  connect(): Promise<ApiInfo>;
  getHeaps(): Promise<Heap[]>;
  searchBlocks(heapId: string, query: string): Promise<BlockSearchPage>;
  createBlock(request: CreateBlockRequest): Promise<CreateBlockResponse>;
  uploadPageCapture(blockId: string, capture: PageCaptureUpload): Promise<PageCaptureResult>;
}

/** The body of POST /api/blocks/:id/browser-captures. */
export interface PageCaptureUpload {
  command_id: string;
  url: string;
  title: string;
  captured_at: string;
  html: string;
  screenshot: string;
  screenshot_scope: "full_page" | "viewport" | "";
  screenshot_info: {
    width: number;
    height: number;
    scale: number;
    original_width: number;
    original_height: number;
    truncated: boolean;
  } | null;
  favicon: { url: string; data: string } | null;
  client: string;
}

export type PageCaptureResult = { queued: true } | { queued: false; reason: "local-heap" };
