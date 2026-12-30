/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * SetupWizardScreen — first-run onboarding, Tier 2 visual direction.
 *
 * Frozen baseline: Tier 1.1 + Tier 2 (2026-09-27). Daylight is the primary
 * reference, Night Garden the designed dark theme. Plain language, sentence
 * case, 4pt spacing grid, neutral mascot slot (no mascot art until
 * BASE_MASTER V2 is approved).
 *
 * Functional behavior (downloads, retry/restart escape hatches, foreground
 * resume, indexing, haptics) is unchanged — this lane is visual only.
 * T-005: restartAllDownloads() restarts from zero; it is never called
 * "resume".
 */
import { catalogDescription } from "../models/catalogDescription";
import { catalogName } from "../models/catalogName";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  useWindowDimensions,
  ActivityIndicator,
  AppState,
  StatusBar,
} from "react-native";
import { Pressable } from "./components/Pressable";
import { SafeAreaView } from "react-native-safe-area-context";
import { impact, notification, ImpactFeedbackStyle, NotificationFeedbackType } from "../services/haptics";
import { useTranslation } from "react-i18next";
import { NidoMascot } from "./components/calm/NidoMascot";
import { NidoIcon, type IconName } from "./components/icons/NidoIcon";
import * as FileSystem from "expo-file-system/legacy";
import { getDeviceRamInfo, getDeviceTotalRamBytes } from "ram-monitor";
import { activateKeepAwake, deactivateKeepAwake } from "expo-keep-awake";
import { withStage } from "../utils/stageError";
import {
  TIERS,
  SetupTier,
  MODEL_CATALOG,
  CORPUS_CATALOG,
  CatalogModel,
  totalManifestBytes,
} from "../models/manifest";
import { stepLabelsFit } from "./setupFit";
import { recommendedLlm } from "../models/recommendedModel";
import { defaultLlmForRam, setupLlmChoices, preselectLlmId, contextSpecForModel } from "../models/defaultModel";
import { estimateContextBytes } from "../inference/ramBudget";
import { getActiveModelId, setActiveModelId } from "../models/settings";
import { ModelManager } from "../models/ModelManager";
import {
  startDownload,
  restartDownload,
  getDownloadState,
  subscribeDownloads,
} from "../services/downloadManager";
import { onSeedProgress, seedKnowledgeBaseIfEmpty, SeedProgress } from "../rag/seedCorpus";
import { KeyLossError } from "../privacy/keyManager";
import { embeddingEngine } from "../rag/embed";
import {
  DEFAULT_EMBEDDING_ID,
  defaultEmbeddingIdForLanguage,
  embeddingModelById,
  packIdForEmbedding,
} from "../rag/embeddingSwitch";
import { countChunkVectors, resetEmbeddingsForModel } from "../rag/db";
import { Button, fontFace, radius, space, useKit, type Kit } from "./kit";
import { LanguageSelector } from "./components/LanguageSelector";
import { displayLang, formatInt, type DisplayLang, formatBytes, formatDecimal } from "../utils/safeFormat";
import { errorReason } from "./userFacingError";
import { useReadingGutter } from "./useReadingGutter";

const modelManager = new ModelManager();

interface Props {
  onReady: () => void;
  onSkip?: () => void;
  /**
   * N4: si el indexado falla con KeyLossError (bases cifradas presentes, DEK
   * ausente), no se muestra el "Reintentar" genérico: se delega a la
   * pantalla honesta de recuperación. Opcional para no romper otros usos.
   */
  onKeyLossError?: (e: KeyLossError) => void;
  /**
   * Pulido 2026-12-08: las capas que ya funcionan sin modelo durante la
   * descarga (Emergencia y la biblioteca de guías) viven en App y no
   * montan ChatScreen ni cargan el modelo; el asistente solo las invita
   * desde el paso 3 con estas dos salidas. Opcionales: sin ellas, la
   * tarjeta de invitación no se pinta y queda la barra inferior de App.
   */
  onOpenEmergency?: () => void;
  onOpenLibrary?: () => void;
}

type WizardStep = 1 | 2 | 3 | 4;

/**
 * Hasta dónde había llegado. Salir de la app a mitad de la descarga pasa por la
 * pantalla de bloqueo y vuelve a montar el asistente: enseñaba otra vez «Tu
 * dispositivo», como si se hubiera perdido todo (tablet emulada, 2026-12-22).
 * Solo en memoria: si el sistema cerró la app, seguir descargando se vuelve a
 * preguntar, que puede ser otra red.
 */
let reached: { step: WizardStep; llmId: string | null; tier: SetupTier } | null = null;

interface HardwareScan {
  totalRamBytes: number;
  /** La cifra de la caja (Android 14+); 0 si no la da. */
  advertisedRamBytes: number;
  freeStorageBytes: number;
  scanned: boolean;
}

/** 4 GB total RAM: below this the recommended model may be slow. Heuristic
 *  for the friendly verdict only — not a capability gate. */
const RAM_COMFORT_BYTES = 4 * 1024 * 1024 * 1024;
/** Below 3 GB free the storage verdict turns cautious. */
const STORAGE_COMFORT_BYTES = 3 * 1024 * 1024 * 1024;

/** El tamaño de una descarga, en la unidad que toque: un paquete de 1,8 MiB decía «Unos 0 GiB». */
function formatSize(bytes: number, lang: DisplayLang): string {
  return formatBytes(bytes, lang);
}

/** «Qwen2.5-1.5B-Instruct (Q4_K_M)» → «Qwen2.5 1.5B»: la variante y la cuantización se ven en Ajustes. */
export function plainModelName(label: string): string {
  return label.replace(/\s*\(.*$/, "").replace(/-Instruct$/, "").replace(/-/g, " ");
}

/** Lo que queda, o null si aún no se puede saber: «Unos Estimando… restantes» no es una frase. */
function formatEta(seconds: number | undefined): string | null {
  if (seconds == null || seconds <= 0 || !isFinite(seconds)) return null;
  if (seconds < 60) return `${Math.ceil(seconds)} s`;
  const total = Math.ceil(seconds);
  const m = Math.floor(total / 60);
  // Por encima de diez minutos los segundos son ruido.
  return m >= 10 ? `${m} min` : `${m} min ${total % 60} s`;
}

/** Seconds left at the pace since the screen started watching, or undefined while too early to tell. */
function seedEtaSeconds(p: SeedProgress, start: { at: number; done: number } | null): number | undefined {
  if (!start) return undefined;
  const elapsed = (Date.now() - start.at) / 1000;
  const indexed = p.done - start.done;
  if (elapsed < 3 || indexed < 5) return undefined;
  return ((p.total - p.done) * elapsed) / indexed;
}


/**
 * Tier 2 segmented progress (mockup frame 01): four segments with plain-word
 * labels. The active segment fills with its step progress (download/indexing
 * fraction); completed segments are full, upcoming ones are the line color.
 */
function SegProgress({
  current,
  labels,
  progress,
}: {
  current: number;
  labels: string[];
  progress?: number;
}) {
  const kit = useKit();
  const { width, fontScale } = useWindowDimensions();
  // Con la letra grande, «Dispositivo» se partía por la mitad: entonces solo se
  // escribe el paso en curso, entero, debajo de las cuatro barras.
  const fits = stepLabelsFit({ width, fontSize: Number(kit.text("caption").fontSize), fontScale, labels });
  return (
    <View style={segStyles.wrap}>
      <View style={segStyles.row}>
        {labels.map((label, i) => {
          const done = i < current;
          const active = i === current;
          // Los pasos sin cuenta propia enseñan el suyo a medias: con 0 no se
          // sabía en cuál estabas.
          const fill = done ? 1 : active ? progress ?? 0.5 : 0;
          return (
            <View key={label} style={segStyles.seg} accessible={!fits} accessibilityLabel={fits ? undefined : label}>
              <View style={[segStyles.track, { backgroundColor: kit.c.borderDefault }]}>
                {fill > 0 && (
                  <View
                    style={[
                      segStyles.fill,
                      {
                        width: `${Math.max(fill * 100, 6)}%`,
                        backgroundColor: kit.c.accent,
                      },
                    ]}
                  />
                )}
              </View>
              {fits && (
                <Text
                  style={[
                    segStyles.label,
                    kit.text("caption"),
                    active && fontFace("sans", 700),
                    { color: active ? kit.c.textPrimary : kit.c.textSecondary },
                  ]}
                >
                  {label}
                </Text>
              )}
            </View>
          );
        })}
      </View>
      {!fits && (
        <Text
          importantForAccessibility="no"
          accessibilityElementsHidden
          style={[segStyles.label, kit.text("caption"), fontFace("sans", 700), { color: kit.c.textPrimary }]}
        >
          {labels[current]}
        </Text>
      )}
    </View>
  );
}

const segStyles = StyleSheet.create({
  wrap: {
    gap: space[1],
    paddingHorizontal: space[5],
    paddingTop: space[4],
    paddingBottom: space[2],
  },
  row: {
    flexDirection: "row",
    gap: space[2],
  },
  seg: { flex: 1, gap: 6 },
  track: {
    height: 4,
    borderRadius: radius.pill,
    overflow: "hidden",
  },
  fill: {
    height: 4,
    borderRadius: radius.pill,
  },
  label: {
    textAlign: "center",
  },
});

/** Barra de progreso: pista en el color de línea, relleno de acento (o aviso). */
function Bar({ value, tone }: { value: number; tone?: "accent" | "ok" | "warn" }) {
  const kit = useKit();
  const fillColor = tone === "warn" ? kit.c.warningIcon : kit.c.accent;
  return (
    <View style={[barStyles.track, { backgroundColor: kit.c.borderDefault }]}>
      <View
        style={[
          barStyles.fill,
          { width: `${Math.max(Math.min(value, 1) * 100, 4)}%`, backgroundColor: fillColor },
        ]}
      />
    </View>
  );
}

const barStyles = StyleSheet.create({
  track: {
    height: 8,
    borderRadius: radius.pill,
    overflow: "hidden",
  },
  fill: {
    height: 8,
    borderRadius: radius.pill,
  },
});

/**
 * Insignia del icono de cada tarjeta del paso 1. UI común (2026-12-12): los
 * cuatro dibujos hechos con Views pasan a los iconos del registro.
 */
function IconBadge({ name }: { name: IconName }) {
  const kit = useKit();
  return (
    <View style={[badgeStyles.badge, { backgroundColor: kit.c.accentSoft }]}>
      <NidoIcon name={name} size={22} color={kit.c.accentText} goldColor={kit.c.accentGold} />
    </View>
  );
}

const badgeStyles = StyleSheet.create({
  badge: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
});

/** Marca del veredicto en las tarjetas del aparato: visto o aviso. */
function VerdictMark({ ok }: { ok: boolean }) {
  const kit = useKit();
  return (
    <View
      style={[
        verdictStyles.mark,
        { backgroundColor: ok ? kit.c.accentSoft : kit.c.warningSoft },
      ]}
    >
      <NidoIcon name={ok ? "check" : "warning"} size={14} color={ok ? kit.c.accentText : kit.c.warningText} />
    </View>
  );
}

const verdictStyles = StyleSheet.create({
  mark: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
});

export function SetupWizardScreen({ onReady, onSkip, onKeyLossError, onOpenEmergency, onOpenLibrary }: Props) {
  const kit = useKit();
  const { t, i18n } = useTranslation();
  const lang = displayLang(i18n.language);
  const timeLeft = (seconds: number | undefined): string => {
    const time = formatEta(seconds);
    return time ? t("setupWizard.step3.timeLeft", { time }) : t("setupWizard.step3.timeUnknown");
  };
  // Columna de lectura en tablet (useReadingGutter); 0 en teléfono.
  const readingGutter = useReadingGutter();
  const [step, setStep] = useState<WizardStep>(reached?.step ?? 1);
  const [selectedTier, setSelectedTier] = useState<SetupTier>(reached?.tier ?? "standard");
  // Model picker (2026-10-05): the user chooses which LLM to download in
  // step 2, preselected for their device's RAM. Persisted to settings on
  // download start so ChatScreen's resolveActiveModel honors the choice.
  const [selectedLlmId, setSelectedLlmId] = useState<string | null>(reached?.llmId ?? null);
  useEffect(() => {
    reached = { step, llmId: selectedLlmId, tier: selectedTier };
  }, [step, selectedLlmId, selectedTier]);
  const finish = () => {
    reached = null;
    onReady();
  };
  const [presence, setPresence] = useState<Record<string, boolean>>({});
  const [hardware, setHardware] = useState<HardwareScan>({
    totalRamBytes: 0,
    advertisedRamBytes: 0,
    freeStorageBytes: 0,
    scanned: false,
  });
  const [indexingPhase, setIndexingPhase] = useState<"waiting" | "building" | "ready" | "error">("waiting");
  const [indexingError, setIndexingError] = useState<string | null>(null);
  const [seedProgress, setSeedProgress] = useState<SeedProgress | null>(null);
  // Where the count was when this screen started watching, for a time-left estimate.
  const seedStart = useRef<{ at: number; done: number } | null>(null);

  const styles = useMemo(() => makeStyles(kit), [kit]);

  useEffect(
    () =>
      onSeedProgress((p) => {
        seedStart.current ??= { at: Date.now(), done: p.done };
        setSeedProgress(p);
      }),
    []
  );
  const [, forceRender] = useState(0);

  // Subscribe to live download progress
  useEffect(() => subscribeDownloads(() => forceRender((n) => n + 1)), []);

  // Hardware scan (total RAM + free disk; no free-RAM API exists on the
  // native module, so the Memory card honestly reports the total).
  useEffect(() => {
    (async () => {
      let ram = 0;
      let freeStorage = 0;
      try {
        ram = getDeviceTotalRamBytes();
      } catch {
        ram = 0;
      }
      let advertised = 0;
      try {
        advertised = getDeviceRamInfo()?.advertisedBytes ?? 0;
      } catch {
        // silencio-justificado: sin la cifra de la caja se decide con la usable
      }
      try {
        freeStorage = await FileSystem.getFreeDiskStorageAsync();
      } catch {
        freeStorage = 0;
      }
      setHardware({
        totalRamBytes: ram,
        advertisedRamBytes: advertised,
        freeStorageBytes: freeStorage,
        scanned: true,
      });
      // Preselect the model picker for this device's RAM (owner decision
      // 2026-10-05); the user can still pick the other one in step 2.
      setSelectedLlmId((prev) => prev ?? preselectLlmId(ram));
    })();
  }, []);

  const refreshPresence = useCallback(async () => {
    const statuses = await modelManager.statusAll();
    const presMap = Object.fromEntries(statuses.map((s) => [s.asset.id, s.present]));
    setPresence(presMap);
    return presMap;
  }, []);

  // Search model (0.2.0, docs/design/BUSQUEDA_MULTILINGUE.md): multilingual
  // for Spanish/Portuguese, but only on a fresh knowledge base. A wizard
  // re-run over existing data keeps whatever model is in use; switching
  // that one is Settings → Knowledge base, which rebuilds the vectors.
  const [embeddingChoice, setEmbeddingChoice] = useState<{ id: string; locked: boolean } | null>(null);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const stored = await getActiveModelId("embedding").catch(() => null);
      if (stored && embeddingModelById(stored)) {
        if (!cancelled) setEmbeddingChoice({ id: stored, locked: true });
        return;
      }
      const vectors = await countChunkVectors().catch(() => ({ withVector: 1 }));
      if (!cancelled) setEmbeddingChoice({ id: DEFAULT_EMBEDDING_ID, locked: vectors.withVector > 0 });
    })();
    return () => {
      cancelled = true;
    };
  }, []);
  const setupEmbeddingId =
    embeddingChoice === null
      ? DEFAULT_EMBEDDING_ID
      : embeddingChoice.locked
        ? embeddingChoice.id
        : defaultEmbeddingIdForLanguage(i18n.language);
  const setupEmbedding: CatalogModel =
    embeddingModelById(setupEmbeddingId) ?? MODEL_CATALOG.find((m) => m.kind === "embedding" && m.required)!;

  const activeTierConfig = TIERS.find((t) => t.id === selectedTier) ?? TIERS[0];
  const tierCorpusPackIds = (activeTierConfig.corpusPackIds ?? []).map((id) => packIdForEmbedding(id, setupEmbedding.id));
  // RAM-aware setup set: the required non-LLM assets plus the LLM the user
  // picked in step 2 (preselected for this device's RAM), instead of blindly
  // the catalog's `required` LLM. Falls back to the RAM default before the
  // hardware scan completes.
  const setupLlm: CatalogModel =
    MODEL_CATALOG.find((m) => m.id === selectedLlmId) ?? defaultLlmForRam(hardware.totalRamBytes);
  const setupLlmAssets: CatalogModel[] = [
    ...MODEL_CATALOG.filter((m) => m.required && m.kind !== "llm" && m.kind !== "embedding"),
    setupEmbedding,
    setupLlm,
  ];
  const tierAssets: CatalogModel[] = [
    ...setupLlmAssets,
    ...CORPUS_CATALOG.filter((c) => tierCorpusPackIds.includes(c.id)),
  ];

  const allAssetsPresent = tierAssets.every((m) => presence[m.id]);

  // Una descarga que empezó antes de volver a montar esta pantalla también avisa
  // al terminar: quien la lanzó (`handleStartDownloads`) ya no está.
  const running = tierAssets.filter((m) => getDownloadState(m.id)?.downloading).map((m) => m.id).join();
  useEffect(() => {
    void refreshPresence();
  }, [running, refreshPresence]);

  const handleStartDownloads = useCallback(async () => {
    impact(ImpactFeedbackStyle.Medium);
    // Persist the user's model pick so ChatScreen's resolveActiveModel (and
    // the Settings picker) honor it instead of silently re-defaulting.
    try {
      await setActiveModelId("llm", setupLlm.id);
    } catch {
      // Non-fatal: the download set below is already built from setupLlm.
    }
    // Search model: only chosen here on a fresh knowledge base (no vectors),
    // so stamping it can't invalidate anything. Same order as a switch:
    // stamp, then make it active.
    if (embeddingChoice && !embeddingChoice.locked) {
      try {
        await resetEmbeddingsForModel(setupEmbedding.sha256);
        await setActiveModelId("embedding", setupEmbedding.id);
      } catch {
        // Non-fatal: stays on the default model, which the base accepts.
      }
    }
    setStep(3);
    const presMap = await refreshPresence();

    for (const asset of tierAssets) {
      if (!presMap[asset.id]) {
        // presence is only ever set from an explicit statusAll() scan, not
        // derived from download progress — without re-checking here, a
        // finished 100%-downloaded file never flips to present, and
        // indexing never starts.
        startDownload(asset).finally(() => refreshPresence());
      }
    }
  }, [refreshPresence, tierAssets, embeddingChoice, setupEmbedding]);

  // Downloads done: move on to indexing.
  useEffect(() => {
    if (step === 3 && allAssetsPresent) setStep(4);
  }, [step, allAssetsPresent]);

  // Step 4: seed the knowledge base on the phone. The texts come with their
  // vectors (rag/shippedVectors.ts), so it takes seconds and no model.
  const runIndexing = useCallback(async () => {
    try {
      setIndexingPhase("building");
      setIndexingError(null);
      await withStage("seed-knowledge-base", () => seedKnowledgeBaseIfEmpty());
      setIndexingPhase("ready");
      notification(NotificationFeedbackType.Success);
    } catch (e: unknown) {
      // N4: KeyLossError no es un error reintentable — significa "bases
      // cifradas presentes, DEK ausente". Va a la pantalla honesta de
      // recuperación (archivar y empezar de cero con confirmación explícita)
      // en vez de a un "Reintentar" muerto. Sin handler, se conserva la
      // tarjeta de error genérica (comportamiento previo).
      if (e instanceof KeyLossError && onKeyLossError) {
        onKeyLossError(e);
        return;
      }
      setIndexingError(errorReason(t, e, i18n.language));
      setIndexingPhase("error");
    }
  }, [onKeyLossError, t, i18n]);

  useEffect(() => {
    if (step === 4) {
      runIndexing();
    }
  }, [step, runIndexing]);

  // Compute aggregate download metrics across tier assets
  let totalBytesExpected = 0;
  let totalBytesWritten = 0;
  let maxEta = 0;
  let isAnyDownloading = false;
  let completedCount = 0;
  let currentAssetLabel: string | null = null;
  let currentAssetBytes = 0;
  // Before this, a stalled/failed download just silently reverted to
  // "PENDING" with no way to know why or to retry — the mandatory first-run
  // wizard had no escape hatch at all (see docs/ADAPTIVE_ROUTING.md's
  // timeout/backgrounding findings; downloads had the exact same gap
  // generation timeouts did). failedAssets makes the error visible and
  // retriable instead.
  const failedAssets: { asset: CatalogModel; error: string }[] = [];
  // Meta #3: assets waiting for an automatic retry (transient failure,
  // backoff countdown running). Shown distinctly from final failures so
  // the user sees the app is working on it, not stuck.
  const retryingAssets: { asset: CatalogModel; dl: NonNullable<ReturnType<typeof getDownloadState>> }[] = [];

  for (const asset of tierAssets) {
    const dl = getDownloadState(asset.id);
    totalBytesExpected += asset.sizeBytes;
    if (presence[asset.id]) {
      totalBytesWritten += asset.sizeBytes;
      completedCount++;
    } else if (dl) {
      totalBytesWritten += dl.bytesWritten ?? 0;
      if (dl.autoRetrying) {
        retryingAssets.push({ asset, dl });
      } else if (dl.downloading) {
        isAnyDownloading = true;
        // Assets download concurrently, but on a typical connection only
        // one actually makes visible progress at a time — surfacing which
        // one, plus a "2/3" count, is what stops a finished asset handing
        // off to the next one from reading as the whole thing restarting.
        // Label the asset actually moving bytes, not merely the first one
        // flagged downloading: during the T-005 tablet session the bar
        // showed ~1 GB while labeled with the 36 MB embedding model.
        if ((dl.bytesWritten ?? 0) > currentAssetBytes) {
          currentAssetBytes = dl.bytesWritten ?? 0;
          currentAssetLabel = asset.label;
        }
        if (dl.etaSeconds && dl.etaSeconds > maxEta) maxEta = dl.etaSeconds;
      } else if (dl.error) {
        failedAssets.push({ asset, error: dl.error });
      }
    }
  }

  const retryFailedDownloads = useCallback(() => {
    impact(ImpactFeedbackStyle.Medium);
    for (const { asset } of failedAssets) {
      startDownload(asset).finally(() => refreshPresence());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [failedAssets, refreshPresence]);

  // Manual, unconditional escape hatch — distinct from retryFailedDownloads,
  // which only acts on assets that surfaced an explicit error. A download
  // can also go stuck with NO error at all (module-level download-tracking
  // state surviving a dev Fast Refresh mid-transfer while the actual native
  // task it pointed at is gone, or a real device silently dropping a
  // network task without a callback ever firing) — that state can't be
  // reliably auto-detected from here, so instead of guessing, this button
  // is just always available whenever setup isn't finished, and force-clears
  // + restarts every not-yet-present asset regardless of what the UI
  // currently believes its state is.
  const restartAllDownloads = useCallback(() => {
    impact(ImpactFeedbackStyle.Medium);
    for (const asset of tierAssets) {
      if (!presence[asset.id]) {
        restartDownload(asset).finally(() => refreshPresence());
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tierAssets, presence, refreshPresence]);

  // Auto-resume when the user returns to the app after backgrounding it —
  // expo-file-system pauses (not fails) a download while backgrounded, and
  // ModelManager.downloadCatalogModel's inactivity timeout also pauses
  // rather than cancels, so a "failed" download at this point is really
  // just parked, waiting for the same resumable to be resumed. Without
  // this, the only way to keep the mandatory setup screen moving forward
  // after swapping apps was to notice the error card and tap Retry
  // manually.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active" && failedAssets.length > 0) {
        retryFailedDownloads();
      }
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [failedAssets, retryFailedDownloads]);

  const aggregateProgress =
    totalBytesExpected > 0 ? Math.min(totalBytesWritten / totalBytesExpected, 1) : 0;

  const segLabels = [
    t("setupWizard.steps.device"),
    t("setupWizard.steps.model"),
    t("setupWizard.steps.download"),
    t("setupWizard.steps.ready"),
  ];
  const segIndex = step - 1;
  const segProgress =
    step === 3 ? aggregateProgress : step === 4 && seedProgress && seedProgress.total > 0
      ? Math.min(seedProgress.done / seedProgress.total, 1)
      : undefined;

  const ramOk = hardware.totalRamBytes >= RAM_COMFORT_BYTES;
  const storageOk = hardware.freeStorageBytes >= STORAGE_COMFORT_BYTES;

  const renderStep1 = () => (
    <ScrollView contentContainerStyle={styles.stepContent} showsVerticalScrollIndicator={false}>
      <View style={styles.mascot}>
        <NidoMascot role="welcome" size={120} />
      </View>
      <Text style={[styles.h1, styles.center]}>{t("setupWizard.step1.title")}</Text>
      <Text style={[styles.lead, styles.center]}>{t("setupWizard.step1.subtitle")}</Text>

      {/* Memory */}
      <View style={styles.card}>
        <View style={styles.cardRow}>
          <IconBadge name="memory" />
          <View style={styles.cardTextCol}>
            <Text style={[styles.cardHead]}>{t("setupWizard.step1.memoryTitle")}</Text>
            {hardware.scanned ? (
              <Text style={[styles.cardSub, styles.tabular]}>
                {t("setupWizard.step1.totalOf", { total: formatSize(hardware.totalRamBytes, lang) })}
              </Text>
            ) : (
              <ActivityIndicator size="small" color={kit.c.accent} style={styles.inlineSpinner} />
            )}
          </View>
        </View>
        {hardware.scanned && (
          <>
            <Bar value={hardware.totalRamBytes > 0 ? 1 : 0} tone={ramOk ? "ok" : "warn"} />
            <View style={styles.verdictRow}>
              <VerdictMark ok={ramOk} />
              <Text style={[styles.verdictText]}>
                {t(ramOk ? "setupWizard.step1.memoryOk" : "setupWizard.step1.memoryLow")}
              </Text>
            </View>
          </>
        )}
      </View>

      {/* Storage */}
      <View style={styles.card}>
        <View style={styles.cardRow}>
          <IconBadge name="download" />
          <View style={styles.cardTextCol}>
            <Text style={[styles.cardHead]}>{t("setupWizard.step1.storageTitle")}</Text>
            {hardware.scanned ? (
              <Text style={[styles.cardSub, styles.tabular]}>
                {t("setupWizard.step1.freeOf", { free: formatSize(hardware.freeStorageBytes, lang) })}
              </Text>
            ) : (
              <ActivityIndicator size="small" color={kit.c.accent} style={styles.inlineSpinner} />
            )}
          </View>
        </View>
        {hardware.scanned && (
          <>
            <Bar value={1} tone={storageOk ? "ok" : "warn"} />
            <View style={styles.verdictRow}>
              <VerdictMark ok={storageOk} />
              <Text style={[styles.verdictText]}>
                {t(storageOk ? "setupWizard.step1.storageOk" : "setupWizard.step1.storageLow")}
              </Text>
            </View>
          </>
        )}
      </View>

      {/* Private by design — frozen Tier 2 copy, do not reword. */}
      <View style={styles.card}>
        <View style={styles.cardRow}>
          <IconBadge name="lock" />
          <View style={styles.cardTextCol}>
            <Text style={[styles.cardHead]}>{t("setupWizard.step1.privateTitle")}</Text>
            <Text style={[styles.cardSub]}>{t("setupWizard.step1.privateText")}</Text>
          </View>
        </View>
      </View>

      {/* Language */}
      <View style={styles.card}>
        <View style={styles.cardRow}>
          <IconBadge name="language" />
          <Text style={[styles.cardHead]}>{t("setupWizard.step1.language")}</Text>
        </View>
        <LanguageSelector compact />
      </View>

      <View style={styles.footer}>
        <Button
          label={t("setupWizard.step1.continue")}
          onPress={() => {
            impact(ImpactFeedbackStyle.Light);
            setStep(2);
          }}
          fullWidth
        />
      </View>
    </ScrollView>
  );

  // NIDO UX (2026-10-05, physical device gate): the tier card shows ONLY the
  // tier's EXTRA download (corpus packs). Including the model size here made
  // every tier read "About 0.4 GB to download", looking like a second,
  // separate 0.4 GB download on top of the model card above it.
  const tierDownloadBytes = (corpusPackIds: string[]) =>
    totalManifestBytes(CORPUS_CATALOG.filter((c) => corpusPackIds.includes(c.id)));

  // Model picker (2026-10-05): light vs preferred LLM, preselected for this
  // device's RAM. Honest per-model info: download size + estimated RAM.
  const renderModelPicker = () => {
    // El recomendado no sale marcado: pesa bastante más y eso lo decide la persona.
    const better = hardware.scanned ? recommendedLlm({ totalBytes: hardware.totalRamBytes, advertisedBytes: hardware.advertisedRamBytes }, lang) : null;
    const recommendedId = better?.id ?? (hardware.scanned ? preselectLlmId(hardware.totalRamBytes) : null);
    return (
      <View style={styles.modelSection}>
        <Text style={[styles.sectionTitle]}>{t("setupWizard.step2.modelTitle")}</Text>
        <Text style={[styles.sectionSub]}>{t("setupWizard.step2.modelSubtitle")}</Text>
        {[...setupLlmChoices(), ...(better ? [better] : [])].map((m) => {
          const isSelected = setupLlm.id === m.id;
          const isRecommended = recommendedId !== null && recommendedId === m.id;
          const ramNeeded = formatSize(estimateContextBytes(contextSpecForModel(m, hardware.totalRamBytes)).totalBytes, lang);
          return (
            <Pressable
              key={m.id}
              style={[styles.card, isSelected && styles.tierCardActive]}
              onPress={() => {
                impact(ImpactFeedbackStyle.Light);
                setSelectedLlmId(m.id);
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected: isSelected }}
            >
              <View style={styles.tierHeader}>
                <View style={styles.tierTitleRow}>
                  <Text style={[styles.tierName]}>{plainModelName(m.label)}</Text>
                  {isRecommended && (
                    <View style={styles.recommendedPill}>
                      <Text style={[styles.recommendedText]}>
                        {t("setupWizard.step2.modelRecommendedForDevice")}
                      </Text>
                    </View>
                  )}
                </View>
                <View style={[styles.radio, isSelected && styles.radioActive]}>
                  {isSelected && <View style={styles.radioDot} />}
                </View>
              </View>
              <Text style={[styles.tierDesc]}>
                {better?.id === m.id ? t("recommendedModel.why") : catalogDescription(t, m)}
              </Text>
              <Text style={[styles.tierSize, styles.tabular]}>
                {t("setupWizard.step2.downloadSize", { size: formatSize(m.sizeBytes, lang) })}
                {" · "}
                {t("setupWizard.step2.modelRam", { ram: ramNeeded })}
              </Text>
            </Pressable>
          );
        })}
      </View>
    );
  };

  // La lista no cabe en ninguna pantalla: los botones van fuera de ella, para
  // que «Empezar la descarga» se vea siempre (en una tablet quedaba debajo).
  const renderStep2 = () => (
    <View style={styles.stepFill}>
    <ScrollView contentContainerStyle={styles.stepContent} showsVerticalScrollIndicator={false}>
      <Text style={[styles.h1]}>{t("setupWizard.step2.title")}</Text>
      <Text style={[styles.lead]}>{t("setupWizard.step2.subtitle")}</Text>

      {renderModelPicker()}

      {/* Sin su título, los dos grupos parecían una sola lista con dos
          marcadas. */}
      <View>
        <Text style={[styles.sectionTitle]}>{t("setupWizard.step2.knowledgeTitle")}</Text>
        <Text style={[styles.sectionSub]}>{t("setupWizard.step2.knowledgeSubtitle")}</Text>
      </View>
      {TIERS.map((tier) => {
        const isSelected = selectedTier === tier.id;
        return (
          <Pressable
            key={tier.id}
            style={[styles.card, isSelected && styles.tierCardActive]}
            onPress={() => {
              impact(ImpactFeedbackStyle.Light);
              setSelectedTier(tier.id);
            }}
            accessibilityRole="radio"
            accessibilityState={{ selected: isSelected }}
          >
            <View style={styles.tierHeader}>
              <View style={styles.tierTitleRow}>
                <Text style={[styles.tierName]}>{t(`setupWizard.step2.tierName.${tier.id}`, { defaultValue: tier.label })}</Text>
                {tier.id === "standard" && (
                  <View style={styles.recommendedPill}>
                    <Text style={[styles.recommendedText]}>
                      {t("setupWizard.step2.recommended")}
                    </Text>
                  </View>
                )}
              </View>
              <View style={[styles.radio, isSelected && styles.radioActive]}>
                {isSelected && <View style={styles.radioDot} />}
              </View>
            </View>
            <Text style={[styles.tierDesc]}>{catalogDescription(t, tier)}</Text>
            {tierDownloadBytes(tier.corpusPackIds ?? []) > 0 && (
              <Text style={[styles.tierSize, styles.tabular]}>
                {t("setupWizard.step2.downloadSize", {
                  size: formatSize(tierDownloadBytes(tier.corpusPackIds ?? []), lang),
                })}
              </Text>
            )}
          </Pressable>
        );
      })}

    </ScrollView>
      <View style={styles.footerRow}>
        <Button label={t("setupWizard.step2.back")} onPress={() => setStep(1)} variant="tertiary" />
        <Button
          label={t("setupWizard.step2.startDownload")}
          onPress={handleStartDownloads}
          icon="download"
          style={styles.footerRowPrimary}
        />
      </View>
    </View>
  );

  const renderStep3 = () => (
    <ScrollView contentContainerStyle={styles.stepContent} showsVerticalScrollIndicator={false}>
      <Text style={[styles.h1]}>{t("setupWizard.step3.title")}</Text>
      <Text style={[styles.lead]}>{t("setupWizard.step3.subtitle")}</Text>

      {!allAssetsPresent && (
        <View style={styles.card}>
          <Bar value={aggregateProgress} tone="accent" />
          <View style={styles.progressGap} />
          <Text style={[styles.statusLine, styles.tabular]}>
            {t("setupWizard.step3.downloading", {
              // Dos decimales: con uno, el final decía «1 GiB de 1 GiB» un buen rato.
              done: formatBytes(totalBytesWritten, lang, 2),
              total: formatBytes(totalBytesExpected, lang, 2),
            })}
          </Text>
          <Text style={[styles.statusSub, styles.tabular]}>
            {isAnyDownloading
              ? `${timeLeft(maxEta)} · ${t("setupWizard.step3.assetCounter", {
                  current: Math.min(completedCount + 1, tierAssets.length),
                  total: tierAssets.length,
                })}`
              : t("setupWizard.step3.assetCounter", {
                  current: completedCount,
                  total: tierAssets.length,
                })}
          </Text>
        </View>
      )}

      {retryingAssets.length > 0 && (
        <View style={styles.noteCard}>
          {retryingAssets.map(({ asset, dl }) => (
            <Text key={asset.id} style={[styles.noteText]}>
              {t("setupWizard.step3.autoRetrying", {
                seconds: dl.nextRetryInSeconds ?? 0,
                attempt: dl.retryAttempt ?? 1,
                max: dl.maxAutoRetries ?? 3,
              })}
            </Text>
          ))}
        </View>
      )}

      {failedAssets.length > 0 && (
        <View style={styles.errorCard}>
          <View style={styles.errorHead}>
            <NidoIcon name="error" size={20} color={kit.c.dangerText} />
            <Text style={[styles.errorTitle]}>{t("setupWizard.step3.errorTitle")}</Text>
          </View>
          <Text style={[styles.errorText]}>{t("setupWizard.step3.errorText")}</Text>
          {/* GAP-4 fix: mostrar qué asset falló y por qué (el dato ya existía, no se renderizaba) */}
          {failedAssets.map(({ asset, error }) => (
            <View key={asset.id} style={styles.failedAssetRow}>
              <Text style={[styles.failedAssetLabel]}>{catalogName(t, asset)}</Text>
              <Text style={[styles.failedAssetError]}>
                {error}
              </Text>
            </View>
          ))}
          <Button label={t("setupWizard.step3.tryAgain")} onPress={retryFailedDownloads} icon="refresh" fullWidth />
        </View>
      )}

      {/* Pulido 2026-12-08: la invitación explícita. Emergencia y las
          guías ya funcionan sin el modelo desde la 0.1.95, pero hasta
          aquí solo se ofrecían desde la barra inferior de App; el paso
          de la descarga no lo decía. La tarjeta no añade capacidad:
          abre las mismas capas de App y la descarga sigue. */}
      {(onOpenEmergency || onOpenLibrary) && (
        <View style={styles.card}>
          <Text style={[styles.cardHead]}>{t("setupWizard.step3.whileYouWaitTitle")}</Text>
          <Text style={[styles.cardSub]}>{t("setupWizard.step3.whileYouWaitText")}</Text>
          {onOpenEmergency && (
            <Button
              label={t("emergency.title")}
              onPress={onOpenEmergency}
              variant="danger"
              icon="emergency"
              testID="setup-step3-open-emergency"
              fullWidth
            />
          )}
          {onOpenLibrary && (
            <Button
              label={t("guideLibrary.open")}
              onPress={onOpenLibrary}
              variant="secondary"
              icon="library"
              testID="setup-step3-open-library"
              fullWidth
            />
          )}
        </View>
      )}

      <View style={styles.noteCard}>
        <Text style={[styles.noteText]}>{t("setupWizard.step3.keepOpen")}</Text>
      </View>

      {!allAssetsPresent && (
        <Button label={t("setupWizard.step3.restartStuck")} onPress={restartAllDownloads} variant="tertiary" icon="refresh" />
      )}
    </ScrollView>
  );

  const renderStep4 = () => {
    if (indexingPhase === "ready") {
      // Tier 2 frame 11 — the ready celebration. Frozen copy, do not reword.
      return (
        <ScrollView contentContainerStyle={[styles.stepContent, styles.readyContent]} showsVerticalScrollIndicator={false}>
          <View style={styles.mascot}>
            <NidoMascot role="success" size={140} />
          </View>
          <Text style={[styles.h1, styles.center]}>{t("setupWizard.step4.readyTitle")}</Text>
          <Text style={[styles.lead, styles.center]}>{t("setupWizard.step4.readyText")}</Text>
          <View style={styles.footer}>
            <Button
              label={t("setupWizard.step4.startChatting")}
              onPress={() => {
                notification(NotificationFeedbackType.Success);
                finish();
              }}
              icon="chat"
              fullWidth
            />
          </View>
        </ScrollView>
      );
    }
    return (
      <ScrollView contentContainerStyle={styles.stepContent} showsVerticalScrollIndicator={false}>
        <Text style={[styles.h1]}>{t("setupWizard.step4.settingUp")}</Text>
        {indexingPhase === "error" ? (
          <View style={styles.errorCard}>
            <View style={styles.errorHead}>
            <NidoIcon name="error" size={20} color={kit.c.dangerText} />
            <Text style={[styles.errorTitle]}>{t("setupWizard.step3.errorTitle")}</Text>
          </View>
            <Text style={[styles.errorText]}>
              {t("setupWizard.step4.setupError", { error: indexingError ?? "" })}
            </Text>
            <Button
              label={t("setupWizard.step3.tryAgain")}
              onPress={() => {
                impact(ImpactFeedbackStyle.Medium);
                runIndexing();
              }}
              icon="refresh"
              fullWidth
            />
            <Button
              label={t("setupWizard.step4.continueAnyway")}
              onPress={() => {
                notification(NotificationFeedbackType.Success);
                finish();
              }}
              variant="tertiary"
            />
          </View>
        ) : (
          <View style={styles.card}>
            <View style={styles.indexingRow}>
              <ActivityIndicator size="small" color={kit.c.accent} />
              <Text style={[styles.statusLine, styles.tabular]}>
                {seedProgress && seedProgress.total > 0
                  ? t("setupWizard.step4.counter", {
                      done: formatInt(seedProgress.done, displayLang(i18n.language)),
                      total: formatInt(seedProgress.total, displayLang(i18n.language)),
                    })
                  : t("setupWizard.calculating")}
              </Text>
            </View>
            <View style={styles.progressGap} />
            <Bar
              value={
                seedProgress && seedProgress.total > 0
                  ? seedProgress.done / seedProgress.total
                  : 0
              }
              tone="accent"
            />
            {seedProgress && seedProgress.total > 0 && (
              <Text style={[styles.statusSub, styles.tabular]}>
                {timeLeft(seedEtaSeconds(seedProgress, seedStart.current))}
              </Text>
            )}
          </View>
        )}
        <View style={styles.noteCard}>
          <Text style={[styles.noteText]}>{t("setupWizard.step3.keepOpen")}</Text>
        </View>
      </ScrollView>
    );
  };

  // DOWNLOAD-KEEP-AWAKE 2026-10-07: mantener la pantalla encendida mientras
  // hay descargas activas. Sin esto, Android Doze corta la red al apagarse
  // la pantalla y la descarga se congela hasta reabrir la app. expo-keep-awake
  // evita que Doze se active (requiere pantalla encendida).
  useEffect(() => {
    if (isAnyDownloading) {
      activateKeepAwake("nido-model-download");
    } else {
      deactivateKeepAwake("nido-model-download");
    }
    // Limpiar al desmontar.
    return () => {
      deactivateKeepAwake("nido-model-download");
    };
  }, [isAnyDownloading]);

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: kit.c.bgPage, paddingHorizontal: readingGutter }]} edges={["top", "bottom"]}>
      <StatusBar
        barStyle={kit.dark ? "light-content" : "dark-content"}
        backgroundColor={kit.c.bgPage}
      />
      <SegProgress current={segIndex} labels={segLabels} progress={segProgress} />
      {step === 1 && renderStep1()}
      {step === 2 && renderStep2()}
      {step === 3 && renderStep3()}
      {step === 4 && renderStep4()}
    </SafeAreaView>
  );
}

/** UI común: márgenes de 20, radios del kit, letra del kit, botones de 48. */
function makeStyles(kit: Kit) {
  const c = kit.c;
  const strong = { ...kit.text("bodyLg"), ...fontFace("sans", 700) };
  return StyleSheet.create({
    root: {
      flex: 1,
    },
    stepFill: {
      flex: 1,
    },
    stepContent: {
      paddingHorizontal: space[5],
      paddingTop: space[4],
      paddingBottom: space[8],
      gap: space[4],
    },
    readyContent: {
      flexGrow: 1,
      justifyContent: "center",
    },
    h1: {
      ...kit.text("display"),
      color: c.textPrimary,
      marginTop: space[2],
    },
    lead: {
      ...kit.text("bodyLg"),
      color: c.textSecondary,
      marginTop: -space[2],
      marginBottom: space[1],
    },
    modelSection: {
      gap: space[4],
      marginTop: space[1],
    },
    sectionTitle: {
      ...strong,
      color: c.textPrimary,
    },
    sectionSub: {
      ...kit.text("body"),
      color: c.textSecondary,
      marginTop: -space[2],
    },
    mascot: { alignItems: "center" },
    center: {
      textAlign: "center",
    },
    tabular: {
      fontVariant: ["tabular-nums"],
    },
    card: {
      backgroundColor: c.cardBg,
      borderWidth: 1,
      borderColor: c.cardBorder,
      borderRadius: radius.lg,
      padding: space[4],
      gap: space[4],
    },
    cardRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: space[4],
    },
    cardTextCol: {
      flex: 1,
      gap: space[1],
    },
    cardHead: {
      ...strong,
      color: c.textPrimary,
    },
    cardSub: {
      ...kit.text("body"),
      color: c.textSecondary,
    },
    inlineSpinner: {
      alignSelf: "flex-start",
      marginTop: space[1],
    },
    verdictRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: space[2],
    },
    verdictText: {
      ...kit.text("body"),
      color: c.textSecondary,
      flex: 1,
    },
    tierCardActive: {
      borderWidth: 2,
      borderColor: c.accent,
      backgroundColor: c.accentSoft,
    },
    tierHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: space[4],
    },
    tierTitleRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: space[2],
      flex: 1,
      flexWrap: "wrap",
    },
    tierName: {
      ...strong,
      color: c.textPrimary,
      flexShrink: 1,
    },
    recommendedPill: {
      backgroundColor: c.bgSurface,
      borderWidth: 1,
      borderColor: c.accent,
      // No «pill»: en dos líneas, con la letra grande, la curva cortaba el texto.
      borderRadius: radius.md,
      paddingHorizontal: space[2],
      paddingVertical: 2,
    },
    recommendedText: {
      ...kit.text("caption"),
      ...fontFace("sans", 700),
      color: c.accentText,
    },
    radio: {
      width: 26,
      height: 26,
      borderRadius: 13,
      borderWidth: 2,
      borderColor: c.fieldBorder,
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
    },
    radioActive: {
      borderColor: c.accent,
    },
    radioDot: {
      width: 13,
      height: 13,
      borderRadius: 7,
      backgroundColor: c.accent,
    },
    tierDesc: {
      ...kit.text("body"),
      color: c.textSecondary,
    },
    tierSize: {
      ...kit.text("caption"),
      color: c.textSecondary,
    },
    progressGap: {
      height: space[1],
    },
    indexingRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: space[2],
    },
    // Auditoría UI (2026-12-15): texto junto a un icono en fila; sin encogerse, al envolver se salía por la derecha.
    statusLine: {
      flexShrink: 1,
      ...strong,
      color: c.textPrimary,
    },
    statusSub: {
      ...kit.text("body"),
      color: c.textSecondary,
      marginTop: space[1],
    },
    noteCard: {
      backgroundColor: c.bgRaised,
      borderRadius: radius.lg,
      padding: space[4],
    },
    noteText: {
      ...kit.text("body"),
      color: c.textSecondary,
    },
    errorCard: {
      backgroundColor: c.dangerSoft,
      borderWidth: 1,
      borderColor: c.danger,
      borderRadius: radius.md,
      padding: space[4],
      gap: space[4],
    },
    errorHead: {
      flexDirection: "row",
      alignItems: "center",
      gap: space[2],
    },
    errorTitle: {
      ...strong,
      color: c.dangerText,
      flexShrink: 1,
    },
    errorText: {
      ...kit.text("body"),
      color: c.textPrimary,
    },
    failedAssetRow: {
      backgroundColor: c.bgSurface,
      borderRadius: radius.sm,
      padding: space[2],
      gap: 2,
    },
    failedAssetLabel: {
      ...kit.text("body"),
      ...fontFace("sans", 600),
      color: c.textPrimary,
    },
    failedAssetError: {
      ...kit.text("caption"),
      color: c.textSecondary,
    },
    footer: {
      marginTop: space[2],
      gap: space[2],
    },
    footerRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: space[2],
      paddingHorizontal: space[5],
      paddingVertical: space[3],
      borderTopWidth: 1,
      borderTopColor: c.borderDefault,
    },
    footerRowPrimary: {
      flex: 1,
    },
  });
}
