export interface ApiInfo {
  version: string;
  apiContractVersion: number;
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
}
