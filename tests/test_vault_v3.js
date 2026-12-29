const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const {
  HmbMemoryEngine,
  HMB_MAGIC,
  HMB_VERSION,
  HEADER_SIZE,
  RECORD_SIZE,
  HMB_CATEGORIES,
  fnv1aHash64,
  cosineSimilarity,
  tokenizeHmbText,
  createSemanticVector,
  normalizeHmbCategory,
  parseMemoryTag
} = require("../bindings/node/index.js");

console.log("=======================================================");
console.log("  HMB AI Memory Vault v3 Hybrid - Verification Suite");
console.log("=======================================================");

// 1. Constants & hashing
assert.strictEqual(HMB_MAGIC, "HAVENMEM");
assert.strictEqual(HMB_VERSION, 0x00020000);
assert.strictEqual(HEADER_SIZE, 136);
assert.strictEqual(RECORD_SIZE, 84);
assert.deepStrictEqual(HMB_CATEGORIES, ["CORE_IDENTITY", "EPISODIC", "SEMANTIC", "EMOTIONAL"]);
assert.strictEqual(typeof fnv1aHash64("CORE_IDENTITY"), "bigint");

// 2. Stopword stripping & signed vectors
const toks = tokenizeHmbText("The quick brown fox and what did you think about it?");
assert.ok(!toks.includes("the") && !toks.includes("and") && !toks.includes("what"));
assert.ok(toks.includes("quick") && toks.includes("brown") && toks.includes("fox"));

const vA = createSemanticVector("haven memory bus zero copy paging");
const vB = createSemanticVector("zero copy paging on haven memory bus");
const vC = createSemanticVector("banana smoothie strawberry blender recipe");
assert.ok(cosineSimilarity(vA, vB) > cosineSimilarity(vA, vC));

// 3. Category normalization & tag parsing
assert.strictEqual(normalizeHmbCategory("fact"), "SEMANTIC");
assert.strictEqual(normalizeHmbCategory("milestone"), "EPISODIC");
const tag = parseMemoryTag("SEMANTIC | Stride Math | Offset = Base + (Index * Stride)");
assert.strictEqual(tag.category, "SEMANTIC");
assert.strictEqual(tag.concept, "Stride Math");

// 4. Add, hybrid search, noise gate, binary round-trip
const eng = new HmbMemoryEngine({ embeddingDim: 128 });
eng.addMemory({ concept_name: "Linux Swap Module", text_content: "hmb_swap.ko runs O(1) swap at 3.29 us per page on bare-metal Xeon.", category: "SEMANTIC" });
eng.addMemory({ concept_name: "LongMemEval-S Result", text_content: "HMB v3 Hybrid scored 96.6% Any@5 and 81.8% All@5 in 0.21 ms.", category: "EPISODIC" });
eng.addMemory({ concept_name: "Core Design Axiom", text_content: "Zero external database, zero embedding API, single binary .hmb file.", category: "CORE_IDENTITY" });
eng.addMemory({ concept_name: "Accessibility Note", text_content: "Screen reader friendly clean punctuation with zero emoji clusters.", category: "EMOTIONAL" });

const tmpFile = path.join(os.tmpdir(), `hmb_v3_test_${Date.now()}.hmb`);
assert.strictEqual(eng.saveToHmb(tmpFile), true);
const eng2 = new HmbMemoryEngine();
assert.strictEqual(eng2.loadFromHmb(tmpFile), true);
assert.strictEqual(eng2.getMemoryCount(), 4);
fs.unlinkSync(tmpFile);

// Exact hybrid recall hits
const r1 = eng2.searchTopK("What did LongMemEval-S score?", 2, 0.2);
assert.ok(r1.length > 0 && r1[0].anchor.concept_name === "LongMemEval-S Result");
const r2 = eng2.searchTopK("bare metal linux swap latency", 2, 0.2);
assert.ok(r2.length > 0 && r2[0].anchor.concept_name === "Linux Swap Module");

// Noise gate rejects unrelated gibberish
const noise = eng2.searchTopK("zzzzxqjf 9912 blorgwump", 3, 0.2);
assert.strictEqual(noise.length, 0, "Expected zero false positives on gibberish query");

// Context injection formatting
const ctx = eng2.buildContextInjection("LongMemEval-S benchmark", { topK: 2, minSimilarity: 0.2 });
assert.ok(ctx.includes("[Hierarchical Memory Buffer (HMB) Recall]:"));
assert.ok(ctx.includes("LongMemEval-S Result"));

console.log("[vault-v3] PASS: binary compat, stopwords, signed 3-grams, hybrid RRF, noise gate []!");
console.log("=======================================================");
console.log("  ALL HMB VAULT v3 HYBRID VERIFICATIONS PASSED 100%!");
console.log("=======================================================");
