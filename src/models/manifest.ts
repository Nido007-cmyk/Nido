/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Model + corpus catalog. Every asset the app can use is declared here with
 * an expected sha256 so ModelManager can verify integrity and the total
 * footprint can be audited against the 50GB storage cap.
 *
 * `required: true` entries are the default LLM + embedding model. They are
 * NOT bundled inside the app build (that keeps the installable app small
 * and fast to build/ship — the config plugin that once baked them in,
 * plugins/withBundledModels.js, was retired in 0.1.99 because it copied
 * the weights without verifying them at copy time). Instead, on first launch the app shows a mandatory setup
 * screen (src/ui/ModelSetupScreen.tsx in "required" mode) that downloads
 * them — the ONLY time the app needs network access. Once downloaded, the
 * app works fully offline from then on, matching the bounty's "work
 * completely offline once installed" requirement (installed = app +
 * one-time model setup complete).
 *
 * `required: false` entries are optional extras a user can fetch later from
 * the same Models/Settings screen in its normal (non-blocking) mode — either
 * an alternate LLM, or a corpus pack (see TIERS below).
 */

import type { ModelCapabilities } from "../routing/types";
import { DownloadFailure } from "./downloadErrors";

/**
 * 0.1.125 (etapa 3, dictado): "speech" es el modelo de voz a texto
 * (whisper.cpp, src/voice/whisperDictation.ts). No entra en el chat ni en
 * la búsqueda: solo lo usa el dictado.
 *
 * Voz Kokoro (lectura en voz alta en el teléfono): "tts" es el modelo de
 * texto a voz y "voice" cada voz (una por idioma, id kokoro-voice-<idioma>).
 * Tampoco entran en el chat: solo los usa la lectura (src/voice/kokoro).
 */
/**
 * Mapas sin red: "map" es un pack de mapa (MBTiles con teselas raster de
 * OpenStreetMap, formato "mbtiles-raster", src/maps/). No entra en el chat
 * ni en la búsqueda: solo lo abre la pantalla del mapa.
 */
/**
 * Complementos de la mascota: "mascot" es el paquete de sombreros, cosas para la
 * mano y lugares que no vienen con la app (src/ui/mascot/extras.ts). Solo lo usa
 * el editor de NIDO.
 *
 * Traductor cara a cara: "translator" es un modelo hecho solo para traducir
 * (src/translate/translatorModel.ts). No chatea ni entra en la búsqueda.
 */
export type AssetKind = "llm" | "embedding" | "corpus" | "speech" | "vision" | "projector" | "tts" | "voice" | "map" | "mascot" | "translator";
export type SetupTier = "standard" | "encyclopedia";

/**
 * VEL-5 (0.1.110, acto 3): la cuantización GGUF de una entrada,
 * declarada como DATO del catálogo (no parseada del nombre de
 * fichero en tiempo de ejecución, que es la forma de PocketPal para
 * ficheros ajenos; este catálogo es cerrado y firmado y sabe lo que
 * sirve). La consume la opción de NPU: el HTP de Hexagon solo
 * descarga de verdad los formatos de HTP_ACCELERATED_QUANTS (la
 * lista del upstream que PREP-VELOCIDAD §5 cobró), así que una
 * entrada Q4_K_M no se acelera aunque la opción esté encendida — y
 * la letra de Ajustes lo dice antes, no después. Un test de
 * integridad cruza esta declaración contra el token de cuantización
 * del propio fichero fijado, para que el dato no pueda pudrirse en
 * silencio.
 */
export type ModelQuant = "Q4_K_M" | "Q5_K_M" | "Q4_0" | "Q8_0";

/** Los formatos que el backend Hexagon (HTP) descarga de verdad. */
export const HTP_ACCELERATED_QUANTS: readonly ModelQuant[] = ["Q4_0", "Q8_0"];

/** ¿El HTP acelera de verdad una entrada con esta cuantización? */
export function htpAcceleratesQuant(quant: ModelQuant | undefined): boolean {
  return quant !== undefined && HTP_ACCELERATED_QUANTS.includes(quant);
}

/**
 * 0.1.111 (auditoría de la 0.1.110, §7b.4): la misma condición para
 * la GPU. PocketPal documentó que en OpenCL solo Q4_0 y Q6_K
 * aceleran, y que con otros formatos la ejecución cae a CPU EN
 * SILENCIO: la carga diría «GPU» y correría en CPU. La puerta de
 * GPU de VEL-5 no condicionaba por formato (la del NPU sí, desde el
 * acto 3), así que una entrada Q4_K_M se intentaba en GPU sin
 * saber si el backend la descarga de verdad. Q6_K no es hoy un
 * formato del catálogo (ModelQuant no lo declara): si una entrada
 * Q6_K llega algún día, el tipo y esta lista crecen juntos, y el
 * test de integridad del dato `quant` guarda la declaración.
 */
export const OPENCL_ACCELERATED_QUANTS: readonly ModelQuant[] = ["Q4_0"];

/** ¿El backend OpenCL acelera de verdad una entrada con esta cuantización? */
export function openClAcceleratesQuant(quant: ModelQuant | undefined): boolean {
  return quant !== undefined && OPENCL_ACCELERATED_QUANTS.includes(quant);
}

export interface CatalogModel {
  id: string;
  kind: AssetKind;
  label: string;
  /** Relative path under FileSystem.documentDirectory once installed */
  filename: string;
  sizeBytes: number;
  sha256: string;
  sourceUrl: string;
  /**
   * NIDO: pinned upstream revision (commit hash) for the file behind
   * sourceUrl. Applies ONLY to branch-pointer source contracts — a
   * `/resolve/main/` (Hugging Face) or `/main/` (raw.githubusercontent.com)
   * URL can serve different bytes tomorrow, so when set, ModelManager
   * downloads from `pinnedSourceUrl()` instead. NOT applicable to
   * `github-release-asset` contracts: those are immutable publish artifacts
   * and the field is ignored for them (see SourceContract).
   */
  revision?: string;
  license: string;
  description: string;
  /** Must be downloaded before the app can be used; the default model for its kind. */
  required: boolean;
  /**
   * Ships inside the app build itself. The GGUF path that used this flag
   * (plugins/withBundledModels.js) was retired in 0.1.99; today only the
   * corpus packs ship bundled, via plugins/withBundledPacks.js.
   */
  bundled?: boolean;
  /**
   * Retired from new picks: the entry stays in the catalog (its file,
   * pin and signature are untouched) but the model lists only show it
   * to a phone that already has it downloaded — see isListedModel.
   * The way to deprecate a model without stranding its installs.
   * Nothing `required`, and nothing the setup offers, may be hidden;
   * a guard test pins that.
   */
  hidden?: boolean;
  /**
   * Which adaptive-routing roles this model is hand-curated as suitable
   * for (see src/routing/types.ts's ModelCapabilities doc comment — a
   * maintainer's judgment call based on parameter count/class, not a
   * benchmark result). Absent/undefined for entries added before this field
   * existed — routing resolution must treat "no capabilities" as "not yet
   * assessed", never assume a role.
   */
  capabilities?: ModelCapabilities;
  /**
   * Transformer architecture profile for the RAM pre-flight
   * (src/inference/ramBudget.ts): layer count, GQA KV-head count and head
   * dimension drive the KV-cache term. Verified against the model's
   * config.json. When absent, the pre-flight falls back to the bundled
   * default's profile — fine for the catalog's historical entries, but every
   * model that can become the active default MUST declare it.
   */
  arch?: { nLayer: number; nKvHeads: number; headDim: number };
  /**
   * VEL-5 (0.1.110, acto 3): la cuantización GGUF declarada de la
   * entrada (ver ModelQuant). La declaran las entradas que son un
   * modelo GGUF (llm y embedding); los paquetes de corpus no la
   * llevan. Sin declaración, la opción de NPU no intenta acelerar la
   * entrada: lo no declarado no se promete.
   */
  quant?: ModelQuant;
  /**
   * Recommended llama.cpp context length for this model. The engine uses it
   * when the caller doesn't pass an explicit nCtx (see LlamaEngine.load).
   * Smaller models ship with a smaller default: context is the second
   * biggest RAM term after the weights, and short on-device chat doesn't
   * need 4k.
   */
  defaultNCtx?: number;
  /**
   * For kind "corpus": "json" (default) is a list of documents indexed on the
   * phone after download; "sqlite-pack" is a knowledge pack built on a computer
   * (scripts/build-knowledge-pack.mjs) with its own search index and
   * embeddings, opened directly (src/rag/packs.ts).
   */
  /**
   * 0.1.126 (fotos): solo en las entradas de tipo "projector": el id del
   * modelo al que da vista (su mmproj). Dentro de la firma (SIGNED_FIELDS).
   */
  projectorFor?: string;
  /**
   * Mapas sin red: solo en las entradas de tipo "map", la zona que cubre el
   * pack (oeste, sur, este, norte, en grados) para decir antes de bajarlo si
   * cubre a la persona. Dentro de la firma (SIGNED_FIELDS). La zona que
   * manda al abrirlo es la de los metadatos del propio pack.
   */
  mapBounds?: readonly [number, number, number, number];
  /**
   * Mapas sin red: para kind "map", "mbtiles-raster" es un pack de mapa
   * construido en un ordenador (scripts/build-map-pack.py) y abierto tal cual
   * por src/maps/mbtiles.ts tras comprobar su SHA-256.
   */
  format?: "json" | "sqlite-pack" | "mbtiles-raster";
}

export const STORAGE_BUDGET_BYTES = 50 * 1024 * 1024 * 1024; // 50GB
export const RAM_BUDGET_BYTES = 12 * 1024 * 1024 * 1024; // 12GB

/**
 * NIDO: the URL actually fetched for an asset. If the entry pins a
 * revision, the `/resolve/main/` branch pointer (Hugging Face) or the
 * `/main/` branch pointer (raw.githubusercontent.com) is replaced with the
 * pinned commit so downloads are reproducible and match the sha256.
 */
export function pinnedSourceUrl(asset: CatalogModel): string {
  if (!asset.revision) return asset.sourceUrl;
  return asset.sourceUrl
    .replace("/resolve/main/", `/resolve/${asset.revision}/`)
    .replace(
      /^(https:\/\/raw\.githubusercontent\.com\/[^/]+\/[^/]+\/)main\//,
      `$1${asset.revision}/`
    );
}

/**
 * Source contracts (R1, 2026-09-28). The C/F2 immutable-source guard must
 * not treat every catalog entry identically: a Hugging Face model served
 * through a mutable branch pointer and a GitHub release asset are not the
 * same source contract.
 *
 * - "hf-branch": `huggingface.co/…/resolve/main/…` — a MUTABLE branch
 *   pointer. Immutable only when the catalog entry pins a `revision`
 *   commit; the downloader fetches `/resolve/<revision>/` instead.
 * - "hf-commit": `huggingface.co/…/resolve/<40-hex commit>/…` — already
 *   immutable in the URL itself (auditoría 0.1.146, E-B2: the catalog now
 *   writes its Hugging Face URLs this way). Accepted only when the entry's
 *   signed `revision` is exactly that commit, so the URL and the revision
 *   can never disagree.
 * - "github-raw-branch": `raw.githubusercontent.com/<org>/<repo>/main/…` —
 *   a MUTABLE branch pointer. Same pinning requirement as "hf-branch".
 * - "github-release-asset":
 *   `github.com/<org>/<repo>/releases/download/<tag>/<file>` — a PUBLISHED
 *   artifact. A release asset is NOT immutable the way a commit-pinned
 *   URL is: whoever controls the publishing account can replace the file
 *   under the same tag and this URL will serve the new bytes with no
 *   visible change here (audit 2026-11-14, F-09 — an earlier version of
 *   this comment claimed otherwise). What actually protects this
 *   contract is not the host: it is the catalog's signed sha256,
 *   verified post-download by ModelManager for EVERY asset — replaced
 *   bytes fail verification and are never installed. `revision` is not
 *   applicable here; the hash pin is the control.
 * - "unknown": anything else — fail closed, never downloaded.
 */
export type SourceContract =
  | "hf-branch"
  | "hf-commit"
  | "github-raw-branch"
  | "github-release-asset"
  | "unknown";

const HF_RESOLVE_MAIN_RE = /\/resolve\/main\//;
const HF_RESOLVE_COMMIT_RE = /\/resolve\/([0-9a-f]{40})\//;
const RAW_GITHUB_MAIN_RE = /^\/[^/]+\/[^/]+\/main\//;
const GITHUB_RELEASE_ASSET_RE = /^\/[^/]+\/[^/]+\/releases\/download\/[^/]+\/[^/]+$/;

/**
 * Classifies a source URL into its immutability contract. Pure function —
 * the URL is the ground truth (no separate field to drift out of sync).
 * Anything unrecognized is "unknown" (fail closed).
 */
export function sourceContractOf(sourceUrl: string): SourceContract {
  let url: URL;
  try {
    url = new URL(sourceUrl);
  } catch {
    return "unknown";
  }
  if (url.protocol !== "https:") return "unknown";
  const host = url.hostname.toLowerCase();
  const path = url.pathname;
  if (
    (host === "huggingface.co" || host.endsWith(".huggingface.co")) &&
    HF_RESOLVE_MAIN_RE.test(path)
  ) {
    return "hf-branch";
  }
  if ((host === "huggingface.co" || host.endsWith(".huggingface.co")) && HF_RESOLVE_COMMIT_RE.test(path)) {
    return "hf-commit";
  }
  if (host === "raw.githubusercontent.com" && RAW_GITHUB_MAIN_RE.test(path)) {
    return "github-raw-branch";
  }
  if (host === "github.com" && GITHUB_RELEASE_ASSET_RE.test(path)) {
    return "github-release-asset";
  }
  return "unknown";
}

/**
 * Pinned download origins (T-09 / M-34, audit 2026-11-14, F-02).
 *
 * The source contracts above validate the SHAPE of a URL. Shape alone
 * lets any well-formed repo on a known host through — including one
 * NIDO never chose. This list pins the exact origins (host + org/repo)
 * the catalog may download from: the third-party model repos NIDO
 * deliberately ships (bartowski, unsloth, CompendiumLabs, LiquidAI, ggml-org,
 * google) and NIDO's own repo for packs and release assets. The
 * pre-network gate refuses anything else, so a catalog entry that was
 * signed by mistake pointing at a stranger's repo still cannot be
 * fetched. Adding an origin is a deliberate code change here plus the
 * catalog entry; the census test in downloadSourceGate.test.ts proves
 * this list and the real catalog's origins are exactly equal.
 */
export const PINNED_SOURCE_REPOS: Readonly<Record<string, readonly string[]>> = {
  "huggingface.co": [
    "bartowski/Phi-3.5-mini-instruct-GGUF",
    "CompendiumLabs/bge-small-en-v1.5-gguf",
    "bartowski/Qwen2.5-1.5B-Instruct-GGUF",
    "bartowski/Qwen2.5-0.5B-Instruct-GGUF",
    "unsloth/Qwen3-0.6B-GGUF",
    "bartowski/Qwen2.5-7B-Instruct-GGUF",
    "LiquidAI/LFM2.5-8B-A1B-GGUF",
    "google/gemma-4-E4B-it-qat-q4_0-gguf",
    // 2026-12-16: Gemma 4 E2B (GGUF de ggml-org desde el QAT de Google).
    "ggml-org/gemma-4-E2B-it-GGUF",
    // 0.1.125: el modelo de voz a texto del dictado (whisper-base).
    "ggerganov/whisper.cpp",
    // Parakeet v3 para el dictado, convertido por ggml-org.
    "ggml-org/parakeet-GGUF",
    // 0.1.126: el modelo de fotos para aparatos pequeños y su proyector.
    "LiquidAI/LFM2-VL-450M-GGUF",
    // Voz Kokoro: las voces de lectura (una por idioma).
    "onnx-community/Kokoro-82M-v1.0-ONNX",
    // 2026-12-29: el LFM3 1.7B de Liquid AI, de su propio repositorio.
    "LiquidAI/LFM3-1.7B-GGUF",
    // 2026-12-29: el modelo de traducir, del repositorio de Tencent.
    "tencent/Hy-MT3-1.8B-GGUF",
    // 0.1.159: el LFM3 para portugués de Brasil (GGUF de bartowski).
    "bartowski/fabriciocarraro_LFM3-1.7B-BR-GGUF",
  ],
  "raw.githubusercontent.com": ["Nido007-cmyk/Nido"],
  // Voz Kokoro: el modelo de texto a voz (fp16), publicado como fichero
  // de una release de kokoro-onnx; el sha256 y el tamaño lo fijan.
  "github.com": ["Nido007-cmyk/Nido", "thewh1teagle/kokoro-onnx"],
};

/**
 * Whether a source URL's origin (exact host + org/repo, case-insensitive)
 * is one of the pinned download origins. Subdomains of a pinned host are
 * NOT pinned: the host must match exactly.
 */
export function isPinnedSourceOrigin(sourceUrl: string): boolean {
  let url: URL;
  try {
    url = new URL(sourceUrl);
  } catch {
    return false;
  }
  const repos = PINNED_SOURCE_REPOS[url.hostname.toLowerCase()];
  if (!repos) return false;
  const repo = url.pathname.split("/").filter(Boolean).slice(0, 2).join("/").toLowerCase();
  return repos.some((r) => r.toLowerCase() === repo);
}

export interface ImmutableSourceGate {
  /** The recognized source contract — never "unknown" on success. */
  readonly contract: Exclude<SourceContract, "unknown">;
  /**
   * The exact URL the downloader may fetch. For branch-pointer contracts
   * this is the revision-pinned URL (no branch pointer survives); for
   * release assets it is the sourceUrl unchanged.
   */
  readonly fetchUrl: string;
}

/**
 * The single pre-network source gate for catalog downloads (R1, 2026-09-28).
 *
 * ModelManager.downloadCatalogModel() — the path SetupWizard actually uses —
 * calls this FIRST, before any journal record or network I/O.
 *
 * - "hf-branch" / "github-raw-branch": mutable branch pointer; the entry
 *   MUST pin a `revision`, or this throws a permanent
 *   DownloadFailure("unpinnedSource") before anything is written or fetched.
 * - "github-release-asset": published artifact; no revision is
 *   applicable. Its integrity rests on the catalog sha256, verified
 *   post-download by ModelManager like every other asset (see the
 *   SourceContract note: a release asset is replaceable by whoever
 *   controls the account, so the hash pin is the real control).
 * - anything else: throws a permanent
 *   DownloadFailure("unknownSourceContract").
 *
 * T-09 (M-34): on top of the contract shape, the gate requires the
 * origin to be one of PINNED_SOURCE_REPOS — a well-formed URL pointing
 * at a repo NIDO never pinned is refused with the same
 * "unknownSourceContract" code, before any network I/O. This is
 * deliberately stricter than the R1 guard: it can reject a well-formed
 * entry the old guard passed, when that entry's origin was never
 * approved in code.
 */
export function assertImmutableSourcePreDownload(
  asset: CatalogModel
): ImmutableSourceGate {
  // T-09 (M-34): the origin must be pinned in code, not merely
  // well-formed. Checked at each return point below — after the
  // contract and revision checks, so the failure codes for unknown
  // contracts and missing revisions keep their established meaning.
  const assertPinnedOrigin = (): void => {
    if (!isPinnedSourceOrigin(asset.sourceUrl)) {
      throw new DownloadFailure({
        code: "unknownSourceContract",
        kind: "permanent",
        canResume: false, // nothing was written; there is nothing to resume
        assetId: asset.id,
        bytesReceived: 0,
        bytesExpected: asset.sizeBytes,
        detail: `asset ${asset.id} source origin is not a pinned NIDO source (${asset.sourceUrl}) — refusing to download`,
      });
    }
  };
  const contract = sourceContractOf(asset.sourceUrl);
  if (contract === "hf-branch" || contract === "github-raw-branch") {
    if (!asset.revision) {
      throw new DownloadFailure({
        code: "unpinnedSource",
        kind: "permanent",
        canResume: false, // nothing was written; there is nothing to resume
        assetId: asset.id,
        bytesReceived: 0,
        bytesExpected: asset.sizeBytes,
        detail: `asset ${asset.id} points at a mutable branch URL with no pinned revision — refusing to download`,
      });
    }
    const fetchUrl = pinnedSourceUrl(asset);
    // Defense in depth: pinning is pointless if a branch pointer survived
    // in the exact position the revision was supposed to replace.
    if (
      HF_RESOLVE_MAIN_RE.test(fetchUrl) ||
      /^https:\/\/raw\.githubusercontent\.com\/[^/]+\/[^/]+\/main\//.test(fetchUrl)
    ) {
      throw new DownloadFailure({
        code: "unpinnedSource",
        kind: "permanent",
        canResume: false,
        assetId: asset.id,
        bytesReceived: 0,
        bytesExpected: asset.sizeBytes,
        detail: `asset ${asset.id} claims revision ${asset.revision} but a branch pointer survived in the pinned URL — refusing to download`,
      });
    }
    assertPinnedOrigin();
    return { contract, fetchUrl };
  }
  if (contract === "hf-commit") {
    // E-B2: the commit in the URL must be the entry's signed revision.
    const inUrl = HF_RESOLVE_COMMIT_RE.exec(new URL(asset.sourceUrl).pathname)?.[1];
    if (!asset.revision || inUrl !== asset.revision.toLowerCase()) {
      throw new DownloadFailure({
        code: "unpinnedSource",
        kind: "permanent",
        canResume: false, // nothing was written; there is nothing to resume
        assetId: asset.id,
        bytesReceived: 0,
        bytesExpected: asset.sizeBytes,
        detail: `asset ${asset.id} URL commit ${inUrl} does not match its signed revision ${asset.revision ?? "(none)"}: refusing to download`,
      });
    }
    assertPinnedOrigin();
    return { contract, fetchUrl: asset.sourceUrl };
  }
  if (contract === "github-release-asset") {
    assertPinnedOrigin();
    return { contract, fetchUrl: asset.sourceUrl };
  }
  throw new DownloadFailure({
    code: "unknownSourceContract",
    kind: "permanent",
    canResume: false, // nothing was written; there is nothing to resume
    assetId: asset.id,
    bytesReceived: 0,
    bytesExpected: asset.sizeBytes,
    detail: `asset ${asset.id} source URL is not a recognized immutable-source contract (${asset.sourceUrl}) — refusing to download`,
  });
}

/**
 * See docs/MODELS.md for the rationale behind each pick (licensing,
 * size/RAM tradeoffs). Model checksums verified against the files fetched
 * by scripts/setup-models.sh; corpus pack checksums verified against files
 * built by scripts/build-corpus-tier.mjs and committed to this repo (hosted
 * for download via raw.githubusercontent.com — no separate server needed).
 */
export const MODEL_CATALOG: CatalogModel[] = [
  {
    id: "phi-3.5-mini-instruct-q4km",
    kind: "llm",
    label: "Phi-3.5-mini-instruct (Q4_K_M)",
    quant: "Q4_K_M",
    filename: "models/primary-llm.gguf",
    sizeBytes: 2393232672,
    sha256: "e4165e3a71af97f1b4820da61079826d8752a2088e313af0c7d346796c38eff5",
    sourceUrl:
      "https://huggingface.co/bartowski/Phi-3.5-mini-instruct-GGUF/resolve/6d70da17e749a471ccb62ade694486011a75cda3/Phi-3.5-mini-instruct-Q4_K_M.gguf",
    // C/F2 (2026-09-28): pinned to the Hugging Face commit whose file bytes
    // match the sha256/sizeBytes above — LFS oid verified via the HF API at
    // that commit. The downloader fetches /resolve/<revision>/, never the
    // mutable /resolve/main/ branch pointer (since E-B2 the URL above names
    // the commit itself).
    revision: "6d70da17e749a471ccb62ade694486011a75cda3",
    license: "MIT",
    description:
      "Good at hard questions and detailed explanations. It is slower and takes more space, so it suits questions that can wait (~2.4GB).",
    required: false,
    // Retired from new picks (2026-12-09): the heaviest KV cache in the
    // catalog (see the arch note below) and the slowest chat model we
    // list; the Qwen choices replaced it as the recommendation long
    // ago. Hidden, not removed: a phone that already downloaded it
    // keeps seeing and using it (isListedModel).
    hidden: true,
    // RAM pre-flight profile (verified against microsoft/Phi-3.5-mini-
    // instruct config.json): 32 layers, plain multi-head attention —
    // 32 KV heads, NO GQA — head dim 96. Its KV cache is the heaviest
    // per token in the catalog (~1.5 GiB at 4096 in fp16): without this
    // declaration the pre-flight fell back to the light default profile
    // and underestimated it ~13x, admitting loads RAM cannot sustain.
    arch: { nLayer: 32, nKvHeads: 32, headDim: 96 },
    defaultNCtx: 4096,
    // usesChatTemplate: it HAS routing roles, so the adaptive executor
    // must give it its own <|user|>/<|assistant|> template like the
    // direct-chat route already does — not the hand-built plain prompt
    // with foreign stop strings.
    capabilities: { roles: ["general", "reasoning"], usesChatTemplate: true },
  },
  {
    id: "bge-small-en-v1.5-q8",
    kind: "embedding",
    label: "bge-small-en-v1.5 (Q8_0)",
    quant: "Q8_0",
    filename: "models/embedding.gguf",
    sizeBytes: 36806944,
    sha256: "ec38e8da142596baa913124ae50550de284b6916bf59577ef2f0cb9660c2f514",
    sourceUrl:
      "https://huggingface.co/CompendiumLabs/bge-small-en-v1.5-gguf/resolve/d32f8c040ea3b516330eeb75b72bcc2d3a780ab7/bge-small-en-v1.5-q8_0.gguf",
    // C/F2 (2026-09-28): pinned to the Hugging Face commit whose file bytes
    // match the sha256/sizeBytes above (LFS oid verified via the HF API).
    revision: "d32f8c040ea3b516330eeb75b72bcc2d3a780ab7",
    license: "MIT",
    description: "Finds the passages that answer your question, in English. The standard search model.",
    required: true,
    capabilities: { roles: ["embedding"] },
  },
  {
    // Multilingual search (docs/design/BUSQUEDA_MULTILINGUE.md). Optional:
    // Settings → Knowledge base, or the default for new installs in es/pt.
    // Converted by NIDO's CI (.github/workflows/multilingual-e5.yml) from
    // intfloat/multilingual-e5-small @ 614241f622f53c4eeff9890bdc4f31cfecc418b3
    // with the llama.cpp that llama.rn 0.13.0-rc.6 vendors (b11192), checked
    // against the original model (cosine >= 0.999 on every test text).
    id: "multilingual-e5-small-q8",
    kind: "embedding",
    label: "multilingual-e5-small (Q8_0)",
    quant: "Q8_0",
    filename: "models/embedding-multilingual.gguf",
    sizeBytes: 132441664,
    sha256: "802c868f57ccddd2e0c80645c3db1cb96a1aa50986a057cbaee2526f6e474cde",
    sourceUrl:
      "https://github.com/Nido007-cmyk/Nido/releases/download/knowledge-packs-v2/multilingual-e5-small-q8_0.gguf",
    license: "MIT",
    description: "Finds the passages that answer your question, in Spanish, Portuguese and English.",
    required: false,
    capabilities: { roles: ["embedding"] },
  },
  {
    // 0.1.125 (etapa 3, decisión del dueño: «Base» —dicha como «~145 MB»;
    // el fichero real son 147.951.465 bytes, unos 148 MB— y «Whisper
    // primero, Android de respaldo»). Whisper base MULTILINGÜE (no el
    // «.en»): entiende español, inglés y portugués. Lo usa solo el
    // dictado, en el teléfono y sin internet (whisper.rn, MIT). Opcional:
    // sin él, el dictado sigue con el reconocedor de Android en el teléfono.
    // Fijado al commit de Hugging Face cuyos bytes coinciden con el
    // sha256/sizeBytes (oid LFS leído de su API, 2026-11-28).
    id: "whisper-base",
    kind: "speech",
    label: "Whisper base (multilingual)",
    filename: "models/whisper-base.bin",
    sizeBytes: 147951465,
    sha256: "60ed5bc3dd14eea856493d334349b405782ddcaf0028d4b5df4088345fba2efe",
    sourceUrl:
      "https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-base.bin",
    revision: "5359861c739e955e79d9a303bcbc70fb988958b1",
    license: "MIT",
    description: "Turns your voice into text when you dictate, in Spanish, English and Portuguese. Works offline.",
    required: false,
  },
  {
    // Dictado más preciso (opcional; el dueño lo aprobó como opcional el
    // 2026-12-22). Whisper small cuantizado. De cada cien palabras dichas a NIDO
    // escribe mal 12,8 en español, 13,7 en portugués y 2,8 en inglés; «base», 18,8,
    // 26,7 y 3,0 (eval/dictation/results.json, medido fuera de la app). Tarda unas
    // cinco veces más. Mismo commit de Hugging Face; sha256 y tamaño comprobados
    // con el fichero bajado y con el oid LFS de su API.
    id: "whisper-small-q5",
    kind: "speech",
    label: "Whisper small (multilingual, Q5_1)",
    filename: "models/whisper-small-q5_1.bin",
    sizeBytes: 190085487,
    sha256: "ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb",
    sourceUrl:
      "https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-small-q5_1.bin",
    revision: "5359861c739e955e79d9a303bcbc70fb988958b1",
    license: "MIT",
    description: "Optional, for phones with 6 GB of memory or more. Writes down what you dictate with fewer mistakes, but takes about five times longer. If memory is short, NIDO uses the normal one.",
    required: false,
  },
  {
    // Dictado con Parakeet TDT 0.6B v3 (NVIDIA, 25 lenguas de Europa, español,
    // inglés y portugués entre ellas), en el formato que whisper.rn ya lee
    // (ggml-org). Solo trabaja lo que dura la grabación, y Whisper calcula
    // siempre treinta segundos. Medido el 2026-12-29 contra Whisper con las mismas
    // grabaciones (docs/MODELS.md). Tamaño y sha256 del puntero LFS en esa revisión.
    id: "parakeet-tdt-0.6b-v3-q4_k",
    kind: "speech",
    label: "Parakeet v3 (NVIDIA)",
    filename: "models/ggml-parakeet-tdt-0.6b-v3-q4_k.bin",
    sizeBytes: 415611879,
    sha256: "8b205b8b39c6535e153de6fb11c51db46125d45c4f16ba496fe41a0fe71b885e",
    sourceUrl: "https://huggingface.co/ggml-org/parakeet-GGUF/resolve/35156454d1a39de06863303dd209fd2bed6ee079/ggml-parakeet-tdt-0.6b-v3-q4_k.bin",
    revision: "35156454d1a39de06863303dd209fd2bed6ee079",
    license: "CC-BY-4.0 (NVIDIA)",
    description: "Turns your voice into text in Spanish, English and Portuguese. In Spanish and Portuguese it makes fewer mistakes than the other two, and it takes less time. Works offline (~416 MB). By NVIDIA, CC BY 4.0 license.",
    required: false,
  },
  {
    // Voz Kokoro (Kokoro-82M v1.0): lee las respuestas en voz alta con una
    // voz neuronal, en el teléfono y sin internet (src/voice/kokoro, ONNX
    // Runtime en el módulo nativo nido-kokoro). Opcional: sin él, la
    // lectura sigue con la voz del sistema. Es la versión fp16: la int8
    // (92 MB) daba muestras NaN y fuera de rango en un tercio de las
    // frases de prueba, y la fp16 ninguna (docs/KOKORO_DESIGN.md). Pesos
    // Apache-2.0; el fichero es una release de kokoro-onnx (MIT), fijada
    // por sha256 y tamaño.
    id: "kokoro-82m-fp16",
    kind: "tts",
    label: "Kokoro (natural voice)",
    filename: "models/kokoro-v1.0-fp16.onnx",
    sizeBytes: 177464787,
    sha256: "c1610a859f3bdea01107e73e50100685af38fff88f5cd8e5c56df109ec880204",
    sourceUrl: "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.fp16.onnx",
    license: "Apache-2.0",
    description: "Reads answers aloud with a natural voice, in Spanish, English and Portuguese. Works offline. Needs the voice for your language.",
    required: false,
  },
  {
    // Voz Kokoro en español (ef_dora). Del repositorio ONNX de Kokoro en
    // Hugging Face, fijada al commit cuyos bytes coinciden.
    id: "kokoro-voice-es",
    kind: "voice",
    label: "Kokoro voice: Spanish",
    filename: "models/kokoro-voice-ef_dora.bin",
    sizeBytes: 522240,
    sha256: "f66ec66bd295acb18372e37008533a9a3228483ccd294e7538d5d9294ac9a532",
    sourceUrl:
      "https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/1939ad2a8e416c0acfeecc08a694d14ef25f2231/voices/ef_dora.bin",
    revision: "1939ad2a8e416c0acfeecc08a694d14ef25f2231",
    license: "Apache-2.0",
    description: "The Spanish voice for Kokoro.",
    required: false,
  },
  {
    // Voz Kokoro en inglés (af_heart), misma fuente y commit.
    id: "kokoro-voice-en",
    kind: "voice",
    label: "Kokoro voice: English",
    filename: "models/kokoro-voice-af_heart.bin",
    sizeBytes: 522240,
    sha256: "d583ccff3cdca2f7fae535cb998ac07e9fcb90f09737b9a41fa2734ec44a8f0b",
    sourceUrl:
      "https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/1939ad2a8e416c0acfeecc08a694d14ef25f2231/voices/af_heart.bin",
    revision: "1939ad2a8e416c0acfeecc08a694d14ef25f2231",
    license: "Apache-2.0",
    description: "The English voice for Kokoro.",
    required: false,
  },
  {
    // Voz Kokoro en portugués de Brasil (pf_dora), misma fuente y commit.
    id: "kokoro-voice-pt",
    kind: "voice",
    label: "Kokoro voice: Portuguese",
    filename: "models/kokoro-voice-pf_dora.bin",
    sizeBytes: 522240,
    sha256: "3da7b5b2d91847ebf5646f57631af6ececae3c29a89cd300f06edf9aa6cfe9ee",
    sourceUrl:
      "https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/1939ad2a8e416c0acfeecc08a694d14ef25f2231/voices/pf_dora.bin",
    revision: "1939ad2a8e416c0acfeecc08a694d14ef25f2231",
    license: "Apache-2.0",
    description: "The Brazilian Portuguese voice for Kokoro.",
    required: false,
  },
  {
    // 0.1.126 (etapa 3, decisión del dueño: «LFM2-VL-450M»). Modelo SOLO
    // para preguntas sobre fotos en aparatos pequeños (cabe en 4 GB con su
    // proyector). Responde en español e inglés; el portugués no figura en
    // su ficha. No aparece como modelo de chat. Fijado al commit de Hugging
    // Face cuyos bytes coinciden (oid LFS leído de su API, 2026-11-28);
    // arch leída de su cabecera GGUF (16 capas; head_count_kv 8 en las de
    // atención: cota alta, como el LFM2.5).
    id: "lfm2-vl-450m-q4_0",
    kind: "vision",
    label: "LFM2-VL-450M (photos)",
    quant: "Q4_0",
    filename: "models/lfm2-vl-450m-q4_0.gguf",
    sizeBytes: 219307424,
    sha256: "1fbf4797e8669cdeabd97fa1d31ab046907cb1fc78b1c3d4bda1ba879574e5d7",
    sourceUrl: "https://huggingface.co/LiquidAI/LFM2-VL-450M-GGUF/resolve/7cf9679aa137039135e342aa77014f7b5f2bef73/LFM2-VL-450M-Q4_0.gguf",
    revision: "7cf9679aa137039135e342aa77014f7b5f2bef73",
    license: "LFM Open License v1.0",
    description: "Answers questions about a photo on small phones, in Spanish and English.",
    required: false,
    arch: { nLayer: 16, nKvHeads: 8, headDim: 64 },
    defaultNCtx: 2048,
  },
  {
    // 0.1.126: el proyector de visión (mmproj) de LFM2-VL-450M.
    id: "lfm2-vl-450m-mmproj-q8_0",
    kind: "projector",
    projectorFor: "lfm2-vl-450m-q4_0",
    label: "LFM2-VL-450M vision projector",
    filename: "models/lfm2-vl-450m-mmproj-q8_0.gguf",
    sizeBytes: 103890016,
    sha256: "a6a813fae4ba3f90852a990fdd4786a017dba0e80e599a366853ba539ee2b5ef",
    sourceUrl: "https://huggingface.co/LiquidAI/LFM2-VL-450M-GGUF/resolve/7cf9679aa137039135e342aa77014f7b5f2bef73/mmproj-LFM2-VL-450M-Q8_0.gguf",
    revision: "7cf9679aa137039135e342aa77014f7b5f2bef73",
    license: "LFM Open License v1.0",
    description: "The eyes of the small photo model: download it together with that model so it can see your photos.",
    required: false,
  },
  {
    // 0.1.126 (decisión del dueño: «Sí, también»): el proyector de visión
    // del Gemma 4 E4B del catálogo, del mismo repositorio y commit de
    // Google. Con él, Gemma 4 contesta sobre fotos en los tres idiomas en
    // los aparatos donde Gemma 4 ya cabe.
    id: "gemma-4-e4b-it-mmproj",
    kind: "projector",
    projectorFor: "gemma-4-e4b-it-q4_0",
    label: "Gemma 4 E4B vision projector",
    filename: "models/gemma-4-e4b-it-mmproj.gguf",
    sizeBytes: 991552256,
    sha256: "7498a37cb619e55f2fcf87eb931f56e99389ed6d432e4c5c66110694c0d65578",
    sourceUrl: "https://huggingface.co/google/gemma-4-E4B-it-qat-q4_0-gguf/resolve/4b4a2c1d584be7264f87aac328a1bc739ce81b6c/gemma-4-E4B-it-mmproj.gguf",
    revision: "4b4a2c1d584be7264f87aac328a1bc739ce81b6c",
    license: "Apache-2.0",
    description: "Works together with the Gemma model so it can answer questions about photos in Spanish, English and Portuguese.",
    required: false,
  },
  {
    id: "qwen2.5-1.5b-instruct-q4km",
    kind: "llm",
    label: "Qwen2.5-1.5B-Instruct (Q4_K_M)",
    quant: "Q4_K_M",
    filename: "models/qwen2.5-1.5b-instruct-q4km.gguf",
    sizeBytes: 986048768,
    sha256: "1adf0b11065d8ad2e8123ea110d1ec956dab4ab038eab665614adba04b6c3370",
    sourceUrl:
      "https://huggingface.co/bartowski/Qwen2.5-1.5B-Instruct-GGUF/resolve/9eadc66189c7641e1ddd226b8267a9119b2ce2d4/Qwen2.5-1.5B-Instruct-Q4_K_M.gguf",
    // C/F2 (2026-09-28): pinned to the Hugging Face commit whose file bytes
    // match the sha256/sizeBytes above (LFS oid verified via the HF API).
    revision: "9eadc66189c7641e1ddd226b8267a9119b2ce2d4",
    license: "Apache-2.0",
    description:
      "Quick and light, good for everyday questions (~1.0GB).",
    required: true,
    // RAM pre-flight profile (verified against config.json): 28 layers,
    // GQA with 2 KV heads, head dim 128. Declared so estimateContextBytes
    // uses this model's real architecture instead of the fallback.
    arch: { nLayer: 28, nKvHeads: 2, headDim: 128 },
    // Real-device Phase 9 test ("whats up?" -> a long, rambling,
    // free-associated multi-question response) traced to the app's
    // hand-built "Question: ...\n\nAnswer:" prompt shape being outside
    // Qwen2.5-Instruct's own fine-tuned ChatML template — see
    // routing/types.ts's ModelCapabilities.usesChatTemplate doc comment.
    capabilities: { roles: ["fast"], usesChatTemplate: true, sampling: { topP: 0.8, topK: 20 } },
  },
  {
    id: "qwen2.5-0.5b-instruct-q4km",
    kind: "llm",
    label: "Qwen2.5-0.5B-Instruct (Q4_K_M)",
    quant: "Q4_K_M",
    filename: "models/qwen2.5-0.5b-instruct-q4km.gguf",
    sizeBytes: 397808192,
    sha256: "6eb923e7d26e9cea28811e1a8e852009b21242fb157b26149d3b188f3a8c8653",
    sourceUrl:
      "https://huggingface.co/bartowski/Qwen2.5-0.5B-Instruct-GGUF/resolve/41ba88dbac95fed2528c92514c131d73eb5a174b/Qwen2.5-0.5B-Instruct-Q4_K_M.gguf",
    // C/F2 (2026-10-05): pinned to the Hugging Face commit whose file bytes
    // match the sha256/sizeBytes above (LFS oid verified via the HF API at
    // that commit). The downloader fetches /resolve/<revision>/, never the
    // mutable /resolve/main/ branch pointer (since E-B2 the URL above names
    // the commit itself).
    revision: "41ba88dbac95fed2528c92514c131d73eb5a174b",
    license: "Apache-2.0",
    description:
      "The smallest and quickest, for phones with little memory. Good for short everyday questions, weaker with hard ones (~0.4GB).",
    required: false,
    // RAM pre-flight profile (verified against config.json): 24 layers,
    // GQA with 2 KV heads, head dim 64.
    arch: { nLayer: 24, nKvHeads: 2, headDim: 64 },
    // 4096 para el agent-loop: el system prompt con las 24 herramientas ocupa
    // ~2k tokens, y con n_ctx=2048 el prompt desbordaba antes de generar
    // ("Context is full" en dispositivo, T-contexto-2026-10-06). KV cache:
    // 2*24 capas*2 KV heads*64 head dim*2 bytes*4096 ≈ 48 MiB (+128 MiB de
    // cómputo); sigue cabiendo en teléfonos de gama baja con margen.
    // Qwen2.5 soporta nativamente hasta 32K, así que 4096 no es problema
    // para el modelo ni para llama.cpp/llama.rn.
    defaultNCtx: 4096,
    // Same Qwen2.5 family as the 1.5B default: same ChatML template and
    // stop sequences, so the existing prompt engineering applies unchanged.
    capabilities: { roles: ["fast"], usesChatTemplate: true, sampling: { topP: 0.8, topK: 20 } },
  },
  {
    // P2.1 (2026-10-08): Q5_K_M variant of the 0.5B for the Q4-vs-Q5 A/B.
    // A/B CANDIDATE ONLY — not the shipped default. The shipped default stays
    // LIGHT_LLM_ID (Q4_K_M) until device evidence (npm run eval:device) shows
    // a measurable quality gain worth ~22 MB. LFS oid verified via the HF
    // API at the pinned commit below (same commit as the Q4 entry).
    id: "qwen2.5-0.5b-instruct-q5km",
    kind: "llm",
    label: "Qwen2.5-0.5B-Instruct (Q5_K_M) [A/B]",
    quant: "Q5_K_M",
    filename: "models/qwen2.5-0.5b-instruct-q5km.gguf",
    sizeBytes: 420086336,
    sha256: "a0a413dcbb4676f21d4c951b98a393324694edb1a20a4f9547d1de8d2919ff3b",
    sourceUrl:
      "https://huggingface.co/bartowski/Qwen2.5-0.5B-Instruct-GGUF/resolve/41ba88dbac95fed2528c92514c131d73eb5a174b/Qwen2.5-0.5B-Instruct-Q5_K_M.gguf",
    revision: "41ba88dbac95fed2528c92514c131d73eb5a174b",
    license: "Apache-2.0",
    description:
      "A test copy of the smallest model, saved with a bit more detail. Not a standard choice while we check it.",
    required: false,
    // Same arch as the Q4 0.5B (verified against config.json): 24 layers,
    // GQA with 2 KV heads, head dim 64.
    arch: { nLayer: 24, nKvHeads: 2, headDim: 64 },
    // Same n_ctx as the Q4 0.5B so the A/B compares quantization only.
    defaultNCtx: 4096,
    capabilities: { roles: ["fast"], usesChatTemplate: true, sampling: { topP: 0.8, topK: 20 } },
  },
  {
    // 2026-10-12: Qwen3-0.6B, added at the owner's request. The successor
    // generation to the light 0.5B: Apache-2.0 (passes the license audit),
    // official GGUF exists but only at Q8_0 (639 MB — too heavy for the
    // light tier), and bartowski's repo does not answer anonymous HF API
    // calls, so its bytes cannot be verified/pinned the way this catalog
    // requires. unsloth's Q4_K_M is used instead: LFS oid and size
    // verified via the HF API at the pinned commit below.
    // NOT a default and no routing roles yet. Qwen3's chat template
    // thinks by default (<think> blocks): the noThink capability below
    // makes LlamaEngine pass enable_thinking=false on the jinja path
    // (and strip any leaked block from the final text), so it answers
    // directly like the Qwen2.5 models. Remaining caution for the
    // device eval: its KV cache is ~9x heavier per token than
    // Qwen2.5-0.5B's (8 KV heads x 128 head dim vs 2 x 64) — hence
    // defaultNCtx 3072 instead of 4096, and on low-RAM devices the
    // pre-flight will shrink it further. Offered as an optional
    // download ("Select & Use") until the eval proves it earns a
    // default path. Sampling: Qwen's non-thinking recommendation
    // (temp 0.7) matches the existing "chat" preset, so no per-model
    // preset was added.
    id: "qwen3-0.6b-q4km",
    kind: "llm",
    label: "Qwen3-0.6B (Q4_K_M)",
    quant: "Q4_K_M",
    filename: "models/qwen3-0.6b-q4km.gguf",
    sizeBytes: 396705472,
    sha256: "ac2d97712095a558e31573f62f466a3f9d93990898b0ec79d7c974c1780d524a",
    sourceUrl:
      "https://huggingface.co/unsloth/Qwen3-0.6B-GGUF/resolve/50968a4468ef4233ed78cd7c3de230dd1d61a56b/Qwen3-0.6B-Q4_K_M.gguf",
    revision: "50968a4468ef4233ed78cd7c3de230dd1d61a56b",
    license: "Apache-2.0",
    description:
      "The newer small model: it does what you ask better than the smallest one, at about the same size (~0.4GB). Optional while we check it on phones.",
    required: false,
    // RAM pre-flight profile (verified against Qwen/Qwen3-0.6B
    // config.json): 28 layers, GQA with 8 KV heads, head dim 128.
    arch: { nLayer: 28, nKvHeads: 8, headDim: 128 },
    defaultNCtx: 3072,
    capabilities: { roles: [], usesChatTemplate: true, noThink: true, sampling: { topP: 0.8, topK: 20 } },
  },
  {
    id: "qwen2.5-7b-instruct-q4km",
    kind: "llm",
    label: "Qwen2.5-7B-Instruct (Q4_K_M)",
    quant: "Q4_K_M",
    filename: "models/qwen2.5-7b-instruct-q4km.gguf",
    sizeBytes: 4683074240,
    sha256: "65b8fcd92af6b4fefa935c625d1ac27ea29dcb6ee14589c55a8f115ceaaa1423",
    sourceUrl:
      "https://huggingface.co/bartowski/Qwen2.5-7B-Instruct-GGUF/resolve/8911e8a47f92bac19d6f5c64a2e2095bd2f7d031/Qwen2.5-7B-Instruct-Q4_K_M.gguf",
    // C/F2 (2026-09-28): pinned to the Hugging Face commit whose file bytes
    // match the sha256/sizeBytes above (LFS oid verified via the HF API).
    revision: "8911e8a47f92bac19d6f5c64a2e2095bd2f7d031",
    license: "Apache-2.0",
    description:
      "For hard questions that need careful thinking. Needs a powerful phone with plenty of memory and space (~4.7GB).",
    required: false,
    // RAM pre-flight profile (verified against Qwen/Qwen2.5-7B-Instruct
    // config.json): 28 layers, GQA with 4 KV heads, head dim 128. Its
    // KV cache is ~224 MiB at 4096 — without this declaration the
    // pre-flight estimated half of that on the heaviest model we ship.
    arch: { nLayer: 28, nKvHeads: 4, headDim: 128 },
    // Same ChatML family as the 1.5B/0.5B: with routing roles assigned,
    // the adaptive executor must use its real chat template too.
    capabilities: { roles: ["reasoning", "verifier"], usesChatTemplate: true, sampling: { topP: 0.8, topK: 20 } },
  },
  // Tested on a real phone (docs/DEVICE_EVALUATION.md) and offered as suggestions so users
  // don't have to search for them. No routing roles yet: they're used when picked with
  // "Select & Use" (adaptive routing off). Filenames match what the Hugging Face browser
  // saves for the same file, so a copy downloaded through search counts as installed.
  {
    id: "lfm2.5-8b-a1b-q4km",
    kind: "llm",
    label: "LFM2.5-8B-A1B (Q4_K_M)",
    quant: "Q4_K_M",
    filename: "models/hf-liquidai-lfm2-5-8b-a1b-gguf-lfm2-5-8b-a1b-q4-k-m-gguf.gguf",
    sizeBytes: 5155564768,
    sha256: "4923ec14f06b968b74d663e5949867d2d9c3bf13a20b8be1a9f9af39989b2bb0",
    sourceUrl: "https://huggingface.co/LiquidAI/LFM2.5-8B-A1B-GGUF/resolve/49c14831707011e64d70b2ebd8462ba08d608434/LFM2.5-8B-A1B-Q4_K_M.gguf",
    // C/F2 (2026-09-28): pinned to the Hugging Face commit whose file bytes
    // match the sha256/sizeBytes above (LFS oid verified via the HF API).
    revision: "49c14831707011e64d70b2ebd8462ba08d608434",
    license: "LFM Open License v1.0",
    description:
      "The biggest model we offer, and the best at hard questions. Very fast in our tests, but it thinks for a while before it starts answering, so give it room. For powerful phones (~5.2GB).",
    required: false,
    // RAM pre-flight profile (verified against LiquidAI/LFM2.5-8B-A1B):
    // 24 layers but only 6 are attention (GQA 8 KV heads, head dim
    // 64); the naive layers x KV formula therefore OVERestimates its
    // KV ~4x (~192 MiB vs ~48 MiB real at 4096) — a deliberate,
    // documented conservative bound, the safe direction.
    arch: { nLayer: 24, nKvHeads: 8, headDim: 64 },
    // Estudio de modelos (2026-10-12): este modelo es razonamiento
    // puro — cada respuesta abre con <think> y su plantilla no tiene
    // interruptor (verificado; la eval de BOAR del mismo GGUF midió
    // ~85% de la salida en razonamiento y 4/17 respuestas ausentes con
    // presupuestos de 512). Tratamiento: su plantilla propia, la
    // receta oficial de LiquidAI como capa bajo los presets
    // (temp 0.2, top_k 80, rep 1.05), piso de 2048 tokens en las rutas
    // de respuesta final, y la cadena se retira del texto asentado
    // (stripReasoning) para que historial y memoria guarden la
    // respuesta. Sin roles: sigue siendo selección manual.
    capabilities: {
      roles: [],
      usesChatTemplate: true,
      stripReasoning: true,
      minGenerationTokens: 2048,
      sampling: { temperature: 0.2, topK: 80, repeatPenalty: 1.05 },
    },
  },
  // 0.1.159 (pedida por la casa, 2026-12-24): el modelo de respuestas para
  // preguntar en portugués de Brasil. Entrada SIN FIRMAR: la casa descarga
  // el archivo de sourceUrl, casa los bytes con sizeBytes y sha256 y firma
  // el catálogo en el mismo acto. No se fusiona sin esa firma.
  {
    id: "lfm3-1.7b-br-q4km",
    kind: "llm",
    label: "LFM3-1.7B-BR (Q4_K_M)",
    quant: "Q4_K_M",
    filename: "models/lfm3-1.7b-br-q4km.gguf",
    sizeBytes: 1115637248,
    sha256: "2e86af586d6b5a93eb243bcab697db062d586084c08d9cff2181eeef51b5f9a6",
    sourceUrl:
      "https://huggingface.co/bartowski/fabriciocarraro_LFM3-1.7B-BR-GGUF/resolve/e2a494a9adc4e91c90327f7004e8946dc8e0ed2c/fabriciocarraro_LFM3-1.7B-BR-Q4_K_M.gguf",
    // Fijado al commit de Hugging Face cuyo archivo tiene estos bytes: size y
    // lfs.oid leídos de la API del árbol en esa revisión (2026-12-24).
    revision: "e2a494a9adc4e91c90327f7004e8946dc8e0ed2c",
    license: "LFM Open License v1.0",
    description:
      "Made for questions in Brazilian Portuguese: light and quick, for everyday questions (~1.1GB).",
    required: false,
    // Perfil de RAM (config.json de fabriciocarraro/LFM3-1.7B-BR): 24 capas,
    // de las que solo 12 son de atención (6 completas y 6 de ventana), con
    // 4 cabezas KV y head_dim 128. Contar las 24 como si guardaran KV
    // sobrestima la memoria: el lado seguro, como en LFM2.5.
    arch: { nLayer: 24, nKvHeads: 4, headDim: 128 },
    capabilities: { roles: [], usesChatTemplate: true },
  },
  // 2026-12-29: el LFM3 1.7B de Liquid AI en sus dieciséis idiomas (español,
  // inglés y portugués entre ellos). Candidato a sustituir al Qwen2.5 1.5B en
  // teléfonos modestos; NO es el de fábrica: lo será si gana en la medida del
  // dueño en su tableta (Mediciones, Evaluación, «Rápida»). Tamaño y sha256
  // leídos del puntero LFS de la revisión fijada. Sin firmar todavía: la casa
  // abre el archivo, casa los bytes y firma.
  //
  // Licencia: LFM Open License v1.0, la misma del LFM2.5 y del LFM2-VL. Deja
  // usarlo y repartirlo a quien ingrese menos de 10 millones de dólares al año.
  {
    id: "lfm3-1.7b-q4km",
    kind: "llm",
    label: "LFM3-1.7B (Q4_K_M)",
    quant: "Q4_K_M",
    filename: "models/lfm3-1.7b-q4km.gguf",
    sizeBytes: 1099627808,
    sha256: "3793e1e6e2266919d6e015287221b41100175a98eddaba92e111aed3b05c93c4",
    sourceUrl:
      "https://huggingface.co/LiquidAI/LFM3-1.7B-GGUF/resolve/b3f2ae5d73cd3c91bf40e8ba752c648aa05dffdf/LFM3-1.7B-Q4_K_M.gguf",
    revision: "b3f2ae5d73cd3c91bf40e8ba752c648aa05dffdf",
    license: "LFM Open License v1.0",
    description:
      "A newer model of the same size as the recommended one, for Spanish, English and Portuguese. Optional while we check it on phones (~1.1GB).",
    required: false,
    // Perfil de RAM (config.json): 24 capas, 4 cabezas KV y head_dim 128, pero
    // solo doce son de atención y guardan KV; las demás son convoluciones.
    // Se cuentan las doce enteras, aunque la mitad solo guarda una ventana:
    // sigue siendo el lado seguro, y en 4 GB contar 24 le quitaría contexto.
    arch: { nLayer: 12, nKvHeads: 4, headDim: 128 },
    // Piensa por defecto: noThink manda enable_thinking=false y quita lo que
    // se escape. Muestreo de su ficha (top_k 50); la temperatura la pone cada
    // tarea, como en el Gemma 4.
    capabilities: { roles: [], usesChatTemplate: true, noThink: true, sampling: { topK: 50 } },
  },
  // 2026-12-29: el modelo del traductor cara a cara. Solo traduce: no chatea
  // ni entra en la búsqueda (src/translate/translatorModel.ts). Elegido
  // midiendo ocho modelos abiertos con las mismas frases en los tres idiomas
  // (docs/MODELS.md). Tamaño y sha256 leídos del puntero LFS de la revisión
  // fijada y cotejados con el archivo entero en la medida. Sin firmar todavía.
  // Licencia Apache-2.0, leída en su repositorio.
  {
    id: "hy-mt3-1.8b-q4km",
    kind: "translator",
    label: "Hy-MT3 1.8B (translator)",
    quant: "Q4_K_M",
    filename: "models/hy-mt3-1.8b-q4km.gguf",
    sizeBytes: 1348432160,
    sha256: "bae6e591103654ff43ef0de7d1492f6e6df1f955505f6bb2cc52e86fc399a942",
    sourceUrl:
      "https://huggingface.co/tencent/Hy-MT3-1.8B-GGUF/resolve/02969629feae5b30a9c084179517a5de188f8862/Hy-MT3-1.8B-Q4_K_M.gguf",
    revision: "02969629feae5b30a9c084179517a5de188f8862",
    license: "Apache-2.0",
    description: "Made only for translating between Spanish, English and Portuguese, face to face and in messages. Optional (~1.35GB).",
    required: false,
    // Una frase y lo último que se dijo: no hace falta más contexto.
    defaultNCtx: 2048,
    arch: { nLayer: 32, nKvHeads: 4, headDim: 128 },
    capabilities: { roles: [], usesChatTemplate: true },
  },
  {
    id: "gemma-4-e4b-it-q4_0",
    kind: "llm",
    label: "Gemma 4 E4B (QAT Q4_0)",
    quant: "Q4_0",
    filename: "models/hf-google-gemma-4-e4b-it-qat-q4-0-gguf-gemma-4-e4b-q4-0-it-gguf.gguf",
    sizeBytes: 5154941280,
    sha256: "676c35070db6dbe52f93e9c864ee0fba4eddea94b9c875d9cb10daff453fbaee",
    sourceUrl: "https://huggingface.co/google/gemma-4-E4B-it-qat-q4_0-gguf/resolve/4b4a2c1d584be7264f87aac328a1bc739ce81b6c/gemma-4-E4B_q4_0-it.gguf",
    // C/F2 (2026-09-28): pinned to the Hugging Face commit whose file bytes
    // match the sha256/sizeBytes above (LFS oid verified via the HF API).
    revision: "4b4a2c1d584be7264f87aac328a1bc739ce81b6c",
    license: "Apache-2.0",
    description:
      "Google's model made for phones, balanced for everyday questions. For powerful phones (~5.2GB).",
    required: false,
    // RAM pre-flight profile (verified against google/gemma-4-E4B-it):
    // 42 text layers, 2 KV heads, head dim 320. This is an UPPER BOUND:
    // most layers use a 512-token sliding window and layers share KV,
    // so llama.cpp's real allocation is lower — the naive formula
    // overestimates, which is the safe direction for a pre-flight. Its
    // thinking mode is opt-in via a <|think|> system token this app
    // never sends, so no reasoning handling is needed. Text-only: the
    // catalog ships no mmproj, vision/audio are not supported.
    arch: { nLayer: 42, nKvHeads: 2, headDim: 320 },
    // Google's published sampling (top_p 0.95 / top_k 64) as the
    // under-preset layer. Temperature deliberately NOT declared: the
    // official 1.0 targets open chat; this app's cooler task presets
    // are a product choice for a factual assistant.
    capabilities: { roles: [], sampling: { topP: 0.95, topK: 64 } },
  },
  {
    // 2026-12-16 (pieza 3 del informe comparativo, aprobada por el dueño):
    // Gemma 4 E2B, el hermano pequeño del E4B, para teléfonos medios.
    // GGUF de ggml-org convertido desde el checkpoint QAT q4_0 de Google
    // (su .src_sha nombra google/gemma-4-E2B-it-qat-q4_0-unquantized), así
    // que conserva el entrenamiento consciente de la cuantización y pesa
    // ~0,5 GB menos que el GGUF QAT de Google (3,35 GB). Fijado al commit
    // de abajo: tamaño y sha256 son los del LFS de ese commit (API de
    // árbol de Hugging Face). Misma arquitectura gemma4 que el E4B, que
    // la versión de llama.rn del repo ya carga.
    id: "gemma-4-e2b-it-q4_0",
    kind: "llm",
    label: "Gemma 4 E2B (Q4_0)",
    quant: "Q4_0",
    filename: "models/gemma-4-e2b-it-q4_0.gguf",
    sizeBytes: 2841481184,
    sha256: "8e30dff3ac4c8434c49a7036fa15564bdbb6044e42bf04550bf1a096ad7e6a52",
    sourceUrl: "https://huggingface.co/ggml-org/gemma-4-E2B-it-GGUF/resolve/6938c58e698502037401a5f19f6905f2fb2f7dee/gemma-4-E2B-it-Q4_0.gguf",
    revision: "6938c58e698502037401a5f19f6905f2fb2f7dee",
    license: "Apache-2.0",
    description:
      "Google's smaller model made for phones, for mid-range phones. It fits from about 6 GB of memory; on a phone with exactly 6 GB it keeps less of the conversation in mind. Lighter than Gemma 4 E4B (~2.8GB).",
    required: false,
    // RAM pre-flight profile (verified against google/gemma-4-E2B-it
    // config.json): 35 text layers, 1 KV head; 28 sliding layers with
    // head dim 256 and 7 global layers with head dim 512 (mean 307.2),
    // declared as 320 like the E4B. UPPER BOUND: the sliding layers keep
    // a 512-token window and 20 of the 35 layers reuse earlier KV, so
    // llama.cpp allocates less; the naive formula overestimates, the
    // safe direction for a pre-flight. Thinking is opt-in via the same
    // <|think|> system token the app never sends, and for E2B/E4B the
    // template leaves no empty thought block when it is off.
    arch: { nLayer: 35, nKvHeads: 1, headDim: 320 },
    // Google's published sampling, same as the E4B (temperature left to
    // the app's task presets, as there).
    capabilities: { roles: [], sampling: { topP: 0.95, topK: 64 } },
  },
  {
    id: "corpus-standard",
    kind: "corpus",
    label: "Standard knowledge base (+1,000 topics)",
    filename: "corpus/corpus-standard.json",
    sizeBytes: 614084,
    sha256: "2aeff76db48098851e1304fb37dc8013d9facf9214395897e7e05f276f85d2ff",
    sourceUrl:
      "https://raw.githubusercontent.com/Nido007-cmyk/Nido/main/assets/packs/corpus-standard.json",
    // NIDO-hosted (Fase 2, 2026-10-05): CC BY-SA 4.0 Wikipedia content,
    // redistributed with attribution (assets/packs/ATTRIBUTION.txt).
    // Pinned to the NIDO commit whose file bytes match the sha256 above.
    // Integrity does not depend on the host: ModelManager verifies sha256
    // after download.
    revision: "d1e9cb7b1ba331c524cecdb85270e8f86954e814",
    license: "CC BY-SA 4.0 (Wikipedia)",
    description: "1,000 additional Wikipedia-derived topics for local RAG. ~600KB.",
    required: false,
  },
  {
    id: "corpus-full",
    kind: "corpus",
    label: "Full knowledge base (+4,000 topics)",
    filename: "corpus/corpus-full.json",
    sizeBytes: 2530725,
    sha256: "6d602003bb9da59200e3e55b75b9e15bb073a4b9b1357da2c2d47b2803c570be",
    sourceUrl:
      "https://raw.githubusercontent.com/Nido007-cmyk/Nido/main/assets/packs/corpus-full.json",
    // NIDO-hosted (Fase 2, 2026-10-05): CC BY-SA 4.0 Wikipedia content,
    // redistributed with attribution (assets/packs/ATTRIBUTION.txt).
    // Pinned to the NIDO commit whose file bytes match the sha256 above.
    // Integrity does not depend on the host: ModelManager verifies sha256
    // after download.
    revision: "d1e9cb7b1ba331c524cecdb85270e8f86954e814",
    license: "CC BY-SA 4.0 (Wikipedia)",
    description: "4,000 more Wikipedia-derived topics for local RAG. ~2.6MB.",
    required: false,
  },
  {
    // Built by scripts/build-knowledge-pack.mjs (docs/KNOWLEDGE_PACKS.md) and
    // published as a GitHub Release asset; too large for the repository.
    id: "wiki-vital5",
    kind: "corpus",
    format: "sqlite-pack",
    label: "Wikipedia Vital Articles (~50,000 articles)",
    filename: "corpus/wiki-vital5.sqlite",
    sizeBytes: 163647488,
    sha256: "c5f32a6ed86aa5d0ec7211ae53ac52811b8b63f74ba52232d1aea97ac98d2996",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/knowledge-packs-v17/wiki-vital5.sqlite",
    // NIDO-hosted (Fase 2, 2026-10-05): CC BY-SA 4.0 Wikipedia content,
    // redistributed with attribution (ATTRIBUTION.txt in release assets).
    // Release assets are immutable per tag. Integrity does not depend on
    // the host: ModelManager verifies sha256 after download.
    license: "CC BY-SA 4.0 (Wikipedia)",
    description: "Introductions of Wikipedia's ~50,000 Vital Articles (level 5), searchable offline. ~164MB.",
    required: false,
  },
  {
    // Multilingual search (docs/design/BUSQUEDA_MULTILINGUE.md): the same
    // text as wiki-vital5, with vectors from multilingual-e5-small, built by
    // .github/workflows/multilingual-e5.yml. Offered instead of wiki-vital5
    // when multilingual search is on (src/rag/embeddingSwitch.ts).
    id: "wiki-vital5-e5",
    kind: "corpus",
    format: "sqlite-pack",
    label: "Wikipedia Vital Articles (~50,000 articles, multilingual search)",
    filename: "corpus/wiki-vital5-e5.sqlite",
    sizeBytes: 163647488,
    sha256: "15cd1b2a2b5e3ec141778a1b5fe943f0f1bbe91bcf5131df86ab36274b74e4d2",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/knowledge-packs-v17/wiki-vital5-e5.sqlite",
    // Compiled by NIDO from Wikipedia: CC BY-SA 4.0 (ShareAlike, so not MIT).
    // Notice inside the file (meta: license, attribution) and in
    // LICENSE-ATTRIBUTION.txt next to the download.
    license: "CC BY-SA 4.0 (Wikipedia; compiled by NIDO)",
    description:
      "Introductions of Wikipedia's ~50,000 Vital Articles, searchable offline in Spanish, Portuguese and English. ~164MB.",
    required: false,
  },
  {
    // Multilingual search: the same text as wiki-cuba, with vectors from multilingual-e5-small. Offered instead of wiki-cuba when multilingual search is on.
    id: "wiki-cuba-e5",
    kind: "corpus",
    format: "sqlite-pack",
    label: "Wikipedia Cuba: articles about Cuba in Spanish (multilingual search)",
    filename: "corpus/wiki-cuba-e5.sqlite",
    sizeBytes: 19255296,
    sha256: "fc17a1832542d41782cee1ae7b0d8e2b79b2140f8499254b0858a29b1b7670a2",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/knowledge-packs-v21/wiki-cuba-e5.sqlite",
    license: "CC BY-SA 4.0 (Wikipedia)",
    description:
      "Introductions of 10,929 Spanish Wikipedia articles about Cuba: geography, provinces and municipalities, history, culture, nature and people, searchable offline. ~19MB.",
    required: false,
  },
  {
    // Wikipedia Cuba (Spanish): introductions of the Spanish Wikipedia articles in the Category:Cuba tree (depth 4 complete, depth 5 filtered to Cuban categories).
    id: "wiki-cuba",
    kind: "corpus",
    format: "sqlite-pack",
    label: "Wikipedia Cuba: articles about Cuba in Spanish",
    filename: "corpus/wiki-cuba.sqlite",
    sizeBytes: 19255296,
    sha256: "3443be1e5e14b4074496dad11f7a813d5a7e658cd0d285afa2003b6f6db044c4",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/knowledge-packs-v21/wiki-cuba.sqlite",
    license: "CC BY-SA 4.0 (Wikipedia)",
    description:
      "Introductions of 10,929 Spanish Wikipedia articles about Cuba: geography, provinces and municipalities, history, culture, nature and people, searchable offline. ~19MB.",
    required: false,
  },
  {
    // Multilingual search: the same text as wiki-cuba-completa, with vectors from multilingual-e5-small. Offered instead of wiki-cuba-completa when multilingual search is on.
    id: "wiki-cuba-completa-e5",
    kind: "corpus",
    format: "sqlite-pack",
    label: "Wikipedia Cuba Completa: articles about Cuba in Spanish (full text, multilingual search)",
    filename: "corpus/wiki-cuba-completa-e5.sqlite",
    sizeBytes: 373010432,
    sha256: "6fd9c4cd2a21459e352e324942549b2d6f22addc2d1a2ab336455aae258e895a",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/knowledge-packs-v23/wiki-cuba-completa-e5.sqlite",
    license: "CC BY-SA 4.0 (Wikipedia)",
    description:
      "Full text of 23,149 Spanish Wikipedia articles about Cuba: geography, provinces and municipalities, history, culture, nature and people, searchable offline. ~356MB.",
    required: false,
  },
  {
    // Wikipedia Cuba Completa (Spanish): the full text, not just the
    // introductions, of the Spanish Wikipedia articles about Cuba (the
    // Category:Cuba tree walked deeper than wiki-cuba: depth 5 unfiltered
    // in the Cuban branches, depth 6 in History and Geography).
    id: "wiki-cuba-completa",
    kind: "corpus",
    format: "sqlite-pack",
    label: "Wikipedia Cuba Completa: articles about Cuba in Spanish (full text)",
    filename: "corpus/wiki-cuba-completa.sqlite",
    sizeBytes: 373010432,
    sha256: "d33074a63131ef3c5463d8da0048005d5e14db69e2471560f8b22393b8d94a0b",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/knowledge-packs-v23/wiki-cuba-completa.sqlite",
    license: "CC BY-SA 4.0 (Wikipedia)",
    description:
      "Full text of 23,149 Spanish Wikipedia articles about Cuba: geography, provinces and municipalities, history, culture, nature and people, searchable offline. ~356MB.",
    required: false,
  },
  {
    // Multilingual search: the same introductions as ecured-cuba, with vectors from multilingual-e5-small. Offered instead of ecured-cuba when multilingual search is on.
    id: "ecured-cuba-e5",
    kind: "corpus",
    format: "sqlite-pack",
    label: "EcuRed Cuba: introductions to articles in Spanish (multilingual search)",
    filename: "corpus/ecured-cuba-e5.sqlite",
    sizeBytes: 341372928,
    sha256: "1e95a992811632a9d95476496bc6fe75d6c5fa45ecb2dabd54cccfefbbd57a47",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/knowledge-packs-v24/ecured-cuba-e5.sqlite",
    license: "CC BY-NC-SA 3.0 (EcuRed)",
    description:
      "Introductions of 280,299 articles from EcuRed, the Cuban encyclopedia, in Spanish, searchable offline. Non-commercial license. ~326MB.",
    required: false,
  },
  {
    // EcuRed Cuba (Spanish): the introductions of the articles of EcuRed,
    // the Cuban encyclopedia. A separate pack from Wikipedia and under a
    // different license (CC BY-NC-SA 3.0, non-commercial); edition
    // "EcuRed Cuba 1", built from the introductions only.
    id: "ecured-cuba",
    kind: "corpus",
    format: "sqlite-pack",
    label: "EcuRed Cuba: introductions to articles in Spanish",
    filename: "corpus/ecured-cuba.sqlite",
    sizeBytes: 341372928,
    sha256: "07ce3ef8c91c9301be32099d449237573567ba1f711ee6d3342a936e17a3b537",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/knowledge-packs-v24/ecured-cuba.sqlite",
    license: "CC BY-NC-SA 3.0 (EcuRed)",
    description:
      "Introductions of 280,299 articles from EcuRed, the Cuban encyclopedia, in Spanish, searchable offline. Non-commercial license. ~326MB.",
    required: false,
  },
  {
    // NIDO Esencial: 58 guides in each of Spanish, English and Portuguese
    // (first aid, health
    // at home, disasters, survival) written by NIDO from IFRC, Red Cross, AHA,
    // WHO, UNICEF, CDC, Ready.gov and other public guidance
    // (knowledge-packs/nido-esencial, built and checked by
    // .github/workflows/knowledge-pack.yml).
    id: "nido-esencial",
    kind: "corpus",
    format: "sqlite-pack",
    label: "NIDO Essentials: first aid, health, disasters, survival",
    filename: "corpus/nido-esencial.sqlite",
    sizeBytes: 1257472,
    sha256: "fb8c4793d8a8c02888df45877caf48df501f343cecb9b39c6afeec90070ccf0e",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/knowledge-packs-v25/nido-esencial.sqlite",
    license: "CC BY 4.0 (NIDO)",
    description: "174 offline guides (58 each in Spanish, English and Portuguese) on first aid, health at home, disasters and survival. ~1.25MB.",
    required: false,
  },
  {
    // Same guides with multilingual-e5 vectors, offered instead of
    // nido-esencial when multilingual search is on (src/rag/embeddingSwitch.ts).
    id: "nido-esencial-e5",
    kind: "corpus",
    format: "sqlite-pack",
    label: "NIDO Essentials (multilingual search)",
    filename: "corpus/nido-esencial-e5.sqlite",
    sizeBytes: 1257472,
    sha256: "ec9b41390e8045887786d0eba39abb53a78403af79a009e36e247d97bff7396b",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/knowledge-packs-v25/nido-esencial-e5.sqlite",
    license: "CC BY 4.0 (NIDO)",
    description:
      "174 offline guides on first aid, health at home, disasters and survival, searchable in Spanish, Portuguese and English. ~1.25MB.",
    required: false,
  },
  {
    // Multilingual search: the same text as nido-cuba, with vectors from multilingual-e5-small. Offered instead of nido-cuba when multilingual search is on.
    id: "nido-cuba-e5",
    kind: "corpus",
    format: "sqlite-pack",
    label: "SALVORA Cuba: emergency & health guides for Cuba (multilingual search)",
    filename: "corpus/nido-cuba-e5.sqlite",
    sizeBytes: 258048,
    sha256: "2dd69a15e839c6a0cbffbe5a6095fd16470c1990b31ba93403285be24e2b25f9",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/knowledge-packs-v20/nido-cuba-e5.sqlite",
    license: "CC BY 4.0 (NIDO)",
    description:
      "28 offline guides in Spanish on hurricanes, long blackouts, dengue, safe water and first aid, written for Cuba. Sources named per guide: Red Cross, WHO/PAHO, CDC, AHA, FEMA and Cuba's Civil Defense. ~252KB.",
    required: false,
  },
  {
    // SALVORA Cuba (Spanish): emergency and health guides written for Cuba — hurricanes, long blackouts, dengue, safe water, first aid. Same text, two search models.
    id: "nido-cuba",
    kind: "corpus",
    format: "sqlite-pack",
    label: "SALVORA Cuba: emergency & health guides for Cuba",
    filename: "corpus/nido-cuba.sqlite",
    sizeBytes: 258048,
    sha256: "5645f62139ac348639553012415567182c3308106e7e0b7e89fd9cae5c76818b",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/knowledge-packs-v20/nido-cuba.sqlite",
    license: "CC BY 4.0 (NIDO)",
    description:
      "28 offline guides in Spanish on hurricanes, long blackouts, dengue, safe water and first aid, written for Cuba. Sources named per guide: Red Cross, WHO/PAHO, CDC, AHA, FEMA and Cuba's Civil Defense. ~252KB.",
    required: false,
  },
  {
    // NIDO Local (0.1.55; grown in 0.1.65): guides by country in Spanish +
    // English for 69 countries — checked emergency numbers (facts table
    // with source, quote and date: pack format v2) and what each official
    // alert means. knowledge-packs/nido-local, built and checked by
    // .github/workflows/knowledge-pack.yml. Corrected edition in
    // 0.1.66 (knowledge-packs-v7): the Argentina 107 and Philippines
    // 911 facts are backed by reachable official sources, and three
    // facts that cited press reports now cite the official source.
    // Corrected edition in 0.1.67 (knowledge-packs-v8): the Portugal
    // fact now quotes its source's exact phrase. Trilingual edition
    // in 0.1.68 (knowledge-packs-v9): the 23 country guides now
    // exist in Portuguese too, digit parity with the Spanish
    // originals checked guide by guide.
    id: "nido-local",
    kind: "corpus",
    format: "sqlite-pack",
    label: "NIDO Local: emergency numbers and alerts by country",
    filename: "corpus/nido-local.sqlite",
    sizeBytes: 376832,
    sha256: "df5f050bd96600d825dc6e1263673a93863973a63714fc9c744558c884957ddc",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/knowledge-packs-v9/nido-local.sqlite",
    license: "CC BY 4.0 (NIDO)",
    description:
      "Checked emergency numbers for 69 countries in the Americas, Europe, Africa, Asia and Oceania, each with its official source, plus what official alerts mean. Spanish, English and Portuguese. ~0.4MB.",
    required: false,
  },
  {
    // Same guides with multilingual-e5 vectors (src/rag/embeddingSwitch.ts).
    id: "nido-local-e5",
    kind: "corpus",
    format: "sqlite-pack",
    label: "NIDO Local (multilingual search)",
    filename: "corpus/nido-local-e5.sqlite",
    sizeBytes: 376832,
    sha256: "1647431996507545093904985af807b318d6127935b311c51dbab01cde22aa3c",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/knowledge-packs-v9/nido-local-e5.sqlite",
    license: "CC BY 4.0 (NIDO)",
    description:
      "Checked emergency numbers for 69 countries, each with its official source, plus what official alerts mean; searchable in Spanish, Portuguese and English. ~0.4MB.",
    required: false,
  },
  {
    // NIDO Niños (0.1.65): first aid and health for babies and children,
    // organised by age, in Spanish, English and Portuguese.
    // knowledge-packs/nido-ninos, built and checked by
    // .github/workflows/knowledge-pack.yml.
    id: "nido-ninos",
    kind: "corpus",
    format: "sqlite-pack",
    label: "NIDO Children and Babies: first aid and health by age",
    filename: "corpus/nido-ninos.sqlite",
    sizeBytes: 290816,
    sha256: "d9c767a807fb5a59de9f638f7bb58bf690d1fe6e297a57d1ab251cff03969b9a",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/knowledge-packs-v6/nido-ninos.sqlite",
    license: "CC BY 4.0 (NIDO)",
    description:
      "18 offline guides (6 each in Spanish, English and Portuguese) on first aid and health for babies and children, organised by age. ~0.3MB.",
    required: false,
  },
  {
    // Same guides with multilingual-e5 vectors (src/rag/embeddingSwitch.ts).
    id: "nido-ninos-e5",
    kind: "corpus",
    format: "sqlite-pack",
    label: "NIDO Children and Babies (multilingual search)",
    filename: "corpus/nido-ninos-e5.sqlite",
    sizeBytes: 290816,
    sha256: "aa95a7c44271b634b8d8eb1ed45ddb6bb77be89c1fe5a85af999479495af2343",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/knowledge-packs-v6/nido-ninos-e5.sqlite",
    license: "CC BY 4.0 (NIDO)",
    description:
      "18 offline guides on first aid and health for babies and children, organised by age, searchable in Spanish, Portuguese and English. ~0.3MB.",
    required: false,
  },
  {
    // NIDO Crisis (0.1.65): guides for the hardest moments and verified
    // crisis lines for 14 countries (facts table with source, quote and
    // date: pack format v2). knowledge-packs/nido-crisis, built and
    // checked by .github/workflows/knowledge-pack.yml. Search
    // metadata of the grief guide corrected in 0.1.66
    // (knowledge-packs-v7).
    id: "nido-crisis",
    kind: "corpus",
    format: "sqlite-pack",
    label: "NIDO Crisis: support in the hardest moments",
    filename: "corpus/nido-crisis.sqlite",
    sizeBytes: 233472,
    sha256: "2169f1290a2f696039697ffcb276536fef59c73281b987aab559973e88cde627",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/knowledge-packs-v7/nido-crisis.sqlite",
    license: "CC BY 4.0 (NIDO)",
    description:
      "12 offline guides (4 each in Spanish, English and Portuguese) for the hardest moments: when someone talks about dying, panic attacks and grief, with verified crisis lines for 14 countries. ~0.2MB.",
    required: false,
  },
  {
    // Same guides with multilingual-e5 vectors (src/rag/embeddingSwitch.ts).
    id: "nido-crisis-e5",
    kind: "corpus",
    format: "sqlite-pack",
    label: "NIDO Crisis (multilingual search)",
    filename: "corpus/nido-crisis-e5.sqlite",
    sizeBytes: 233472,
    sha256: "70e73fa2dc80f80bb699702af4ff958818d63373160853f3138b090602f6a5e3",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/knowledge-packs-v7/nido-crisis-e5.sqlite",
    license: "CC BY 4.0 (NIDO)",
    description:
      "12 offline guides for the hardest moments: when someone talks about dying, panic attacks and grief, with verified crisis lines for 14 countries; searchable in Spanish, Portuguese and English. ~0.2MB.",
    required: false,
  },
  {
    // NIDO Sin Servicios (0.1.65): living at home without water,
    // electricity or gas, in Spanish, English and Portuguese.
    // knowledge-packs/nido-sin-servicios, built and checked by
    // .github/workflows/knowledge-pack.yml.
    id: "nido-sin-servicios",
    kind: "corpus",
    format: "sqlite-pack",
    label: "NIDO Without Utilities: at home when services fail",
    filename: "corpus/nido-sin-servicios.sqlite",
    sizeBytes: 270336,
    sha256: "a3d6baab4c71f5a1d1b266f1b63e938c53370f02177ee38cf60b5ff4a9e5b703",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/knowledge-packs-v25/nido-sin-servicios.sqlite",
    license: "CC BY 4.0 (NIDO)",
    description:
      "18 offline guides (6 each in Spanish, English and Portuguese) on living at home when the services fail: without water, electricity or gas. ~0.3MB.",
    required: false,
  },
  {
    // Same guides with multilingual-e5 vectors (src/rag/embeddingSwitch.ts).
    id: "nido-sin-servicios-e5",
    kind: "corpus",
    format: "sqlite-pack",
    label: "NIDO Without Utilities (multilingual search)",
    filename: "corpus/nido-sin-servicios-e5.sqlite",
    sizeBytes: 270336,
    sha256: "e35517b8e19831ba0e6004f4a2b9b700cf1509d1a166ec655cd41ab61dffb417",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/knowledge-packs-v25/nido-sin-servicios-e5.sqlite",
    license: "CC BY 4.0 (NIDO)",
    description:
      "18 offline guides on living at home when the services fail: without water, electricity or gas; searchable in Spanish, Portuguese and English. ~0.3MB.",
    required: false,
  },
  {
    // NIDO Hogar Seguro (0.1.65): preventing and answering the dangers
    // of the house, in Spanish, English and Portuguese.
    // knowledge-packs/nido-hogar, built and checked by
    // .github/workflows/knowledge-pack.yml.
    id: "nido-hogar",
    kind: "corpus",
    format: "sqlite-pack",
    label: "NIDO Safe Home: preventing dangers at home",
    filename: "corpus/nido-hogar.sqlite",
    sizeBytes: 290816,
    sha256: "c9cab0fdb26a6a3640f0d24322c163d798ba971b992abf50410d0e6f69065c5c",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/knowledge-packs-v6/nido-hogar.sqlite",
    license: "CC BY 4.0 (NIDO)",
    description:
      "21 offline guides (7 each in Spanish, English and Portuguese) on preventing and answering the dangers of the house. ~0.3MB.",
    required: false,
  },
  {
    // Same guides with multilingual-e5 vectors (src/rag/embeddingSwitch.ts).
    id: "nido-hogar-e5",
    kind: "corpus",
    format: "sqlite-pack",
    label: "NIDO Safe Home (multilingual search)",
    filename: "corpus/nido-hogar-e5.sqlite",
    sizeBytes: 290816,
    sha256: "61099ad28c98a79c7ca919ba8a5c1f564e6137371290371d644c378ef3e29966",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/knowledge-packs-v6/nido-hogar-e5.sqlite",
    license: "CC BY 4.0 (NIDO)",
    description:
      "21 offline guides on preventing and answering the dangers of the house, searchable in Spanish, Portuguese and English. ~0.3MB.",
    required: false,
  },
  {
    // NIDO Desastres (0.1.65): specific disasters by region, in Spanish,
    // English and Portuguese. knowledge-packs/nido-desastres, built and
    // checked by .github/workflows/knowledge-pack.yml.
    id: "nido-desastres",
    kind: "corpus",
    format: "sqlite-pack",
    label: "NIDO Disasters: guides by region",
    filename: "corpus/nido-desastres.sqlite",
    sizeBytes: 299008,
    sha256: "83a94181fd20f89a23ca2884e351c97b5bda2584acd3ec16d057db47ebc820d3",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/knowledge-packs-v25/nido-desastres.sqlite",
    license: "CC BY 4.0 (NIDO)",
    description:
      "18 offline guides (6 each in Spanish, English and Portuguese) on specific disasters by region, beyond the Essentials pack. ~0.3MB.",
    required: false,
  },
  {
    // Same guides with multilingual-e5 vectors (src/rag/embeddingSwitch.ts).
    id: "nido-desastres-e5",
    kind: "corpus",
    format: "sqlite-pack",
    label: "NIDO Disasters (multilingual search)",
    filename: "corpus/nido-desastres-e5.sqlite",
    sizeBytes: 299008,
    sha256: "c22fd20a759a671dcc5c221668ff40bc08c59758b287ae6cdfe3574793af20c1",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/knowledge-packs-v25/nido-desastres-e5.sqlite",
    license: "CC BY 4.0 (NIDO)",
    description:
      "18 offline guides on specific disasters by region, beyond the Essentials pack, searchable in Spanish, Portuguese and English. ~0.3MB.",
    required: false,
  },
  {
    // NIDO Campo (0.1.65): life in the country and with animals, in
    // Spanish, English and Portuguese. knowledge-packs/nido-campo, built
    // and checked by .github/workflows/knowledge-pack.yml.
    id: "nido-campo",
    kind: "corpus",
    format: "sqlite-pack",
    label: "NIDO Field and Animals: country life and animals",
    filename: "corpus/nido-campo.sqlite",
    sizeBytes: 327680,
    sha256: "5f62d994843d599cef77c43688759730420d2539d7aa231b4454208e349c34cc",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/knowledge-packs-v6/nido-campo.sqlite",
    license: "CC BY 4.0 (NIDO)",
    description: "18 offline guides (6 each in Spanish, English and Portuguese) on life in the country and with animals. ~0.3MB.",
    required: false,
  },
  {
    // Same guides with multilingual-e5 vectors (src/rag/embeddingSwitch.ts).
    id: "nido-campo-e5",
    kind: "corpus",
    format: "sqlite-pack",
    label: "NIDO Field and Animals (multilingual search)",
    filename: "corpus/nido-campo-e5.sqlite",
    sizeBytes: 327680,
    sha256: "644196d28a0e030c9fe1551146c25e96fa37b282dd1ba504c99829d71f751139",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/knowledge-packs-v6/nido-campo-e5.sqlite",
    license: "CC BY 4.0 (NIDO)",
    description:
      "18 offline guides on life in the country and with animals, searchable in Spanish, Portuguese and English. ~0.3MB.",
    required: false,
  },
  {
    // NIDO Viaje (0.1.65): the road and car travel, in Spanish, English
    // and Portuguese. knowledge-packs/nido-viaje, built and checked by
    // .github/workflows/knowledge-pack.yml. Search metadata of the
    // minor crash guide corrected in 0.1.66 (knowledge-packs-v7).
    id: "nido-viaje",
    kind: "corpus",
    format: "sqlite-pack",
    label: "NIDO Road Travel: the road and car trips",
    filename: "corpus/nido-viaje.sqlite",
    sizeBytes: 241664,
    sha256: "4004941928de6438abaa46ad0271ac8b74e182a436d25b9f20ca1e60f1eb6d94",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/knowledge-packs-v25/nido-viaje.sqlite",
    license: "CC BY 4.0 (NIDO)",
    description: "18 offline guides (6 each in Spanish, English and Portuguese) for the road and car travel. ~0.2MB.",
    required: false,
  },
  {
    // Same guides with multilingual-e5 vectors (src/rag/embeddingSwitch.ts).
    id: "nido-viaje-e5",
    kind: "corpus",
    format: "sqlite-pack",
    label: "NIDO Road Travel (multilingual search)",
    filename: "corpus/nido-viaje-e5.sqlite",
    sizeBytes: 241664,
    sha256: "f71044f8ac933d80974c24b3f8be1473f6b2ca2614d4b3777356a57567362bb0",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/knowledge-packs-v25/nido-viaje-e5.sqlite",
    license: "CC BY 4.0 (NIDO)",
    description: "18 offline guides for the road and car travel, searchable in Spanish, Portuguese and English. ~0.2MB.",
    required: false,
  },
  {
    // Mapa sin red de Tucson: pack MBTiles construido por
    // scripts/build-map-pack.py (constructor 6: puntos de emergencia
    // cuadrados y ninguno azul, para que no se confundan con el punto
    // de la posición; solo refugios para personas; red de calles para
    // las rutas sin red) y publicado en la release map-packs-v2.
    // Datos de OpenStreetMap del 2026-12-16 (extracto de Arizona de
    // Geofabrik; su huella va en los metadatos del pack), bajo ODbL-1.0
    // y con la atribución dentro del propio pack. La app comprueba el
    // SHA-256 contra esta entrada firmada antes de abrirlo (src/maps/).
    // La casa verificó el fichero servido (tamaño, huella, integridad
    // de la base y censo de lugares) antes de firmar esta entrada.
    id: "map-tucson",
    kind: "map",
    format: "mbtiles-raster",
    label: "Tucson (offline map)",
    filename: "maps/map-tucson.mbtiles",
    sizeBytes: 266375168,
    sha256: "2530a72fd5073f820fca58ab2cd14e5e59ad44ccfe7bf58cdb2ad895b56138dd",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/map-packs-v2/map-tucson.mbtiles",
    license: "ODbL 1.0 (OpenStreetMap contributors)",
    description:
      "Offline map of Tucson, Arizona: streets, drinking water, hospitals and other help points, with offline routes on foot and by car, zooms 10 to 16. ~266MB.",
    required: false,
    mapBounds: [-111.15, 31.95, -110.75, 32.35],
  },
  {
    // Mapa sin red de San Diego y Tijuana: pack MBTiles construido por
    // scripts/build-map-pack.py (constructor 11: los dos lados de la
    // frontera desde dos extractos, y los lugares con su nombre) y
    // publicado en la release map-packs-v4. Datos de OpenStreetMap del
    // 2026-12-21 (extractos del sur de California y de México de Geofabrik;
    // sus huellas van en los metadatos del pack), bajo ODbL-1.0 y con la
    // atribución dentro del propio pack. La app comprueba el SHA-256 contra
    // esta entrada firmada antes de abrirlo (src/maps/). Sustituye al mapa
    // de San Diego de map-packs-v3: mismo id, para que a quien lo tenga se
    // le ofrezca actualizarlo.
    id: "map-san-diego",
    kind: "map",
    format: "mbtiles-raster",
    label: "San Diego–Tijuana (offline map)",
    filename: "maps/map-san-diego.mbtiles",
    sizeBytes: 642007040,
    sha256: "d08d1012360b4073d5df3aee9d9f84dcc020a1f65be685470383bec7f712055b",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/map-packs-v4/map-san-diego.mbtiles",
    license: "ODbL 1.0 (OpenStreetMap contributors)",
    description:
      "Offline map of San Diego and Tijuana: streets, places by name, drinking water, hospitals and other help points, with offline routes on foot and by car that cross the border, zooms 10 to 16. ~642MB.",
    required: false,
    mapBounds: [-117.3, 32.4, -116.88, 33.15],
  },
  {
    // Mapas sin red de Cuba por regiones: la lista sellada por el dueño
    // (22 mapas, mapas-cuba-propuesta.json) reparte la isla sin partir
    // ninguna ciudad, cada cual descarga el suyo. Packs MBTiles del
    // constructor 13 (scripts/build-map-pack.py), zooms 10 a 16, con los
    // datos de OpenStreetMap del extracto congelado del 2026-12-28
    // (cuba-261228.osm.pbf; su huella va en los metadatos de cada pack),
    // bajo ODbL-1.0 y con la atribución dentro del propio pack. La app
    // comprueba el SHA-256 contra esta entrada firmada antes de abrirlo
    // (src/maps/). La casa leyó de la release map-packs-v7 el digest, el
    // tamaño y los metadatos de cada asset servido y casó teselas y caja
    // contra la lista sellada antes de firmar. Esta firma sustituye a la
    // de la build descartada del constructor 12 (map-packs-v6). La
    // release queda en borrador hasta que el dueño la publique; las
    // entradas se firman conforme cada mapa aterriza y se verifica, por
    // su orden.
    id: "map-cuba-guanahacabibes",
    kind: "map",
    format: "mbtiles-raster",
    label: "Guanahacabibes, Cuba (offline map)",
    filename: "maps/map-cuba-guanahacabibes.mbtiles",
    sizeBytes: 27213824,
    sha256: "a0e682b1a8034041b384e74dfaba8b81537138d5cc9baeec8e17691222d5c579",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/map-packs-v7/map-cuba-guanahacabibes.mbtiles",
    license: "ODbL 1.0 (OpenStreetMap contributors)",
    description:
      "Offline map of Guanahacabibes, Cuba: streets, places by name and help points, with offline routes on foot and by car, zooms 10 to 16. ~27MB.",
    required: false,
    mapBounds: [-84.981, 21.725, -83.302, 22.085],
  },
  {
    // Mapa 4 de la lista sellada: el golfo, sus cayos y las costas que lo
    // rodean (sin poblaciones city/town dentro; el pack no trae puntos de
    // ayuda ni red de calles, y su descripción lo dice tal cual).
    id: "map-cuba-golfo-de-batabano",
    kind: "map",
    format: "mbtiles-raster",
    label: "Gulf of Batabanó, Cuba (offline map)",
    filename: "maps/map-cuba-golfo-de-batabano.mbtiles",
    sizeBytes: 11378688,
    sha256: "7822ff43b5233561008e8f6768638f6cf7d09d5680758ffcb5513a7285217c65",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/map-packs-v7/map-cuba-golfo-de-batabano.mbtiles",
    license: "ODbL 1.0 (OpenStreetMap contributors)",
    description:
      "Offline map of the Gulf of Batabanó, Cuba: the gulf, its cays and the coasts around it, with places by name, zooms 10 to 16. ~11MB.",
    required: false,
    mapBounds: [-82.855, 22.073, -81.661, 22.55],
  },
  {
    // Mapa 17 de la lista sellada: Moa y Sagua de Tánamo.
    id: "map-cuba-moa-sagua",
    kind: "map",
    format: "mbtiles-raster",
    label: "Moa and Sagua de Tánamo, Cuba (offline map)",
    filename: "maps/map-cuba-moa-sagua.mbtiles",
    sizeBytes: 63533056,
    sha256: "43ea109406e30ea4590b46535012b730697dea1b788fb2dbb506db0fdd661eb1",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/map-packs-v7/map-cuba-moa-sagua.mbtiles",
    license: "ODbL 1.0 (OpenStreetMap contributors)",
    description:
      "Offline map of Moa and Sagua de Tánamo, Cuba: streets, places by name, hospitals and other help points, with offline routes on foot and by car, zooms 10 to 16. ~64MB.",
    required: false,
    mapBounds: [-75.57, 20.436, -74.555, 20.822],
  },
  {
    // Mapa 18 de la lista sellada: la costa sur de Granma, de Cabo Cruz
    // a Manzanillo.
    id: "map-cuba-granma-costa-sur",
    kind: "map",
    format: "mbtiles-raster",
    label: "Granma (south coast), Cuba (offline map)",
    filename: "maps/map-cuba-granma-costa-sur.mbtiles",
    sizeBytes: 52060160,
    sha256: "b53ae8df7f65f5c51918735108d8b51d17b1bc48e98608f299c588ecbf1961d3",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/map-packs-v7/map-cuba-granma-costa-sur.mbtiles",
    license: "ODbL 1.0 (OpenStreetMap contributors)",
    description:
      "Offline map of the south coast of Granma, Cuba: streets, places by name, hospitals and other help points, with offline routes on foot and by car, zooms 10 to 16. ~52MB.",
    required: false,
    mapBounds: [-78.02, 19.796, -77.172, 20.45],
  },
  {
    // Mapa 22 de la lista sellada: Cayo Largo y el archipiélago de los
    // Canarreos, sin partir ningún cayo.
    id: "map-cuba-cayo-largo-canarreos",
    kind: "map",
    format: "mbtiles-raster",
    label: "Cayo Largo and the Canarreos, Cuba (offline map)",
    filename: "maps/map-cuba-cayo-largo-canarreos.mbtiles",
    sizeBytes: 14495744,
    sha256: "8ba878bf452366cfedfaa98dbfeac070fecbbd05746779606b0aa60453c7d88b",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/map-packs-v7/map-cuba-cayo-largo-canarreos.mbtiles",
    license: "ODbL 1.0 (OpenStreetMap contributors)",
    description:
      "Offline map of Cayo Largo and the Canarreos, Cuba: the cays, their streets and places by name, with offline routes on foot and by car, zooms 10 to 16. ~14MB.",
    required: false,
    mapBounds: [-82.45, 21.5, -80.95, 21.92],
  },
  {
    // Tanda 2 (16 más, 21 de 22): la casa repitió la misma lectura
    // contra la release y la lista sellada antes de firmar. Camagüey
    // sur (mapa 13) queda fuera de esta tanda: aún no ha aterrizado.
    // Mapa 2 de la lista sellada: el noroeste de Pinar del Río.
    id: "map-cuba-pinar-noroeste",
    kind: "map",
    format: "mbtiles-raster",
    label: "Pinar del Río (northwest), Cuba (offline map)",
    filename: "maps/map-cuba-pinar-noroeste.mbtiles",
    sizeBytes: 82911232,
    sha256: "4b38f79179ffc6911e6c16bf5eecd1286ffb64d77f4315096003e48c232fdaf0",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/map-packs-v7/map-cuba-pinar-noroeste.mbtiles",
    license: "ODbL 1.0 (OpenStreetMap contributors)",
    description:
      "Offline map of Pinar del Río (northwest), Cuba: streets, places by name, hospitals and other help points, with offline routes on foot and by car, zooms 10 to 16. ~83MB.",
    required: false,
    mapBounds: [-84.477, 22.025, -83.797, 22.78],
  },
  {
    // Mapa 11 de la lista sellada: el golfo, los Jardines de la Reina y
    // las costas que lo rodean (sin poblaciones city/town dentro; el pack
    // trae un solo punto de ayuda y las calles de las orillas, y su
    // descripción no promete ni rutas ni puntos de ayuda).
    id: "map-cuba-golfo-de-guacanayabo",
    kind: "map",
    format: "mbtiles-raster",
    label: "Gulf of Guacanayabo, Cuba (offline map)",
    filename: "maps/map-cuba-golfo-de-guacanayabo.mbtiles",
    sizeBytes: 28049408,
    sha256: "68afdf594146a869ca22037da0bca2c52c22c2d27e562b7e386ab51889949667",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/map-packs-v7/map-cuba-golfo-de-guacanayabo.mbtiles",
    license: "ODbL 1.0 (OpenStreetMap contributors)",
    description:
      "Offline map of the Gulf of Guacanayabo, Cuba: the gulf, its cays and the coasts around it, with places by name, zooms 10 to 16. ~28MB.",
    required: false,
    mapBounds: [-79.61, 20.621, -78.53, 21.656],
  },
  {
    // Mapa 16 de la lista sellada: Holguín, de Gibara a Mayarí.
    id: "map-cuba-holguin",
    kind: "map",
    format: "mbtiles-raster",
    label: "Holguín, Cuba (offline map)",
    filename: "maps/map-cuba-holguin.mbtiles",
    sizeBytes: 220504064,
    sha256: "88dee2c90e3bbef5e7c03fef04940fd62e92792bffe43f979b31ad449358a41f",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/map-packs-v7/map-cuba-holguin.mbtiles",
    license: "ODbL 1.0 (OpenStreetMap contributors)",
    description:
      "Offline map of Holguín, Cuba: streets, places by name, hospitals and other help points, with offline routes on foot and by car, zooms 10 to 16. ~221MB.",
    required: false,
    mapBounds: [-76.43, 20.436, -75.51, 21.308],
  },
  {
    // Mapa 20 de la lista sellada: Guantánamo, hasta Baracoa.
    id: "map-cuba-guantanamo",
    kind: "map",
    format: "mbtiles-raster",
    label: "Guantánamo, Cuba (offline map)",
    filename: "maps/map-cuba-guantanamo.mbtiles",
    sizeBytes: 192462848,
    sha256: "a34c5cac5dfdaa29b005e7711afc48bc60d74ba160051fbcee1d8313c0dec192",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/map-packs-v7/map-cuba-guantanamo.mbtiles",
    license: "ODbL 1.0 (OpenStreetMap contributors)",
    description:
      "Offline map of Guantánamo, Cuba: streets, places by name, hospitals and other help points, with offline routes on foot and by car, zooms 10 to 16. ~192MB.",
    required: false,
    mapBounds: [-75.672, 19.848, -74.102, 20.496],
  },
  {
    // Mapa 21 de la lista sellada: la Isla de la Juventud entera,
    // sin partirla.
    id: "map-cuba-isla-de-la-juventud",
    kind: "map",
    format: "mbtiles-raster",
    label: "Isle of Youth, Cuba (offline map)",
    filename: "maps/map-cuba-isla-de-la-juventud.mbtiles",
    sizeBytes: 51568640,
    sha256: "0813b6d74c83cdfaf3f437129d7f58ce827e16e59106f072e9fcc4f7843ad054",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/map-packs-v7/map-cuba-isla-de-la-juventud.mbtiles",
    license: "ODbL 1.0 (OpenStreetMap contributors)",
    description:
      "Offline map of the Isle of Youth, Cuba: streets, places by name and help points, with offline routes on foot and by car, zooms 10 to 16. ~52MB.",
    required: false,
    mapBounds: [-83.24, 21.4, -82.4, 22.12],
  },
  {
    // Mapa 5 de la lista sellada: La Habana, con Artemisa y Mayabeque.
    id: "map-cuba-la-habana",
    kind: "map",
    format: "mbtiles-raster",
    label: "Havana, Cuba (offline map)",
    filename: "maps/map-cuba-la-habana.mbtiles",
    sizeBytes: 339968000,
    sha256: "bcc2af989b6e2d16756579ac39550aa5fc0d0841b9f91ebac7b69a8fa9038433",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/map-packs-v7/map-cuba-la-habana.mbtiles",
    license: "ODbL 1.0 (OpenStreetMap contributors)",
    description:
      "Offline map of Havana, Cuba: streets, places by name, hospitals and other help points, with offline routes on foot and by car, zooms 10 to 16. ~340MB.",
    required: false,
    mapBounds: [-82.861, 22.521, -81.661, 23.218],
  },
  {
    // Mapa 3 de la lista sellada: Pinar del Río.
    id: "map-cuba-pinar-del-rio",
    kind: "map",
    format: "mbtiles-raster",
    label: "Pinar del Río, Cuba (offline map)",
    filename: "maps/map-cuba-pinar-del-rio.mbtiles",
    sizeBytes: 208543744,
    sha256: "c49cfe99681b0b9c318847708822f61d9cec10637d0b1aeb83535eebde3add0f",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/map-packs-v7/map-cuba-pinar-del-rio.mbtiles",
    license: "ODbL 1.0 (OpenStreetMap contributors)",
    description:
      "Offline map of Pinar del Río, Cuba: streets, places by name, hospitals and other help points, with offline routes on foot and by car, zooms 10 to 16. ~209MB.",
    required: false,
    mapBounds: [-83.857, 22.087, -82.801, 23.054],
  },
  {
    // Mapa 6 de la lista sellada: Matanzas, con Cárdenas y Varadero.
    id: "map-cuba-matanzas",
    kind: "map",
    format: "mbtiles-raster",
    label: "Matanzas, Cuba (offline map)",
    filename: "maps/map-cuba-matanzas.mbtiles",
    sizeBytes: 192610304,
    sha256: "f4e79de49021f9cb72ceabf8bd0d14ef6e0280943adcaf59cd1eefe971b8a7d7",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/map-packs-v7/map-cuba-matanzas.mbtiles",
    license: "ODbL 1.0 (OpenStreetMap contributors)",
    description:
      "Offline map of Matanzas, Cuba: streets, places by name, hospitals and other help points, with offline routes on foot and by car, zooms 10 to 16. ~193MB.",
    required: false,
    mapBounds: [-81.721, 22.595, -80.321, 23.306],
  },
  {
    // Mapa 7 de la lista sellada: Cienfuegos.
    id: "map-cuba-cienfuegos",
    kind: "map",
    format: "mbtiles-raster",
    label: "Cienfuegos, Cuba (offline map)",
    filename: "maps/map-cuba-cienfuegos.mbtiles",
    sizeBytes: 157581312,
    sha256: "ad8bae178ce87f3834a0df64eeb6684485625bff6b1f2e644d9987f3ae494224",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/map-packs-v7/map-cuba-cienfuegos.mbtiles",
    license: "ODbL 1.0 (OpenStreetMap contributors)",
    description:
      "Offline map of Cienfuegos, Cuba: streets, places by name, hospitals and other help points, with offline routes on foot and by car, zooms 10 to 16. ~158MB.",
    required: false,
    mapBounds: [-81.721, 21.935, -80.321, 22.655],
  },
  {
    // Mapa 8 de la lista sellada: Villa Clara, con los cayos del
    // norte (Cayo Santa María, Ensenachos y Las Brujas).
    id: "map-cuba-villa-clara",
    kind: "map",
    format: "mbtiles-raster",
    label: "Villa Clara, Cuba (offline map)",
    filename: "maps/map-cuba-villa-clara.mbtiles",
    sizeBytes: 219717632,
    sha256: "68cf230ddb736f5e4061fc1dcb1e3eab7ad45a670b4a1afee750f8a039ef55d1",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/map-packs-v7/map-cuba-villa-clara.mbtiles",
    license: "ODbL 1.0 (OpenStreetMap contributors)",
    description:
      "Offline map of Villa Clara, Cuba: streets, places by name, hospitals and other help points, with offline routes on foot and by car, zooms 10 to 16. ~220MB.",
    required: false,
    mapBounds: [-80.381, 22.196, -79.301, 23.176],
  },
  {
    // Mapa 9 de la lista sellada: Sancti Spíritus, con Trinidad.
    id: "map-cuba-sancti-spiritus",
    kind: "map",
    format: "mbtiles-raster",
    label: "Sancti Spíritus, Cuba (offline map)",
    filename: "maps/map-cuba-sancti-spiritus.mbtiles",
    sizeBytes: 159571968,
    sha256: "b989a2b8c5211c1827e6ec81a2f9c3155e2d0dfd5bd1afc6dd9e003a23da65e9",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/map-packs-v7/map-cuba-sancti-spiritus.mbtiles",
    license: "ODbL 1.0 (OpenStreetMap contributors)",
    description:
      "Offline map of Sancti Spíritus, Cuba: streets, places by name, hospitals and other help points, with offline routes on foot and by car, zooms 10 to 16. ~160MB.",
    required: false,
    mapBounds: [-80.381, 21.58, -79.301, 22.256],
  },
  {
    // Mapa 10 de la lista sellada: Ciego de Ávila, con Cayo Coco.
    id: "map-cuba-ciego-de-avila",
    kind: "map",
    format: "mbtiles-raster",
    label: "Ciego de Ávila, Cuba (offline map)",
    filename: "maps/map-cuba-ciego-de-avila.mbtiles",
    sizeBytes: 206008320,
    sha256: "a01773511cd7b418615acdbc76948f972ec0a6e6e9bd4bf29b7cf2401b0a7dce",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/map-packs-v7/map-cuba-ciego-de-avila.mbtiles",
    license: "ODbL 1.0 (OpenStreetMap contributors)",
    description:
      "Offline map of Ciego de Ávila, Cuba: streets, places by name, hospitals and other help points, with offline routes on foot and by car, zooms 10 to 16. ~206MB.",
    required: false,
    mapBounds: [-79.361, 21.596, -78.521, 22.72],
  },
  {
    // Mapa 12 de la lista sellada: el norte de Camagüey (la caja
    // mayor de la lista: 57.509 teselas).
    id: "map-cuba-camaguey-norte",
    kind: "map",
    format: "mbtiles-raster",
    label: "Camagüey (north), Cuba (offline map)",
    filename: "maps/map-cuba-camaguey-norte.mbtiles",
    sizeBytes: 123830272,
    sha256: "d453b2d17a9a2b861af0a13004640803a81c5be5937f6fc6cfc40444af94866a",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/map-packs-v7/map-cuba-camaguey-norte.mbtiles",
    license: "ODbL 1.0 (OpenStreetMap contributors)",
    description:
      "Offline map of Camagüey (north), Cuba: streets, places by name, hospitals and other help points, with offline routes on foot and by car, zooms 10 to 16. ~124MB.",
    required: false,
    mapBounds: [-78.581, 21.596, -77.581, 22.78],
  },
  {
    // Mapa 14 de la lista sellada: el noreste de Camagüey, de
    // Nuevitas a Amancio.
    id: "map-cuba-camaguey-noreste",
    kind: "map",
    format: "mbtiles-raster",
    label: "Camagüey (northeast), Cuba (offline map)",
    filename: "maps/map-cuba-camaguey-noreste.mbtiles",
    sizeBytes: 164548608,
    sha256: "6bdc1e6912a7daa2eefbd5f8ddd1e4d108a0d6268480ac15627dbc7897c9d548",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/map-packs-v7/map-cuba-camaguey-noreste.mbtiles",
    license: "ODbL 1.0 (OpenStreetMap contributors)",
    description:
      "Offline map of Camagüey (northeast), Cuba: streets, places by name, hospitals and other help points, with offline routes on foot and by car, zooms 10 to 16. ~165MB.",
    required: false,
    mapBounds: [-77.79, 20.473, -77.108, 21.966],
  },
  {
    // Mapa 15 de la lista sellada: Las Tunas.
    id: "map-cuba-las-tunas",
    kind: "map",
    format: "mbtiles-raster",
    label: "Las Tunas, Cuba (offline map)",
    filename: "maps/map-cuba-las-tunas.mbtiles",
    sizeBytes: 200769536,
    sha256: "52b2106f1ee39c556431666a6535a53d8d7007695131e9e129b78223947ca2d3",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/map-packs-v7/map-cuba-las-tunas.mbtiles",
    license: "ODbL 1.0 (OpenStreetMap contributors)",
    description:
      "Offline map of Las Tunas, Cuba: streets, places by name, hospitals and other help points, with offline routes on foot and by car, zooms 10 to 16. ~201MB.",
    required: false,
    mapBounds: [-77.21, 20.436, -76.37, 21.656],
  },
  {
    // Mapa 19 de la lista sellada: Santiago de Cuba y Granma, con
    // Bayamo y Manzanillo.
    id: "map-cuba-santiago-y-granma",
    kind: "map",
    format: "mbtiles-raster",
    label: "Santiago de Cuba and Granma, Cuba (offline map)",
    filename: "maps/map-cuba-santiago-y-granma.mbtiles",
    sizeBytes: 281710592,
    sha256: "a3f06e9d106b139ab2b19f9ec64f9a04e600c9d50797e459b5a70968f9bf83ab",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/map-packs-v7/map-cuba-santiago-y-granma.mbtiles",
    license: "ODbL 1.0 (OpenStreetMap contributors)",
    description:
      "Offline map of Santiago de Cuba and Granma, Cuba: streets, places by name, hospitals and other help points, with offline routes on foot and by car, zooms 10 to 16. ~282MB.",
    required: false,
    mapBounds: [-77.232, 19.855, -75.612, 20.496],
  },
  {
    // Tanda 3 (el mapa que faltaba, 22 de 22): con este la cadena
    // queda completa y preparada, en espera de la palabra del dueño.
    // Mapa 13 de la lista sellada: el sur de Camagüey, con la ciudad
    // de Camagüey, Florida y Vertientes.
    id: "map-cuba-camaguey-sur",
    kind: "map",
    format: "mbtiles-raster",
    label: "Camagüey (south), Cuba (offline map)",
    filename: "maps/map-cuba-camaguey-sur.mbtiles",
    sizeBytes: 177152000,
    sha256: "9f9ad00c4517086b45abdeff7235d5da42e1741cc0048bd0dcc1b53606df524b",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/map-packs-v7/map-cuba-camaguey-sur.mbtiles",
    license: "ODbL 1.0 (OpenStreetMap contributors)",
    description:
      "Offline map of Camagüey (south), Cuba: streets, places by name, hospitals and other help points, with offline routes on foot and by car, zooms 10 to 16. ~177MB.",
    required: false,
    mapBounds: [-78.59, 20.444, -77.73, 21.656],
  },
  {
    // Complementos de la mascota (2026-12-30): sombreros, cosas para la
    // mano y lugares que no vienen con la app. El paquete es el JSON que
    // construye scripts/mascot3d (guardado en scripts/mascot3d/paquete/)
    // y lo instala src/ui/mascot/extras.ts tras comprobarlo entero.
    id: "mascot-extras",
    kind: "mascot",
    format: "json",
    label: "NIDO mascot extras: hats, hand objects and places",
    filename: "mascot/mascot-extras-1.json",
    sizeBytes: 352386,
    sha256: "64a7547bd80eb605fde7639efe9c37b70610081e44827030f8a9283caa617f06",
    sourceUrl: "https://github.com/Nido007-cmyk/Nido/releases/download/mascot-extras-v1/mascot-extras-1.json",
    license: "CC BY 4.0 (NIDO)",
    description:
      "Hats, things to hold and places for the NIDO mascot, drawn for the app. ~0.35MB.",
    required: false,
  },
  // Add more tested candidates / corpus packs here later (each needs a
  // unique `id` and `filename`). They ship with `required: false` and
  // appear in the Settings screen as optional downloads.
];

export const REQUIRED_MODELS = MODEL_CATALOG.filter((m) => m.required);
export const CORPUS_CATALOG = MODEL_CATALOG.filter((m) => m.kind === "corpus");
/**
 * 1.000 y 4.000 artículos en inglés elegidos al azar. Los sustituye la
 * enciclopedia que trae la app (src/rag/essentials.ts): no se ofrecen, y quien
 * los tenía deja de tenerlos (src/rag/seedCorpus.ts). Siguen en el catálogo
 * porque las versiones publicadas los descargan.
 */
export const RETIRED_CORPUS_PACKS: readonly string[] = ["corpus-standard", "corpus-full"];
/** Los paquetes de la biblioteca que se ofrecen. */
export const OFFERED_CORPUS = CORPUS_CATALOG.filter((m) => !RETIRED_CORPUS_PACKS.includes(m.id));
/** Mapas sin red: los packs de mapa del catálogo firmado (src/maps/). */
export const MAP_CATALOG = MODEL_CATALOG.filter((m) => m.kind === "map");

/**
 * Whether a catalog entry belongs in the model lists for this phone:
 * everything is listed, except a `hidden` (retired) entry, which is
 * listed only when the phone has something of it on disk — the
 * verified file itself (`present`: its owner keeps seeing and using
 * it; nobody new is offered it), or bytes that still need managing
 * (`hasOrphanBytes`, auditoría de la 0.1.143): an outdated file from
 * an older pin, which statusOf never deletes, or a paused partial
 * download. Without the card those gigabytes are stranded — no way
 * to resume the download or delete the file from the app.
 */
export function isListedModel(
  model: Pick<CatalogModel, "hidden">,
  present: boolean,
  hasOrphanBytes = false,
): boolean {
  return !model.hidden || present || hasOrphanBytes;
}

export interface TierDefinition {
  id: SetupTier;
  label: string;
  description: string;
  /** ids of CORPUS_CATALOG entries this tier downloads, in addition to the required models. */
  corpusPackIds: string[];
}

/**
 * Lo que la app ya trae dentro (la enciclopedia de src/rag/essentials.ts y las
 * guías de firstRunPacks.ts) no se descarga: el primer nivel no baja nada.
 */
export const TIERS: TierDefinition[] = [
  {
    id: "standard",
    label: "What NIDO already has",
    description: "An encyclopedia (3,806 topics in Spanish, 3,855 in English, 3,717 in Portuguese) and 122 guides in each language (first aid, disasters, home, travel). They come inside the app: nothing else to download.",
    corpusPackIds: [],
  },
  {
    id: "encyclopedia",
    label: "With the larger Wikipedia",
    description: "Adds the beginning of some 50,000 Wikipedia articles, written in English, for less common topics (~164MB extra download).",
    corpusPackIds: ["wiki-vital5"],
  },
];

export function totalManifestBytes(models: CatalogModel[]): number {
  return models.reduce((sum, m) => sum + m.sizeBytes, 0);
}
