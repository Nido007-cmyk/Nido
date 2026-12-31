/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, it, expect } from "vitest";
import {
  assertImmutableSourcePreDownload,
  CORPUS_CATALOG,
  OFFERED_CORPUS,
  RETIRED_CORPUS_PACKS,
  isPinnedSourceOrigin,
  MODEL_CATALOG,
  REQUIRED_MODELS,
  sourceContractOf,
  TIERS,
  type CatalogModel,
} from "./manifest";
import { DownloadFailure } from "./downloadErrors";

/**
 * catalogIntegrity.test.ts — R1 (2026-09-28) cross-component assertion.
 *
 * Per the owner's rule ("passing component tests is not sufficient evidence
 * of system correctness"), this is an INTEGRATION test over the REAL complete
 * MODEL_CATALOG — not synthetic entries. It runs every catalog entry through
 * assertImmutableSourcePreDownload(), the exact pre-network gate
 * ModelManager.downloadCatalogModel() calls first (the path SetupWizard
 * reaches downloads through), and proves:
 *
 *   1. every real entry passes pre-network source validation — including
 *      wiki-vital5, whose bricking made the Encyclopedia tier uninstallable
 *      and trapped SetupWizard at step 3 (allAssetsPresent structurally
 *      impossible);
 *   2. each entry's immutability contract matches its source type
 *      (branch-pointer URLs carry a real revision pin; release assets need
 *      none because they are published artifacts);
 *   3. the gate is fail-closed for contracts it does not recognize.
 *
 * If a future catalog edit adds an entry that cannot be downloaded, this
 * test — not a user report from SetupWizard step 3 — catches it.
 */

const SHA256_RE = /^[0-9a-f]{64}$/;
const COMMIT_SHA_RE = /^[0-9a-f]{40}$/;

function expectGateFailure(asset: Partial<CatalogModel> & { id: string; sourceUrl: string }, code: string) {
  const full: CatalogModel = {
    kind: "llm",
    label: asset.id,
    filename: `models/${asset.id}.gguf`,
    sizeBytes: 1024,
    sha256: "0".repeat(64),
    license: "test",
    description: "test",
    required: false,
    ...asset,
  } as CatalogModel;
  try {
    assertImmutableSourcePreDownload(full);
  } catch (e) {
    expect(e).toBeInstanceOf(DownloadFailure);
    expect((e as DownloadFailure).code).toBe(code);
    expect((e as DownloadFailure).kind).toBe("permanent");
    expect((e as DownloadFailure).canResume).toBe(false);
    return;
  }
  throw new Error(`expected gate to reject ${asset.id}, but it passed`);
}

describe("sourceContractOf — classification", () => {
  it("classifies the three real catalog URL shapes", () => {
    expect(
      sourceContractOf(
        "https://huggingface.co/bartowski/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/Qwen2.5-1.5B-Instruct-Q4_K_M.gguf"
      )
    ).toBe("hf-branch");
    expect(
      sourceContractOf(
        "https://raw.githubusercontent.com/rferrari/boar-app/main/assets/corpus/corpus-standard.json"
      )
    ).toBe("github-raw-branch");
    expect(
      sourceContractOf(
        "https://github.com/rferrari/boar-app/releases/download/knowledge-pack-v1/wiki-vital5.sqlite"
      )
    ).toBe("github-release-asset");
  });

  it("is fail-closed: unknown hosts, non-https, and malformed URLs are 'unknown'", () => {
    expect(sourceContractOf("https://example.com/models/x.gguf")).toBe("unknown");
    expect(sourceContractOf("http://huggingface.co/x/resolve/main/y.gguf")).toBe("unknown");
    expect(sourceContractOf("not a url at all")).toBe("unknown");
    expect(sourceContractOf("")).toBe("unknown");
    // A raw.githubusercontent URL pinned to a commit is not a recognized
    // branch-pointer contract — fail closed rather than assume.
    expect(
      sourceContractOf(
        "https://raw.githubusercontent.com/rferrari/boar-app/9898b35e92bf42984a62c62a1d5f4b5895372b27/assets/corpus/corpus-standard.json"
      )
    ).toBe("unknown");
    // HF already-pinned /resolve/<commit>/ is not the /resolve/main/
    // contract — fail closed rather than assume.
    expect(
      sourceContractOf("https://huggingface.co/x/y/resolve/deadbeef/model.gguf")
    ).toBe("unknown");
  });
});

describe("real MODEL_CATALOG — every entry passes the pre-network gate", () => {
  it("assertImmutableSourcePreDownload() accepts every catalog entry (R1: none bricked)", () => {
    expect(MODEL_CATALOG.length).toBeGreaterThan(0);
    for (const asset of MODEL_CATALOG) {
      const gate = assertImmutableSourcePreDownload(asset);
      expect(gate.contract).not.toBe("unknown");
      expect(gate.fetchUrl.startsWith("https://")).toBe(true);
    }
  });

  it("wiki-vital5 passes as a github-release-asset (the R1 regression guard)", () => {
    const wiki = MODEL_CATALOG.find((a) => a.id === "wiki-vital5");
    expect(wiki).toBeDefined();
    const gate = assertImmutableSourcePreDownload(wiki!);
    expect(gate.contract).toBe("github-release-asset");
    // No revision is applicable to a published release asset.
    expect(wiki!.revision).toBeUndefined();
    // The published asset URL is fetched exactly as declared.
    expect(gate.fetchUrl).toBe(wiki!.sourceUrl);
  });

  it("branch-pointer contracts carry a real 40-hex revision pin and the fetch URL contains no branch pointer", () => {
    for (const asset of MODEL_CATALOG) {
      const contract = sourceContractOf(asset.sourceUrl);
      if (contract === "hf-branch" || contract === "github-raw-branch") {
        expect(asset.revision, `${asset.id}: missing revision`).toMatch(COMMIT_SHA_RE);
        const gate = assertImmutableSourcePreDownload(asset);
        expect(gate.fetchUrl).toContain(asset.revision);
        expect(gate.fetchUrl).not.toContain("/resolve/main/");
        expect(gate.fetchUrl).not.toMatch(
          /raw\.githubusercontent\.com\/[^/]+\/[^/]+\/main\//
        );
      }
    }
  });

  it("every entry declares integrity metadata (sha256 + positive size) — the contract is completed post-download", () => {
    for (const asset of MODEL_CATALOG) {
      expect(asset.sha256, `${asset.id}: sha256`).toMatch(SHA256_RE);
      expect(asset.sizeBytes, `${asset.id}: sizeBytes`).toBeGreaterThan(0);
    }
  });

  it("every tier's assets resolve and pass the gate — allAssetsPresent is not structurally impossible (R1)", () => {
    // Mirrors SetupWizardScreen's tier asset resolution:
    // required models + the tier's corpus packs. If any asset could not
    // pass pre-network validation, the wizard could never leave step 3.
    for (const tier of TIERS) {
      const tierAssets: CatalogModel[] = [
        ...REQUIRED_MODELS,
        ...CORPUS_CATALOG.filter((c) => (tier.corpusPackIds ?? []).includes(c.id)),
      ];
      expect(tierAssets.length).toBeGreaterThan(0);
      // Every referenced corpus pack id must exist in the catalog.
      for (const id of tier.corpusPackIds ?? []) {
        expect(
          CORPUS_CATALOG.some((c) => c.id === id),
          `tier ${tier.id}: corpus pack ${id} not in catalog`
        ).toBe(true);
      }
      for (const asset of tierAssets) {
        expect(
          () => assertImmutableSourcePreDownload(asset),
          `tier ${tier.id}: asset ${asset.id} fails pre-network validation`
        ).not.toThrow();
      }
    }
    // The encyclopedia tier specifically includes wiki-vital5 — the exact
    // composition that was bricked by the old guard.
    const encyclopedia = TIERS.find((t) => t.id === "encyclopedia");
    expect(encyclopedia).toBeDefined();
    expect(encyclopedia!.corpusPackIds).toContain("wiki-vital5");
  });

  it("auditoría 2026-10-31 (F5-02): la composición entera de TIERS está fijada", () => {
    // La firma cubre MODEL_CATALOG, no TIERS. Sin esta fijación,
    // quitar un pack de un nivel (N17: nido-esencial fuera de
    // standard) dejaba la firma y toda la suite en verde, y el
    // nivel instalaría sin lo que su descripción promete.
    expect(TIERS.map((t) => [t.id, t.corpusPackIds])).toEqual([
      // Lo que trae la app no se descarga (firstRunPacks.ts y essentials.ts).
      ["standard", []],
      ["encyclopedia", ["wiki-vital5"]],
    ]);
    // Los conjuntos de artículos al azar ni se ofrecen ni se descargan.
    expect(TIERS.flatMap((t) => t.corpusPackIds).filter((id) => RETIRED_CORPUS_PACKS.includes(id))).toEqual([]);
    expect(OFFERED_CORPUS.map((m) => m.id).filter((id) => id.startsWith("corpus-"))).toEqual([]);
    expect(CORPUS_CATALOG.map((m) => m.id)).toEqual(expect.arrayContaining([...RETIRED_CORPUS_PACKS]));
  });

  it("auditoría 2026-10-31 (F5-01): licencias y capabilities fijadas (hoy también dentro de la firma)", () => {
    // Corrección T-09 (P-01 del acta 2026-11-14): este comentario decía
    // que la firma NO cubre license ni capabilities, y ya no es así:
    // por orden del dueño de 2026-10-31, SIGNED_FIELDS (manifestTrust.ts)
    // cubre ambos, y manifestTrust.test.ts lo verifica campo a campo.
    // Esta fijación se queda como segunda red de detección: N12 (una
    // licencia cambiada a MIT) y N13 (roles y plantilla del modelo por
    // defecto) deben fallar aquí aunque la firma pasara.
    const licenses: Record<string, string> = {};
    for (const m of MODEL_CATALOG) licenses[m.id] = m.license;
    expect(licenses).toEqual({
      "phi-3.5-mini-instruct-q4km": "MIT",
      "bge-small-en-v1.5-q8": "MIT",
      "multilingual-e5-small-q8": "MIT",
      // 0.1.125: whisper.cpp (ggerganov/whisper.cpp, licencia MIT en su ficha de Hugging Face).
      "whisper-base": "MIT",
      "whisper-small-q5": "MIT",
      // Parakeet TDT 0.6B v3: CC-BY-4.0, con el nombre de quien lo hizo (ficha de NVIDIA).
      "parakeet-tdt-0.6b-v3-q4_k": "CC-BY-4.0 (NVIDIA)",
      // Voz Kokoro: pesos Kokoro-82M (Apache-2.0) y sus voces.
      "kokoro-82m-fp16": "Apache-2.0",
      "kokoro-voice-es": "Apache-2.0",
      "kokoro-voice-en": "Apache-2.0",
      "kokoro-voice-pt": "Apache-2.0",
      // 0.1.126: fotos (LFM2-VL-450M y su proyector, y el proyector de Gemma 4).
      "lfm2-vl-450m-q4_0": "LFM Open License v1.0",
      "lfm2-vl-450m-mmproj-q8_0": "LFM Open License v1.0",
      "gemma-4-e4b-it-mmproj": "Apache-2.0",
      "qwen2.5-1.5b-instruct-q4km": "Apache-2.0",
      "qwen2.5-0.5b-instruct-q4km": "Apache-2.0",
      "qwen2.5-0.5b-instruct-q5km": "Apache-2.0",
      "qwen3-0.6b-q4km": "Apache-2.0",
      "qwen2.5-7b-instruct-q4km": "Apache-2.0",
      "lfm2.5-8b-a1b-q4km": "LFM Open License v1.0",
      "gemma-4-e4b-it-q4_0": "Apache-2.0",
      // 2026-12-16: Gemma 4 E2B (ficha de ggml-org: apache-2.0).
      "gemma-4-e2b-it-q4_0": "Apache-2.0",
      "lfm3-1.7b-br-q4km": "LFM Open License v1.0",
      "lfm3-1.7b-q4km": "LFM Open License v1.0",
      "hy-mt3-1.8b-q4km": "Apache-2.0",
      "corpus-standard": "CC BY-SA 4.0 (Wikipedia)",
      "corpus-full": "CC BY-SA 4.0 (Wikipedia)",
      "wiki-vital5": "CC BY-SA 4.0 (Wikipedia)",
      "wiki-vital5-e5": "CC BY-SA 4.0 (Wikipedia; compiled by NIDO)",
      "nido-esencial": "CC BY 4.0 (NIDO)",
      "nido-esencial-e5": "CC BY 4.0 (NIDO)",
      "nido-local": "CC BY 4.0 (NIDO)",
      "nido-local-e5": "CC BY 4.0 (NIDO)",
      "nido-ninos": "CC BY 4.0 (NIDO)",
      "nido-ninos-e5": "CC BY 4.0 (NIDO)",
      "nido-crisis": "CC BY 4.0 (NIDO)",
      "nido-crisis-e5": "CC BY 4.0 (NIDO)",
      "nido-sin-servicios": "CC BY 4.0 (NIDO)",
      "nido-sin-servicios-e5": "CC BY 4.0 (NIDO)",
      "nido-hogar": "CC BY 4.0 (NIDO)",
      "nido-hogar-e5": "CC BY 4.0 (NIDO)",
      "nido-desastres": "CC BY 4.0 (NIDO)",
      "nido-desastres-e5": "CC BY 4.0 (NIDO)",
      "nido-campo": "CC BY 4.0 (NIDO)",
      "nido-campo-e5": "CC BY 4.0 (NIDO)",
      "nido-viaje": "CC BY 4.0 (NIDO)",
      "nido-viaje-e5": "CC BY 4.0 (NIDO)",
      // 0.1.150: mapa sin red de Tucson (datos de OpenStreetMap, ODbL).
      "map-san-diego": "ODbL 1.0 (OpenStreetMap contributors)",
      "map-tucson": "ODbL 1.0 (OpenStreetMap contributors)",
      // Mapas de Cuba por regiones (map-packs-v7): datos de OpenStreetMap, ODbL.
      "map-cuba-guanahacabibes": "ODbL 1.0 (OpenStreetMap contributors)",
      "map-cuba-golfo-de-batabano": "ODbL 1.0 (OpenStreetMap contributors)",
      "map-cuba-moa-sagua": "ODbL 1.0 (OpenStreetMap contributors)",
      "map-cuba-granma-costa-sur": "ODbL 1.0 (OpenStreetMap contributors)",
      "map-cuba-cayo-largo-canarreos": "ODbL 1.0 (OpenStreetMap contributors)",
      "map-cuba-pinar-noroeste": "ODbL 1.0 (OpenStreetMap contributors)",
      "map-cuba-golfo-de-guacanayabo": "ODbL 1.0 (OpenStreetMap contributors)",
      "map-cuba-holguin": "ODbL 1.0 (OpenStreetMap contributors)",
      "map-cuba-guantanamo": "ODbL 1.0 (OpenStreetMap contributors)",
      "map-cuba-isla-de-la-juventud": "ODbL 1.0 (OpenStreetMap contributors)",
      "map-cuba-la-habana": "ODbL 1.0 (OpenStreetMap contributors)",
      "map-cuba-pinar-del-rio": "ODbL 1.0 (OpenStreetMap contributors)",
      "map-cuba-matanzas": "ODbL 1.0 (OpenStreetMap contributors)",
      "map-cuba-cienfuegos": "ODbL 1.0 (OpenStreetMap contributors)",
      "map-cuba-villa-clara": "ODbL 1.0 (OpenStreetMap contributors)",
      "map-cuba-sancti-spiritus": "ODbL 1.0 (OpenStreetMap contributors)",
      "map-cuba-ciego-de-avila": "ODbL 1.0 (OpenStreetMap contributors)",
      "map-cuba-camaguey-norte": "ODbL 1.0 (OpenStreetMap contributors)",
      "map-cuba-camaguey-noreste": "ODbL 1.0 (OpenStreetMap contributors)",
      "map-cuba-las-tunas": "ODbL 1.0 (OpenStreetMap contributors)",
      "map-cuba-santiago-y-granma": "ODbL 1.0 (OpenStreetMap contributors)",
      "map-cuba-camaguey-sur": "ODbL 1.0 (OpenStreetMap contributors)",
      // 0.1.161: packs de Cuba (guías SALVORA Cuba de NIDO y Wikipedia Cuba).
      "nido-cuba": "CC BY 4.0 (NIDO)",
      "nido-cuba-e5": "CC BY 4.0 (NIDO)",
      "wiki-cuba": "CC BY-SA 4.0 (Wikipedia)",
      "wiki-cuba-e5": "CC BY-SA 4.0 (Wikipedia)",
      // 0.1.162: la enciclopedia completa de Cuba (texto íntegro).
      "wiki-cuba-completa": "CC BY-SA 4.0 (Wikipedia)",
      "wiki-cuba-completa-e5": "CC BY-SA 4.0 (Wikipedia)",
      // EcuRed Cuba: pack separado de Wikipedia, licencia no comercial.
      "ecured-cuba": "CC BY-NC-SA 3.0 (EcuRed)",
      "ecured-cuba-e5": "CC BY-NC-SA 3.0 (EcuRed)",
      // 0.1.161: complementos de la mascota, dibujados por NIDO.
      "mascot-extras": "CC BY 4.0 (NIDO)",
    });
    // Capabilities enteras de los dos modelos requeridos (el LLM
    // por defecto y el embedding por defecto): roles, plantilla y
    // muestreo deciden el comportamiento del enrutado.
    const requiredCaps: Record<string, unknown> = {};
    for (const m of REQUIRED_MODELS) requiredCaps[m.id] = m.capabilities;
    expect(requiredCaps).toEqual({
      "bge-small-en-v1.5-q8": { roles: ["embedding"] },
      "qwen2.5-1.5b-instruct-q4km": {
        roles: ["fast"],
        usesChatTemplate: true,
        sampling: { topP: 0.8, topK: 20 },
      },
    });
  });
});

describe("gate fail-closed behavior (synthetic contracts)", () => {
  it("mutable HF branch-pointer URL without revision → unpinnedSource (C/F2 preserved)", () => {
    // T-09: el fixture usa un repo FIJADO (bartowski) para que el único
    // defecto sea la revisión ausente; con un repo no fijado la puerta
    // también rechaza, pero con unknownSourceContract (ver
    // downloadSourceGate.test.ts).
    expectGateFailure(
      {
        id: "syn-hf-unpinned",
        sourceUrl:
          "https://huggingface.co/bartowski/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/model.gguf",
      },
      "unpinnedSource"
    );
  });

  it("mutable raw.githubusercontent branch-pointer URL without revision → unpinnedSource", () => {
    expectGateFailure(
      {
        id: "syn-raw-unpinned",
        sourceUrl:
          "https://raw.githubusercontent.com/Nido007-cmyk/Nido/main/assets/corpus.json",
      },
      "unpinnedSource"
    );
  });

  it("unknown host → unknownSourceContract, before any network", () => {
    expectGateFailure(
      { id: "syn-unknown", sourceUrl: "https://cdn.example.net/x.gguf" },
      "unknownSourceContract"
    );
  });

  it("release-asset URL without revision passes — revision is not applicable to published artifacts", () => {
    const gate = assertImmutableSourcePreDownload({
      id: "syn-release-ok",
      kind: "corpus",
      label: "syn",
      filename: "corpus/syn.sqlite",
      sizeBytes: 1024,
      sha256: "0".repeat(64),
      sourceUrl:
        "https://github.com/Nido007-cmyk/Nido/releases/download/v1/data.sqlite",
      license: "test",
      description: "test",
      required: false,
    });
    expect(gate.contract).toBe("github-release-asset");
    expect(gate.fetchUrl).toBe("https://github.com/Nido007-cmyk/Nido/releases/download/v1/data.sqlite");
  });
});

// Estudio de modelos (2026-10-12): sin `arch` declarado, el pre-flight
// de RAM cae al perfil ligero por defecto (112 MiB a 4096) y subestima
// la caché KV de los modelos pesados — 13x en Phi-3.5, 2x en el 7B.
// Estos tests fijan las declaraciones contra las config oficiales y el
// costo KV que el pre-flight debe ver.
describe("correcciones del estudio de modelos: arch y plantillas", () => {
  const byId = (id: string) => MODEL_CATALOG.find((m) => m.id === id);
  it("Phi-3.5-mini: arch MHA real {32,32,96} y plantilla propia en la ruta adaptativa", () => {
    const phi = byId("phi-3.5-mini-instruct-q4km")!;
    expect(phi.arch).toEqual({ nLayer: 32, nKvHeads: 32, headDim: 96 });
    expect(phi.capabilities?.usesChatTemplate).toBe(true);
    expect(phi.capabilities?.roles).toEqual(["general", "reasoning"]);
  });
  it("Qwen2.5-7B: arch {28,4,128} y plantilla ChatML con roles", () => {
    const b7 = byId("qwen2.5-7b-instruct-q4km")!;
    expect(b7.arch).toEqual({ nLayer: 28, nKvHeads: 4, headDim: 128 });
    expect(b7.capabilities?.usesChatTemplate).toBe(true);
  });
  it("Gemma 4 E4B: arch {42,2,320} como cota superior documentada", () => {
    const gemma = byId("gemma-4-e4b-it-q4_0")!;
    expect(gemma.arch).toEqual({ nLayer: 42, nKvHeads: 2, headDim: 320 });
  });
  it("Gemma 4 E2B: arch {35,1,320} como cota superior documentada, como el E4B", () => {
    const e2b = byId("gemma-4-e2b-it-q4_0")!;
    expect(e2b.arch).toEqual({ nLayer: 35, nKvHeads: 1, headDim: 320 });
    // config.json de google/gemma-4-E2B-it: 28 capas de ventana con head
    // dim 256 y 7 globales con 512. La media (307,2) queda por debajo
    // de los 320 declarados: la cota no puede quedarse corta.
    const meanHeadDim = (28 * 256 + 7 * 512) / 35;
    expect(e2b.arch!.headDim).toBeGreaterThanOrEqual(meanHeadDim);
    expect(e2b.capabilities?.roles).toEqual([]);
    expect(e2b.capabilities?.usesChatTemplate).toBeUndefined();
  });
  it("Gemma 4 E2B: fijado al commit de ggml-org, con el tamaño y la huella del LFS de ese commit", () => {
    const e2b = byId("gemma-4-e2b-it-q4_0")!;
    expect(e2b.kind).toBe("llm");
    expect(e2b.required).toBe(false);
    expect(e2b.hidden).toBeUndefined();
    expect(e2b.quant).toBe("Q4_0");
    expect(e2b.sizeBytes).toBe(2_841_481_184);
    expect(e2b.sha256).toBe("8e30dff3ac4c8434c49a7036fa15564bdbb6044e42bf04550bf1a096ad7e6a52");
    expect(e2b.revision).toBe("6938c58e698502037401a5f19f6905f2fb2f7dee");
    expect(e2b.sourceUrl).toBe(
      `https://huggingface.co/ggml-org/gemma-4-E2B-it-GGUF/resolve/${e2b.revision}/gemma-4-E2B-it-Q4_0.gguf`,
    );
    expect(sourceContractOf(e2b.sourceUrl)).toBe("hf-commit");
    expect(isPinnedSourceOrigin(e2b.sourceUrl)).toBe(true);
    // Más ligero que el E4B: es el sentido de la entrada.
    expect(e2b.sizeBytes).toBeLessThan(byId("gemma-4-e4b-it-q4_0")!.sizeBytes);
  });
  it("LFM2.5: tratamiento completo de modelo de razonamiento, sin roles", () => {
    const lfm = byId("lfm2.5-8b-a1b-q4km")!;
    expect(lfm.arch).toEqual({ nLayer: 24, nKvHeads: 8, headDim: 64 });
    expect(lfm.capabilities?.roles).toEqual([]);
    expect(lfm.capabilities?.usesChatTemplate).toBe(true);
    expect(lfm.capabilities?.stripReasoning).toBe(true);
    expect(lfm.capabilities?.minGenerationTokens).toBe(2048);
    expect(lfm.capabilities?.sampling).toEqual({ temperature: 0.2, topK: 80, repeatPenalty: 1.05 });
  });
  it("las recetas oficiales de muestreo están declaradas (capa bajo los presets)", () => {
    for (const id of ["qwen2.5-1.5b-instruct-q4km", "qwen2.5-0.5b-instruct-q4km", "qwen2.5-0.5b-instruct-q5km", "qwen2.5-7b-instruct-q4km", "qwen3-0.6b-q4km"]) {
      expect(byId(id)!.capabilities?.sampling, id).toEqual({ topP: 0.8, topK: 20 });
    }
    expect(byId("gemma-4-e4b-it-q4_0")!.capabilities?.sampling).toEqual({ topP: 0.95, topK: 64 });
    expect(byId("gemma-4-e2b-it-q4_0")!.capabilities?.sampling).toEqual({ topP: 0.95, topK: 64 });
    // Phi-3.5: sin receta declarada — su generation_config no quedó
    // verificada en el estudio; no se inventa.
    expect(byId("phi-3.5-mini-instruct-q4km")!.capabilities?.sampling).toBeUndefined();
  });
});

// Lane Qwen3 (2026-10-12): la entrada de Qwen3-0.6B declara lo que el
// motor necesita para correrlo bien — plantilla de chat propia y el
// interruptor de no-pensar — y sigue fuera de la ruta por defecto.
describe("Qwen3-0.6B en el catálogo", () => {
  const qwen3 = MODEL_CATALOG.find((m) => m.id === "qwen3-0.6b-q4km");
  it("existe como LLM opcional, pineado y con licencia limpia", () => {
    expect(qwen3).toBeDefined();
    expect(qwen3!.kind).toBe("llm");
    expect(qwen3!.required).toBe(false);
    expect(qwen3!.license).toBe("Apache-2.0");
    expect(qwen3!.revision).toBe("50968a4468ef4233ed78cd7c3de230dd1d61a56b");
    expect(qwen3!.sha256).toMatch(/^[0-9a-f]{64}$/);
  });
  it("declara usesChatTemplate + noThink, sin roles de routing, con su perfil de RAM", () => {
    expect(qwen3!.capabilities?.usesChatTemplate).toBe(true);
    expect(qwen3!.capabilities?.noThink).toBe(true);
    expect(qwen3!.capabilities?.roles).toEqual([]);
    expect(qwen3!.arch).toEqual({ nLayer: 28, nKvHeads: 8, headDim: 128 });
    expect(qwen3!.defaultNCtx).toBe(3072);
  });
});
