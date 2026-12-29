# HMB AI Memory Vault — v3 Hybrid Retrieval Specification

**Status:** Production (Node.js / TypeScript SDK in `bindings/node/vault.js`)  
**Binary ABI:** 100% backwards-compatible with `HAVENMEM` v2.0 (`0x00020000`)  
**Author:** Daniel Elliott / Barrer Software

---

## 1. Design Goal

Provide deterministic, single-file, zero-dependency long-term associative memory for AI agents that:
- requires **zero** external vector database, hosted embedding API, or GPU,
- preserves **100%** on-disk binary compatibility with existing `HAVENMEM` v2.0 `.hmb` vaults, and
- achieves competitive retrieval accuracy on peer-reviewed long-horizon chat memory benchmarks (**ICLR 2025 `LongMemEval-S`**) in sub-millisecond query latency.

---

## 2. On-Disk Binary Layout (`HAVENMEM` v2.0 Compatible)

Single contiguous little-endian binary file with zero padding waste:

| Region | Offset | Size | Details |
| :--- | :--- | :--- | :--- |
| **Header** | `0x0000` | `136 B` | Magic `"HAVENMEM"`, `version=0x00020000`, `dim`, `totalCount`, 64-bit table offsets, timestamps |
| **Vector Table** | `vectorTableOffset` | `N × dim × 4 B` | Contiguous `Float32[N × dim]` rows for cache-line sequential scan |
| **Record Table** | `recordTableOffset` | `N × 84 B` | Fixed-stride records: `id`, `domainHash64`, `weight`, `emotionalSalience`, `timestamp`, `accessCount`, string offsets/lengths, `vectorIdx` |
| **String Blob** | `stringTableOffset` | `stringTableSize` | Packed UTF-8 `concept_name`, `text_content`, and `category` slices |

### Cognitive Partitions & Default Priors

| Partition | Default `weight` | Default `emotional_salience` | Role |
| :--- | ---: | ---: | :--- |
| `CORE_IDENTITY` | `1.00` | `1.00` | Durable identity, axioms, user rules |
| `SEMANTIC` | `0.95` | `0.85` | Technical specs, facts, architecture |
| `EPISODIC` | `0.85` | `0.90` | Events, conversations, milestones |
| `EMOTIONAL` | `0.90` | `0.98` | Preferences, bonds, sentiment |

---

## 3. What Changed in v3 Hybrid Retrieval

Running the unmodified v2.0 hash vectorizer against the official **ICLR 2025 `LongMemEval-S` (cleaned)** benchmark revealed three exact root causes behind its `63.0%` Any@5 score (vs. `95.8%` for classical BM25):

1. **Stopword dilution & zero IDF:** Function words (`the`, `what`, `did`, `that`) carried identical hash weight to rare discriminative nouns.
2. **Positive-only trigram bias:** Character 3-grams always added `+0.8` unsigned (plus a sinusoid phase offset), pushing long documents into a shared positive cone.
3. **No sparse lexical fusion:** Fixed-width `128-dim` hash projections collide on rare exact identifiers/names without an inverted postings check.

### v3 Hybrid Pipeline (Built Lazily in RAM, Zero Format Break)
1. **Memoized FNV-1a Tokenizer (`tokenizeHmbText`):** Lowercases, strips common stopwords, and caches 64-bit FNV-1a bucket/sign lookups.
2. **IDF-Weighted Signed Vectorizer:** Sublinear TF `(1 + log(f)) × idf`, signed word hashes (`±1.5`), **signed** 3-char trigrams (`±0.45`), zero sinusoid phase noise, L2 unit normalization.
3. **In-Memory Inverted BM25 Index:** Built lazily on first query (`k1 = 1.5`, `b = 0.75`), invalidated automatically on `addMemory()`.
4. **Reciprocal Rank Fusion (RRF) + Noise Gate:**
   - Candidate filter: `bm25 > 0 || vSim >= 0.48` (eliminates `dim=128` birthday-paradox collisions on unrelated gibberish queries).
   - For lexical hits (`bm25 > 0`):
     `rrfNorm = (0.75 / (60 + bmRank + 1) + 0.25 / (60 + vecRank + 1)) × 61.0`  
     `base = 0.75 × rrfNorm + 0.25 × max(0, vSim)`
   - For vector-only hits (`bm25 == 0`, `vSim >= 0.48`): `base = max(0, vSim) × 0.72`
   - Final calibrated score (`∈ [0, 1]`): `score = base × weight × (0.8 + 0.2 × emotional_salience)`

---

## 4. Verified `LongMemEval-S` Benchmark Results

Dataset: Official `xiaowu0162/longmemeval-cleaned` (`longmemeval_s_cleaned.json`), all `500` questions (~`23,850` sessions, ~`115k` tokens/question), retrieval-only (no LLM reader). Zero tuning on test labels; production `vault.js` (`hmb-core.js`) evaluated directly.

| Engine | Any@1 | Any@3 | Any@5 | Any@10 | All@3 | All@5 | Avg Query |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Recency Window (last K sessions) | `3.8%` | `13.8%` | `25.2%` | `45.0%` | `3.8%` | `6.0%` | `—` |
| HMB-128 v2.0 (session, old) | `29.6%` | `45.6%` | `57.2%` | `70.6%` | `23.6%` | `31.8%` | `0.07 ms` |
| HMB-128 v2.0 (turn-pair, old) | `35.4%` | `53.0%` | `63.0%` | `78.0%` | `26.6%` | `34.8%` | `0.13 ms` |
| HMB-512 v2.0 (turn-pair, old) | `37.4%` | `57.2%` | `66.8%` | `79.6%` | `30.2%` | `38.4%` | `0.28 ms` |
| Classical BM25 (turn-pair)* | `85.6%` | `93.4%` | `95.8%` | `98.6%` | `75.4%` | `80.6%` | `15.36 ms*` |
| **HMB v3 Hybrid (Production)** | **`83.0%`** | **`93.8%`** | **`96.6%`** | **`98.0%`** | **`73.4%`** | **`81.8%`** | **`0.21 ms`** |

*\*BM25 baseline time includes per-query index construction; HMB v3 Hybrid builds its in-memory inverted index once lazily (`57.5 ms` avg for ~280 turn-pairs).*

### Per-Category Production v3 Hybrid (`Any@5`)
- `single-session-assistant` (`n=56`): **`100.0%`** (`Any@1: 96.4%`)
- `knowledge-update` (`n=78`): **`100.0%`** (`All@5: 97.4%`)
- `single-session-user` (`n=70`): **`97.1%`** (`Any@1: 84.3%`)
- `multi-session` (`n=133`): **`97.0%`** (`All@5: 65.4%`)
- `temporal-reasoning` (`n=133`): **`95.5%`** (`All@5: 72.9%`)
- `single-session-preference` (`n=30`): **`83.3%`** (`+6.6 pts` vs BM25, `+56.6 pts` vs v2.0)

Identical recall observed at `minSimilarity=0.0` and `minSimilarity=0.20` (`0 / 500` zero-hit queries). Unrelated gibberish probes (`"zzzzxqjf 9912 blorgwump"`) return `[]`.

---

## 5. Known Tradeoffs & Roadmap
- Hash-based vectors do not encode pure synonym paraphrases (`"car"` vs `"automobile"`). Optional local embedding tiers remain an explicit opt-in layer so default zero-dependency mode stays untouched.
- Timestamp-aware recency tie-breaking for superseded `knowledge-update` anchors is planned next.
- Native C++20/AVX2 port of the v3 Hybrid index is slated for `core/` in a follow-up pass; `bindings/node/vault.js` is the reference implementation today.
