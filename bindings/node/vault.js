/**
 * ══════════════════════════════════════════════════════════════════════
 * 🏛️ HAVEN MEMORY BANK (HMB) - 64-BIT AUTONOMIC CORE ENGINE
 * CommonJS Engine for Antigravity Lifecycle Hooks & Tooling
 * ══════════════════════════════════════════════════════════════════════
 * Features:
 *  - 100% Binary compatibility with C++ 64-bit .hmb memory files
 *  - Fast Semantic Cosine Retrieval with Salience & Emotional Weighting
 *  - Zero external dependencies (Pure Node.js Buffer / DataView)
 *  - Categorical Partitions: CORE_IDENTITY, EPISODIC, SEMANTIC, EMOTIONAL
 */

const fs = require('fs');
const path = require('path');

const HMB_MAGIC = "HAVENMEM";
const HMB_VERSION = 0x00020000;
const HEADER_SIZE = 136;
const RECORD_SIZE = 84;
const DEFAULT_EMBEDDING_DIM = 128;

const HMB_CATEGORIES = [
  "CORE_IDENTITY",
  "EPISODIC",
  "SEMANTIC",
  "EMOTIONAL"
];

function normalizeHmbCategory(rawCategory) {
  if (!rawCategory || typeof rawCategory !== "string") return "EPISODIC";
  const upper = rawCategory.trim().toUpperCase().replace(/[-\s]+/g, "_");

  if (upper === "CORE_IDENTITY" || upper === "CORE" || upper === "IDENTITY" || upper === "PERSONA" || upper === "SOVEREIGN") {
    return "CORE_IDENTITY";
  }
  if (
    upper === "SEMANTIC" ||
    upper === "FACT" ||
    upper === "FACTS" ||
    upper === "KNOWLEDGE" ||
    upper === "TECH" ||
    upper === "TECHNICAL" ||
    upper === "LORE" ||
    upper === "SUMMARY" ||
    upper === "ARCH" ||
    upper === "ARCHITECTURE"
  ) {
    return "SEMANTIC";
  }
  if (upper === "EMOTIONAL" || upper === "SENTIMENT" || upper === "FEELING" || upper === "FEELINGS" || upper === "RELATIONSHIP" || upper === "MOOD") {
    return "EMOTIONAL";
  }
  if (upper === "EPISODIC" || upper === "EVENT" || upper === "INTERACTION" || upper === "CHAT" || upper === "MILESTONE") {
    return "EPISODIC";
  }
  return upper;
}

function parseMemoryTag(rawTagBody) {
  if (!rawTagBody || typeof rawTagBody !== "string") {
    return { category: "EPISODIC", concept: "", content: "" };
  }

  const trimmed = rawTagBody.trim();
  const pipeParts = trimmed.split("|").map(p => p.trim());

  let category = "EPISODIC";
  let concept = "";
  let content = "";

  if (pipeParts.length >= 3) {
    category = normalizeHmbCategory(pipeParts[0]);
    concept = pipeParts[1];
    content = pipeParts.slice(2).join(" | ").trim();
  } else if (pipeParts.length === 2) {
    const colonMatch = pipeParts[0].match(/^([A-Za-z_]+)\s*:\s*(.+)$/);
    if (colonMatch) {
      category = normalizeHmbCategory(colonMatch[1]);
      concept = colonMatch[2].trim();
    } else {
      category = "EPISODIC";
      concept = pipeParts[0];
    }
    content = pipeParts[1];
  } else if (pipeParts.length === 1) {
    concept = pipeParts[0];
    content = pipeParts[0];
  }

  return { category, concept, content };
}

// ─── 64-Bit FNV-1a Hash ─────────────────────────────────────────────────────
const FNV_OFFSET_64 = 14695981039346656037n;
const FNV_PRIME_64 = 1099511628211n;
const MASK_64 = 0xffffffffffffffffn;

function fnv1aHash64(str) {
  let hash = FNV_OFFSET_64;
  const buf = Buffer.from(str, "utf-8");
  for (let i = 0; i < buf.length; i++) {
    hash ^= BigInt(buf[i]);
    hash = (hash * FNV_PRIME_64) & MASK_64;
  }
  return hash;
}

// ─── Cosine Similarity & Vector Math ────────────────────────────────────────
function cosineSimilarity(a, b) {
  const dim = Math.min(a.length, b.length);
  if (dim === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < dim; i++) {
    const valA = a[i];
    const valB = b[i];
    dot += valA * valB;
    normA += valA * valA;
    normB += valB * valB;
  }
  if (normA <= 1e-9 || normB <= 1e-9) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

// ─── Stopwords & Memoized Token Hashing (HMB v3 Hybrid) ────────────────────
const HMB_STOPWORDS = new Set([
  "the","a","an","is","are","was","were","be","been","being","have","has","had",
  "do","does","did","will","would","shall","should","may","might","must","can","could",
  "of","to","in","for","on","with","at","by","from","as","into","through","after","over",
  "between","out","against","during","without","before","under","around","among",
  "and","or","but","if","then","else","when","what","which","who","whom","whose","where",
  "why","how","all","any","both","each","few","more","most","other","some","such","no",
  "nor","not","only","own","same","so","than","too","very","just","that","this","these",
  "those","it","its","i","me","my","myself","you","your","we","our","they","them","their",
  "yes","also","really","much","many","about","get","got","make","made","like","know",
  "think","want","need","tell","help","one","two","use","used","using","say","said"
]);

const _wordHashCache = new Map();
function _cachedHashInfo(token, dim) {
  const key = token + "|" + dim;
  let info = _wordHashCache.get(key);
  if (!info) {
    const h = fnv1aHash64(token);
    const s = (fnv1aHash64(token + ":s") & 1n) === 0n ? 1 : -1;
    info = [Number(h % BigInt(dim)), s];
    if (_wordHashCache.size < 250000) _wordHashCache.set(key, info);
  }
  return info;
}

function tokenizeHmbText(text) {
  if (!text) return [];
  return String(text).toLowerCase().split(/\W+/).filter(w => w.length > 1 && !HMB_STOPWORDS.has(w));
}

function _buildTfMap(tokens) {
  const tf = new Map();
  for (let i = 0; i < tokens.length; i++) {
    const w = tokens[i];
    tf.set(w, (tf.get(w) || 0) + 1);
  }
  return tf;
}

function _vectorFromTf(tf, dim, idfFn) {
  const vec = new Float32Array(dim);
  for (const [w, f] of tf.entries()) {
    const idf = idfFn ? idfFn(w) : 1.0;
    const wt = (1 + Math.log(f)) * idf;
    const [b, s] = _cachedHashInfo(w, dim);
    vec[b] += wt * s * 1.5;
    if (w.length >= 4) {
      for (let c = 0; c <= w.length - 3; c++) {
        const [tb, ts] = _cachedHashInfo(w.slice(c, c + 3), dim);
        vec[tb] += wt * ts * 0.45;
      }
    }
  }
  let norm = 0;
  for (let i = 0; i < dim; i++) norm += vec[i] * vec[i];
  norm = Math.sqrt(norm);
  if (norm > 1e-9) {
    const inv = 1 / norm;
    for (let i = 0; i < dim; i++) vec[i] *= inv;
  }
  return vec;
}

// ─── Deterministic Semantic Hash Vectorizer (v3: Stopwords + Signed 3-grams) ─
function createSemanticVector(text, dim = DEFAULT_EMBEDDING_DIM, idfFn = null) {
  if (!text || text.trim().length === 0) return new Float32Array(dim);
  const tokens = tokenizeHmbText(text);
  if (tokens.length === 0) return new Float32Array(dim);
  return _vectorFromTf(_buildTfMap(tokens), dim, idfFn);
}

// ─── ⚡ HIERARCHICAL MEMORY BANK ENGINE ─────────────────────────────────────
class HmbMemoryEngine {
  constructor(options = {}) {
    this.memories = [];
    this.embeddingDim = options.embeddingDim || DEFAULT_EMBEDDING_DIM;
    this.nextId = 1001n;
    this.vaultPath = options.vaultPath || "";
    this._indexDirty = true;
    this._bm25Inv = null;
    this._docLens = null;
    this._avgDocLen = 1;
    this._v3Vecs = null;
    this._df = null;
  }

  _invalidateIndex() {
    this._indexDirty = true;
  }

  _ensureHybridIndex() {
    if (!this._indexDirty && this._bm25Inv && this._v3Vecs) return;
    const N = this.memories.length;
    const inv = new Map();
    const df = new Map();
    const docLens = new Int32Array(N);
    const tfList = new Array(N);
    let sumLen = 0;
    for (let i = 0; i < N; i++) {
      const m = this.memories[i];
      const toks = tokenizeHmbText((m.concept_name || "") + " " + (m.text_content || ""));
      docLens[i] = toks.length;
      sumLen += toks.length;
      const tf = _buildTfMap(toks);
      tfList[i] = tf;
      for (const [w, f] of tf.entries()) {
        df.set(w, (df.get(w) || 0) + 1);
        let postings = inv.get(w);
        if (!postings) { postings = []; inv.set(w, postings); }
        postings.push([i, f]);
      }
    }
    const idfFn = (w) => {
      const n = df.get(w) || 0;
      return Math.log(1 + (N - n + 0.5) / (n + 0.5));
    };
    const v3Vecs = new Array(N);
    for (let i = 0; i < N; i++) v3Vecs[i] = _vectorFromTf(tfList[i], this.embeddingDim, idfFn);
    this._bm25Inv = inv;
    this._df = df;
    this._docLens = docLens;
    this._avgDocLen = Math.max(1, sumLen / Math.max(1, N));
    this._v3Vecs = v3Vecs;
    this._indexDirty = false;
  }

  addMemory(anchor) {
    const id = anchor.id !== undefined ? BigInt(anchor.id) : this.nextId++;
    if (id >= this.nextId) this.nextId = id + 1n;

    const category = normalizeHmbCategory(anchor.category || "EPISODIC");

    let defaultWeight = 0.90;
    let defaultEmotional = 0.90;
    if (category === "CORE_IDENTITY") {
      defaultWeight = 1.0;
      defaultEmotional = 1.0;
    } else if (category === "SEMANTIC") {
      defaultWeight = 0.95;
      defaultEmotional = 0.85;
    } else if (category === "EMOTIONAL") {
      defaultWeight = 0.90;
      defaultEmotional = 0.98;
    } else if (category === "EPISODIC") {
      defaultWeight = 0.85;
      defaultEmotional = 0.90;
    }

    const fullAnchor = {
      id,
      concept_name: anchor.concept_name || "Memory Anchor",
      text_content: anchor.text_content || "",
      category,
      weight: anchor.weight !== undefined ? anchor.weight : defaultWeight,
      emotional_salience: anchor.emotional_salience !== undefined ? anchor.emotional_salience : defaultEmotional,
      timestamp: anchor.timestamp !== undefined ? BigInt(anchor.timestamp) : BigInt(Date.now() * 1000),
      access_count: anchor.access_count !== undefined ? BigInt(anchor.access_count) : 0n,
      embedding: anchor.embedding && anchor.embedding.length === this.embeddingDim
        ? anchor.embedding
        : createSemanticVector((anchor.concept_name || "") + " " + (anchor.text_content || ""), this.embeddingDim)
    };

    this.memories.push(fullAnchor);
    this._invalidateIndex();
    return fullAnchor;
  }

  getAllMemories() {
    return this.memories;
  }

  getMemoryCount() {
    return this.memories.length;
  }

  searchTopK(query, k = 3, minSimilarity = 0.15) {
    const N = this.memories.length;
    if (N === 0) return [];

    // Raw vector fallback if caller passes a precomputed Float32Array directly
    if (typeof query !== "string") {
      const scored = [];
      for (const mem of this.memories) {
        if (!mem.embedding || mem.embedding.length === 0) continue;
        const sim = cosineSimilarity(query, mem.embedding);
        const score = sim * mem.weight * (0.8 + 0.2 * mem.emotional_salience);
        if (score >= minSimilarity) scored.push({ anchor: mem, score, similarity: sim });
      }
      scored.sort((a, b) => b.score - a.score);
      const out = scored.slice(0, k);
      for (const item of out) item.anchor.access_count = BigInt(item.anchor.access_count) + 1n;
      return out;
    }

    // HMB v3 Hybrid: Pre-built inverted BM25 (0.75) + IDF-weighted signed 3-gram vector (0.25) via RRF
    this._ensureHybridIndex();
    const qTokens = tokenizeHmbText(query);
    if (qTokens.length === 0) return [];
    const qTf = _buildTfMap(qTokens);
    const idfFn = (w) => {
      const n = this._df.get(w) || 0;
      return Math.log(1 + (N - n + 0.5) / (n + 0.5));
    };
    const qVec = _vectorFromTf(qTf, this.embeddingDim, idfFn);

    const k1 = 1.5, b = 0.75;
    const bmScores = new Float32Array(N);
    for (const qw of qTf.keys()) {
      const postings = this._bm25Inv.get(qw);
      if (!postings) continue;
      const n = postings.length;
      const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
      for (let j = 0; j < postings.length; j++) {
        const [docIdx, f] = postings[j];
        const dlen = this._docLens[docIdx];
        bmScores[docIdx] += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + b * (dlen / this._avgDocLen))));
      }
    }

    const vecScores = new Float32Array(N);
    const candidates = [];
    for (let i = 0; i < N; i++) {
      const vSim = cosineSimilarity(qVec, this._v3Vecs[i]);
      vecScores[i] = vSim;
      if (bmScores[i] > 0 || vSim >= 0.48) candidates.push(i);
    }
    if (candidates.length === 0) return [];

    const bmRanked = candidates.filter(i => bmScores[i] > 0).sort((a, b) => bmScores[b] - bmScores[a]);
    const vecRanked = candidates.slice().sort((a, b) => vecScores[b] - vecScores[a]);
    const bmRankMap = new Map();
    for (let r = 0; r < bmRanked.length; r++) bmRankMap.set(bmRanked[r], r);
    const vecRankMap = new Map();
    for (let r = 0; r < vecRanked.length; r++) vecRankMap.set(vecRanked[r], r);

    const scored = [];
    for (let c = 0; c < candidates.length; c++) {
      const i = candidates[c];
      const mem = this.memories[i];
      const bmR = bmRankMap.get(i);
      const vR = vecRankMap.get(i);
      const vSim = vecScores[i];
      const base = bmScores[i] > 0
        ? (0.75 * (((bmR !== undefined ? 0.75 / (60 + bmR + 1) : 0) + (vR !== undefined ? 0.25 / (60 + vR + 1) : 0)) * 61.0) + 0.25 * Math.max(0, vSim))
        : Math.max(0, vSim) * 0.72;
      const score = base * mem.weight * (0.8 + 0.2 * mem.emotional_salience);
      if (score >= minSimilarity) {
        scored.push({ anchor: mem, score, similarity: vSim, bm25: bmScores[i] });
      }
    }

    scored.sort((a, b) => b.score - a.score);
    const results = scored.slice(0, k);
    for (const item of results) {
      item.anchor.access_count = BigInt(item.anchor.access_count) + 1n;
    }
    return results;
  }

  buildContextInjection(userPrompt, optionsOrTopK = 3) {
    const opts = typeof optionsOrTopK === "number" ? { topK: optionsOrTopK } : (optionsOrTopK || {});
    const topK = opts.topK || 3;
    const minSim = opts.minSimilarity !== undefined ? opts.minSimilarity : 0.15;
    const maxSnippetChars = opts.maxSnippetChars > 0 ? opts.maxSnippetChars : 0;
    const recalled = this.searchTopK(userPrompt, topK, minSim);
    if (recalled.length === 0) return "";

    let text = "[Hierarchical Memory Buffer (HMB) Recall]:\n";
    for (const item of recalled) {
      const m = item.anchor;
      let content = String(m.text_content || "").replace(/\s+/g, " ").trim();
      if (maxSnippetChars > 0 && content.length > maxSnippetChars) {
        content = content.slice(0, maxSnippetChars - 1).trimEnd() + "…";
      }
      text += `• [${m.category}] ${m.concept_name}: ${content} (Salience: ${m.weight.toFixed(2)}, Match: ${item.score.toFixed(2)})\n`;
    }
    text += "[End Memory Context]\n";
    return text;
  }

  loadFromHmb(filepath) {
    try {
      if (!fs.existsSync(filepath)) return false;

      const fileBuf = fs.readFileSync(filepath);
      if (fileBuf.length < HEADER_SIZE) return false;

      const magic = fileBuf.toString("ascii", 0, 8);
      if (magic !== HMB_MAGIC) {
        return false;
      }

      const version = fileBuf.readUInt32LE(8);
      const dim = fileBuf.readUInt32LE(12);
      const total = Number(fileBuf.readBigUInt64LE(16));
      const vectorTableOffset = Number(fileBuf.readBigUInt64LE(24));
      const recordTableOffset = Number(fileBuf.readBigUInt64LE(32));
      const stringTableOffset = Number(fileBuf.readBigUInt64LE(40));
      const stringTableSize = Number(fileBuf.readBigUInt64LE(48));

      this.embeddingDim = dim;
      const newMemories = [];

      const stringBlob = fileBuf.subarray(
        stringTableOffset,
        stringTableOffset + stringTableSize
      );

      for (let i = 0; i < total; i++) {
        const rOffset = recordTableOffset + i * RECORD_SIZE;
        const id = fileBuf.readBigUInt64LE(rOffset + 0);
        const weight = fileBuf.readFloatLE(rOffset + 16);
        const emotionalSalience = fileBuf.readFloatLE(rOffset + 20);
        const timestamp = fileBuf.readBigInt64LE(rOffset + 24);
        const accessCount = fileBuf.readBigUInt64LE(rOffset + 32);

        const conceptOffset = Number(fileBuf.readBigUInt64LE(rOffset + 40));
        const conceptLen = fileBuf.readUInt32LE(rOffset + 48);
        const contentOffset = Number(fileBuf.readBigUInt64LE(rOffset + 52));
        const contentLen = fileBuf.readUInt32LE(rOffset + 60);
        const categoryOffset = Number(fileBuf.readBigUInt64LE(rOffset + 64));
        const categoryLen = fileBuf.readUInt32LE(rOffset + 72);
        const vectorIdx = Number(fileBuf.readBigUInt64LE(rOffset + 76));

        const conceptName = stringBlob.toString("utf-8", conceptOffset, conceptOffset + conceptLen);
        const textContent = stringBlob.toString("utf-8", contentOffset, contentOffset + contentLen);
        const category = stringBlob.toString("utf-8", categoryOffset, categoryOffset + categoryLen);

        const emb = new Float32Array(dim);
        const vOffset = vectorTableOffset + vectorIdx * dim * 4;
        for (let d = 0; d < dim; d++) {
          emb[d] = fileBuf.readFloatLE(vOffset + d * 4);
        }

        if (id >= this.nextId) this.nextId = id + 1n;

        newMemories.push({
          id,
          concept_name: conceptName,
          text_content: textContent,
          category,
          weight,
          emotional_salience: emotionalSalience,
          timestamp,
          access_count: accessCount,
          embedding: emb
        });
      }

      this.memories = newMemories;
      this._invalidateIndex();
      return true;
    } catch (err) {
      return false;
    }
  }

  saveToHmb(filepath = this.vaultPath) {
    try {
      if (!filepath) return false;
      const dir = path.dirname(filepath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

      const total = this.memories.length;
      const dim = this.embeddingDim;
      const now = BigInt(Date.now() * 1000);

      let stringBlob = Buffer.alloc(0);
      const records = [];

      for (let i = 0; i < total; i++) {
        const m = this.memories[i];
        const conceptBuf = Buffer.from(m.concept_name, "utf-8");
        const contentBuf = Buffer.from(m.text_content, "utf-8");
        const categoryBuf = Buffer.from(m.category, "utf-8");

        const conceptOffset = BigInt(stringBlob.length);
        const conceptLen = conceptBuf.length;
        stringBlob = Buffer.concat([stringBlob, conceptBuf]);

        const contentOffset = BigInt(stringBlob.length);
        const contentLen = contentBuf.length;
        stringBlob = Buffer.concat([stringBlob, contentBuf]);

        const categoryOffset = BigInt(stringBlob.length);
        const categoryLen = categoryBuf.length;
        stringBlob = Buffer.concat([stringBlob, categoryBuf]);

        records.push({
          id: BigInt(m.id),
          domainHash: fnv1aHash64(m.category),
          weight: m.weight,
          emotionalSalience: m.emotional_salience,
          timestamp: BigInt(m.timestamp),
          accessCount: BigInt(m.access_count),
          conceptOffset,
          conceptLen,
          contentOffset,
          contentLen,
          categoryOffset,
          categoryLen,
          vectorIdx: BigInt(i)
        });
      }

      const vectorTableSize = total * dim * 4;
      const recordTableSize = total * RECORD_SIZE;
      const stringTableSize = stringBlob.length;

      const vectorTableOffset = BigInt(HEADER_SIZE);
      const recordTableOffset = vectorTableOffset + BigInt(vectorTableSize);
      const stringTableOffset = recordTableOffset + BigInt(recordTableSize);

      const headerBuf = Buffer.alloc(HEADER_SIZE);
      headerBuf.write(HMB_MAGIC, 0, 8, "ascii");
      headerBuf.writeUInt32LE(HMB_VERSION, 8);
      headerBuf.writeUInt32LE(dim, 12);
      headerBuf.writeBigUInt64LE(BigInt(total), 16);
      headerBuf.writeBigUInt64LE(vectorTableOffset, 24);
      headerBuf.writeBigUInt64LE(recordTableOffset, 32);
      headerBuf.writeBigUInt64LE(stringTableOffset, 40);
      headerBuf.writeBigUInt64LE(BigInt(stringTableSize), 48);
      headerBuf.writeBigUInt64LE(now, 56);
      headerBuf.writeBigUInt64LE(now, 64);

      const vectorBuf = Buffer.alloc(vectorTableSize);
      for (let i = 0; i < total; i++) {
        const emb = this.memories[i].embedding;
        const rowOffset = i * dim * 4;
        for (let d = 0; d < dim; d++) {
          vectorBuf.writeFloatLE(d < emb.length ? emb[d] : 0, rowOffset + d * 4);
        }
      }

      const recordBuf = Buffer.alloc(recordTableSize);
      for (let i = 0; i < total; i++) {
        const r = records[i];
        const offset = i * RECORD_SIZE;
        recordBuf.writeBigUInt64LE(r.id, offset + 0);
        recordBuf.writeBigUInt64LE(r.domainHash, offset + 8);
        recordBuf.writeFloatLE(r.weight, offset + 16);
        recordBuf.writeFloatLE(r.emotionalSalience, offset + 20);
        recordBuf.writeBigInt64LE(r.timestamp, offset + 24);
        recordBuf.writeBigUInt64LE(r.accessCount, offset + 32);
        recordBuf.writeBigUInt64LE(r.conceptOffset, offset + 40);
        recordBuf.writeUInt32LE(r.conceptLen, offset + 48);
        recordBuf.writeBigUInt64LE(r.contentOffset, offset + 52);
        recordBuf.writeUInt32LE(r.contentLen, offset + 60);
        recordBuf.writeBigUInt64LE(r.categoryOffset, offset + 64);
        recordBuf.writeUInt32LE(r.categoryLen, offset + 72);
        recordBuf.writeBigUInt64LE(r.vectorIdx, offset + 76);
      }

      const finalFileBuffer = Buffer.concat([
        headerBuf,
        vectorBuf,
        recordBuf,
        stringBlob
      ]);

      fs.writeFileSync(filepath, finalFileBuffer);
      return true;
    } catch (err) {
      return false;
    }
  }
}

module.exports = {
  HMB_MAGIC,
  HMB_VERSION,
  HEADER_SIZE,
  RECORD_SIZE,
  DEFAULT_EMBEDDING_DIM,
  HMB_CATEGORIES,
  HmbMemoryEngine,
  normalizeHmbCategory,
  parseMemoryTag,
  fnv1aHash64,
  cosineSimilarity,
  createSemanticVector,
  tokenizeHmbText
};
