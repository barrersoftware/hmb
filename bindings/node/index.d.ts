export enum HmbTier {
  HOT_WORKING_SET = 0x00,
  DIRTY_HEAP = 0x01,
  ZSWAP_COMPRESSED = 0x02,
  CLEAN_IMMUTABLE = 0x03
}

export class HmbBitmask {
  constructor(totalSlots: number);
  allocateFirstFree(): number | null;
  release(slotIdx: number): void;
  countAllocated(): number;
}

export class HmbMemoryBus {
  readonly totalBytes: number;
  readonly strideBytes: number;
  readonly strideShift: number;
  readonly capacity: number;
  readonly allocatedCount: number;
  readonly freeCount: number;

  constructor(totalBytes: number, strideBytes?: number);
  allocateSlot(tier?: HmbTier): number | null;
  releaseSlot(slotIdx: number): void;
  resolveBuffer(slotIdx: number): Buffer;
  getOffset(slotIdx: number): number;
}

export type HmbCategory = "CORE_IDENTITY" | "EPISODIC" | "SEMANTIC" | "EMOTIONAL" | string;

export interface HmbAnchor {
  id: bigint;
  concept_name: string;
  text_content: string;
  category: HmbCategory;
  weight: number;
  emotional_salience: number;
  timestamp: bigint;
  access_count: bigint;
  embedding: Float32Array;
}

export interface HmbSearchResult {
  anchor: HmbAnchor;
  score: number;
  similarity: number;
  bm25?: number;
}

export interface HmbContextOptions {
  topK?: number;
  minSimilarity?: number;
  maxSnippetChars?: number;
}

export const HMB_MAGIC: "HAVENMEM";
export const HMB_VERSION: number;
export const HEADER_SIZE: number;
export const RECORD_SIZE: number;
export const DEFAULT_EMBEDDING_DIM: number;
export const HMB_CATEGORIES: string[];

export function normalizeHmbCategory(rawCategory?: string): HmbCategory;
export function parseMemoryTag(rawTagBody?: string): { category: HmbCategory; concept: string; content: string };
export function fnv1aHash64(str: string): bigint;
export function cosineSimilarity(a: ArrayLike<number>, b: ArrayLike<number>): number;
export function tokenizeHmbText(text?: string): string[];
export function createSemanticVector(text?: string, dim?: number, idfFn?: ((word: string) => number) | null): Float32Array;

export class HmbMemoryEngine {
  memories: HmbAnchor[];
  embeddingDim: number;
  nextId: bigint;
  vaultPath: string;

  constructor(options?: { embeddingDim?: number; vaultPath?: string });
  addMemory(anchor: Partial<HmbAnchor>): HmbAnchor;
  getAllMemories(): HmbAnchor[];
  getMemoryCount(): number;
  searchTopK(query: string | Float32Array, k?: number, minSimilarity?: number): HmbSearchResult[];
  buildContextInjection(userPrompt: string, optionsOrTopK?: number | HmbContextOptions): string;
  loadFromHmb(filepath: string): boolean;
  saveToHmb(filepath?: string): boolean;
}
