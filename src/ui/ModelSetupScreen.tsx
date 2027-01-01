/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { discardPickedFiles } from "../services/pickedFileCleanup";
import { errorReason } from "./userFacingError";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { View, Text, StyleSheet, FlatList, ScrollView, Modal, ActivityIndicator, BackHandler } from "react-native";
import { Alert } from "./kit/alert";
import { ListRow } from "./kit/ListRow";
import { Pressable } from "./components/Pressable";
import { PrivateTextInput as TextInput } from "./components/PrivateTextInput";
import { impact, notification, ImpactFeedbackStyle, NotificationFeedbackType, setHapticsEnabledCache } from "../services/haptics";
import { displayLang, formatDecimal } from "../utils/safeFormat";
import { useTranslation } from "react-i18next";
import { MascotCard } from "./MascotCard";
import { MODEL_CATALOG, CatalogModel, AssetKind, OFFERED_CORPUS, htpAcceleratesQuant, isListedModel } from "../models/manifest";
import type { ModelBenchReport } from "../inference/modelBench";
import type { ThreadTrial } from "../inference/threadTuning";
import { defaultLlmForDevice } from "../models/defaultModel";
import { llamaEngine, BenchUnavailableError } from "../inference/LlamaEngine";
import { ModelManager } from "../models/ModelManager";
import { getInstallRecord } from "../models/installState";
import { installNoticeFor } from "../models/installNotice";
import { formatBytes } from "../models/downloadErrors";
import { getActiveModelId, setActiveModelId, getHapticsEnabled, setHapticsEnabled } from "../models/settings";
import { seedKnowledgeBaseIfEmpty } from "../rag/seedCorpus";
import { DbLifecycleEndedError } from "../security/secureDatabase";
import type { KeyLossError } from "../privacy/keyManager";
import { closePack, prepareVectorIndexes } from "../rag/packs";
import { deletePackIndexes } from "../rag/vectorIndex";
import {
  startDownload,
  discardPartialDownload,
  deleteDownloadedModel,
  getDownloadState,
  isDownloading,
  subscribeDownloads,
} from "../services/downloadManager";
import { resetAllAppData, wipeInterrupted } from "../services/appReset";
import { relaunchApp } from "../services/launchActions";
import { CatalogItemCard, CatalogRowState } from "./CatalogItemCard";
import { modelSpeedSummaries, type ModelSpeedSummary } from "../inference/telemetry";
import { CorpusSettingsTab } from "./CorpusSettingsTab";
import { PersonalitySettings } from "./PersonalitySettings";
import { UsageStatsContent } from "./UsageStatsContent";
import { VoiceSettings } from "./VoiceSettings";
import { kokoroEngine, kokoroLangFor, kokoroModelAsset, kokoroVoiceAsset, kokoroVoiceAssets } from "../voice/kokoro/engine";
import { MemorySettings } from "./MemorySettings";
import { AccordionSection } from "./AccordionSection";
import { SettingsGroup } from "./SettingsGroup";
import { HardwareProtectionCard } from "./HardwareProtectionCard";
import { BackupKeyModal } from "./BackupKeyModal";
import { useMemoryExport } from "./MemoryExportCard";
import { NidoIcon } from "./components/icons/NidoIcon";
import { catalogName } from "../models/catalogName";
import { SetupWizardScreen } from "./SetupWizardScreen";
import { ThemeSelector } from "./components/ThemeSelector";
import { LanguageSelector } from "./components/LanguageSelector";
import { Toast } from "./Toast";
import { useTheme } from "./theme";
import { kitColors } from "./kit/colors";
import type { Colors } from "./theme/colors";
import type { Typography } from "./theme/typography";
import { makeSurfaces } from "./theme/surfaces";
import { calmSpacing, calmRadii, calmShadows } from "./theme/calm";
import { backupErrorText, invalidBackupText } from "./backupErrorText";
import { ExactAlarmCard } from "./ExactAlarmCard";
import { VersionNoticeCard } from "./VersionNoticeCard";
import { checkLatestVersion } from "../services/versionNotice";
import { HandyCard } from "./HandyCard";
import { DailySummaryCard } from "./DailySummaryCard";
import { SecurityStatusCard } from "./SecurityStatusCard";
import { NetworkAuditCard } from "./NetworkAuditCard";
import { AgentPermissionsCard } from "./AgentPermissionsCard";
import { AGENT_SWITCHES, agentToolLabel } from "./agentToolLabels";
import { SkillsCard } from "./SkillsCard";
import { ScheduledTasksCard } from "./ScheduledTasksCard";
import { CrashReportCard } from "./CrashReportCard";
import { BackupScreen } from "./BackupScreen";
import { matchesSearch } from "./navigation/search";
import { useSecureScreen } from "./useSecureScreen";
import { fontFamilies } from "./theme/typography";
import { scaledFont } from "./theme/scaledFont";
import { pickFiles } from "../utils/systemDialogs";

const modelManager = new ModelManager();

type BackupAction = "create" | "share" | "save" | "restore";
/** Los botones de «Respaldo y recuperación», en su orden. */
const BACKUP_ACTIONS: { id: BackupAction; label: string }[] = [
  { id: "create", label: "backup.createButton" },
  { id: "share", label: "backup.shareButton" },
  { id: "save", label: "backup.saveToDownloads" },
  { id: "restore", label: "backup.restoreButton" },
];
const BACKUP_FAILED = {
  create: "backup.createFailed",
  save: "backup.saveFailed",
  restore: "backup.restoreFailed",
} as const;
const LLM_EMBEDDING_KINDS: AssetKind[] = ["llm", "embedding"];
/** Los modelos hechos para traducir que ofrece el catálogo (ninguno hasta que la casa firme el suyo). */
const TRANSLATORS = MODEL_CATALOG.filter((m) => m.kind === "translator");

// VEL-5 (0.1.110, acto 3): las dos mitades de la letra honesta de la
// opción de NPU, calculadas del DATO del catálogo (su campo quant),
// nunca escritas a mano: qué modelos de conversación acelera el HTP
// de verdad y cuáles no, con su nombre comercial.
const NPU_ACCELERATED_LABELS = MODEL_CATALOG.filter((m) => m.kind === "llm" && htpAcceleratesQuant(m.quant))
  .map((m) => m.label)
  .join(", ");
const NPU_SKIPPED_LABELS = MODEL_CATALOG.filter((m) => m.kind === "llm" && !htpAcceleratesQuant(m.quant))
  .map((m) => m.label)
  .join(", ");

type Props =
  | {
      mode: "required";
      onReady: () => void;
      onKeyLossError?: (e: KeyLossError) => void;
      /** Pulido 2026-12-08: se reenvían al asistente; abren las capas sin modelo de App. */
      onOpenEmergency?: () => void;
      onOpenLibrary?: () => void;
    }
  | OptionalProps;

/** 0.1.55: Settings also opens Mi memoria, the execution telemetry and About. */
type OptionalProps = {
  mode: "optional";
  onRelaunchWizard?: () => void;
  onOpenGuide?: () => void;
  /** 0.1.86: abre el lector de guías desde Ajustes > Biblioteca. */
  onOpenLibrary?: () => void;
  /** La sección de conocimiento va dentro de la pestaña Biblioteca, que ya tiene las guías y los documentos al lado. */
  inLibrary?: boolean;
  onOpenMemory?: () => void;
  onOpenTelemetry?: () => void;
  onOpenAbout?: () => void;
  onOpenMascot?: () => void;
  /** 0.1.55: only the knowledge packs (the Library tab embeds them). */
  section?: "knowledge";
  /** Abre Ajustes con esta búsqueda ya hecha: lleva directo a lo que falta. */
  initialQuery?: string;
};

/**
 * ModelSetupScreen handles two operational modes:
 * - "required": First-run onboarding flow using SetupWizardScreen (Hardware Diagnostics ➔ Model Tier ➔ Local Indexing).
 * - "optional": Field Settings dashboard (Tone, Model Catalog, Offline Knowledge Base, Telemetry, and Danger Zone).
 */
export function ModelSetupScreen(props: Props) {
  const { colors, typography } = useTheme();
  const kc = kitColors(colors.id);
  const styles = useMemo(() => getStyles(colors, typography), [colors, typography]);
  const { t, i18n } = useTranslation();
  const lang = displayLang(i18n.language);
  // Final audit (0.1.16): backup errors in the app language (they used to
  // reach the user as backup.ts's Spanish message).
  // Auditoría completa 2026-10-31 (F9-03): la función vive ahora en
  // ./backupErrorText, compartida con BackupScreen, y el error sin
  // código ya no enseña el mensaje interno crudo: enseña el genérico
  // localizado de la operación.
  const requiredMode = props.mode === "required";
  const [presence, setPresence] = useState<Record<string, boolean>>({});
  const [outdatedIds, setOutdatedIds] = useState<Record<string, boolean>>({});
  // 0.1.90 (familia 3): el motivo durable por tarjeta (installNoticeFor).
  const [noticeById, setNoticeById] = useState<Record<string, string>>({});
  // 0.1.92: bytes de una descarga en pausa que siguen en el disco.
  const [partialById, setPartialById] = useState<Record<string, number>>({});
  const [activeIds, setActiveIds] = useState<Partial<Record<AssetKind, string>>>({});
  // G-1 (partida del móvil): los resúmenes de velocidad medida por
  // modelo (nombre base del fichero → resumen), leídos de la
  // telemetría persistida en cada refresco: es cuando una generación
  // nueva puede haber movido la mediana.
  const [speedByModel, setSpeedByModel] = useState<Record<string, ModelSpeedSummary>>({});
  const [provenByModel, setProvenByModel] = useState<Record<string, number>>({});
  const [crashSafety, setCrashSafety] = useState(1);
  // 0.1.108: la carga residente REAL (del motor: contexto cargado y
  // perfil aceptado) para que la tarjeta del activo aplique el
  // crédito liberable de la carga. Se relee en cada render de la
  // pantalla: refreshStatus ya la vuelve a pintar tras cada carga o
  // descarga, que es cuando este dato cambia.
  // Tanda too-heavy (0.1.115): el crédito dejó de ser solo de la
  // tarjeta del residente. La carga real lo aplica en cualquier
  // sustitución, así que la carga residente se calcula UNA vez aquí
  // (con su entrada del catálogo, que es lo que el crédito estima) y
  // se pasa a todas las tarjetas: cada una se juzga contra la carga
  // que ocurriría al usarla. Si el motor no declara residente (o su
  // filename no casa con el catálogo), no hay crédito para nadie y
  // la activa se queda con su suelo canónico.
  const residentInfo = llamaEngine.getModelInfo();
  const residentCatalogEntry = residentInfo
    ? MODEL_CATALOG.find((m) => m.filename === residentInfo.filename)
    : undefined;
  const residentLoad =
    residentInfo && residentCatalogEntry
      ? { model: residentCatalogEntry, nCtx: residentInfo.nCtx, memoryProfile: residentInfo.memoryProfile }
      : null;
  const [toast, setToast] = useState<string | null>(null);
  const [dangerModalVisible, setDangerModalVisible] = useState(false);
  // A1: restaurar un respaldo hecho con otra clave (otro teléfono o antes
  // de rotar). El usuario escribe la clave que guardó al crear el respaldo.
  // 2026-10-12: la tarjeta de respaldo muestra la clave en el modal
  // copiable compartido (antes una alerta del sistema no copiable) y
  // recuerda el último backup creado para «Guardar en una carpeta».
  const [backupKeyModal, setBackupKeyModal] = useState<{ dek: string; dest: string } | null>(null);
  // 2026-12-05: exportar/importar la memoria cifrada (la capa de la
  // clave se monta en la raíz, como BackupKeyModal).
  const memoryExport = useMemoryExport();
  const [lastBackupPath, setLastBackupPath] = useState<string | null>(null);
  const [restoreKeyVisible, setRestoreKeyVisible] = useState(false);
  const [restoreKeyText, setRestoreKeyText] = useState("");
  const [restoreKeyBusy, setRestoreKeyBusy] = useState(false);
  const [backupBusy, setBackupBusy] = useState<BackupAction | null>(null);
  // 0.1.32: la capa de «restaurar con clave» ya no es un <Modal>: Atrás la
  // cierra (antes lo hacía onRequestClose del Modal).
  useEffect(() => {
    if (!restoreKeyVisible) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setRestoreKeyVisible(false);
      setRestoreKeyText("");
      return true;
    });
    return () => sub.remove();
  }, [restoreKeyVisible]);

  /** El archivo elegido, o null: no se eligió ninguno, o el selector no se abrió (y se dice). */
  const pickBackup = async (): Promise<string | null> => {
    try {
      const result = await pickFiles({ type: "*/*", copyToCacheDirectory: true });
      return result.canceled ? null : result.assets[0].uri;
    } catch {
      Alert.alert(t("backup.errorTitle"), t("backup.pickerFailed"));
      return null;
    }
  };

  /** Restaurar reemplaza todo: se pregunta siempre, en las dos formas de hacerlo. */
  const confirmRestore = (body: string) =>
    new Promise<boolean>((resolve) =>
      Alert.alert(
        t("backup.restoreTitle"),
        body,
        [
          { text: t("backup.cancel"), style: "cancel", onPress: () => resolve(false) },
          { text: t("backup.restoreConfirmButton"), style: "destructive", onPress: () => resolve(true) },
        ],
        { cancelable: true, onDismiss: () => resolve(false) },
      ),
    );

  /** Restaurado: solo falta abrir NIDO de nuevo, y se hace desde el mismo aviso. */
  const tellRestored = (note: string | null) =>
    Alert.alert(
      t("backup.restoreDoneTitle"),
      note ? `${t("backup.restoreDoneBody")}\n\n${note}` : t("backup.restoreDoneBody"),
      [
        {
          text: t("backup.restartNow"),
          onPress: () =>
            void relaunchApp().then((ok) => {
              if (!ok) setToast(t("backup.restartByHand"));
            }),
        },
      ],
      { cancelable: false },
    );

  const createBackupNow = async () => {
    const { createBackupFile } = await import("./backupShare");
    const { path, key, noLock } = await createBackupFile(t("backup.createButton"));
    setLastBackupPath(path);
    // m-65: sin bloqueo de pantalla el respaldo se crea igual, pero la clave
    // no sale (key es null) y se dice qué hace falta para verla.
    if (noLock || key === null) {
      Alert.alert(t("backup.keyNeedsLockTitle"), t("backup.keyNeedsLockBody"), [{ text: t("backup.understood") }], { cancelable: false });
    } else {
      // La clave va en el modal copiable: el texto de una alerta no se copia.
      setBackupKeyModal({ dek: key, dest: path });
    }
  };

  const shareLatestBackup = async () => {
    const { findLatestBackup, shareBackupFile } = await import("./backupShare");
    const latest = await findLatestBackup();
    if (!latest) {
      Alert.alert(t("backup.noBackupsTitle"), t("backup.noBackupsBody"));
      return;
    }
    await shareBackupFile(latest);
  };

  // El menú Compartir de Android no ofrece guardar en archivos: por eso está aparte.
  const saveLatestBackup = async () => {
    const { findLatestBackup, saveBackupToFolder } = await import("./backupShare");
    const src = lastBackupPath ?? (await findLatestBackup());
    if (!src) {
      Alert.alert(t("backup.noBackupsTitle"), t("backup.noBackupsBody"));
      return;
    }
    const copied = await saveBackupToFolder(src);
    if (copied === null) Alert.alert(t("backup.cancelledTitle"), t("backup.noPermission"));
    else Alert.alert(t("backup.savedTitle"), t("backup.savedBody", { files: copied.join("\n") }));
  };

  const restoreFromFile = async () => {
    const uri = await pickBackup();
    if (!uri) return;
    try {
      const { validateBackup, restoreBackup } = await import("../security/backup");
      const v = await validateBackup(uri);
      if (!v.valid) {
        // Bloque 8 (0.1.112): el motivo, traducido; nunca el texto interno.
        Alert.alert(t("backup.invalidTitle"), invalidBackupText(v.reasonCode, t));
        return;
      }
      const { restoreConfirmText } = await import("../security/restoreNotice");
      if (!(await confirmRestore(restoreConfirmText(t, v.info, i18n.language)))) return;
      // RESTORE-BIOMETRIC: reemplaza todos los datos, así que pide desbloqueo.
      const { unlockForSecret } = await import("../security/biometricGate");
      await unlockForSecret(t("backup.restoreTitle"));
      const { knowledgeIncluded } = await restoreBackup(uri);
      tellRestored(knowledgeIncluded ? null : t("backup.restoreWithoutDocuments"));
    } finally {
      // MS3: la copia del selector se borra al terminar, por cualquier salida.
      void discardPickedFiles([uri]);
    }
  };

  const runBackupAction = async (id: BackupAction) => {
    if (backupBusy) return;
    setBackupBusy(id);
    try {
      await { create: createBackupNow, share: shareLatestBackup, save: saveLatestBackup, restore: restoreFromFile }[id]();
    } catch (e) {
      console.warn(`[backup] ${id}:`, e instanceof Error ? e.message : String(e));
      const text =
        id === "share"
          ? t(e instanceof Error && e.message === "sharing-unavailable" ? "backup.sharingUnavailable" : "backup.shareFailed")
          : backupErrorText(e, t, BACKUP_FAILED[id]);
      Alert.alert(t("backup.errorTitle"), text);
    } finally {
      setBackupBusy(null);
    }
  };

  const handleRestoreWithKey = async () => {
    const { normalizeBackupKey, restoreBackupWithKey } = await import("../security/backup");
    const key = normalizeBackupKey(restoreKeyText);
    if (!key) {
      Alert.alert(t("backup.errorTitle"), t("backup.keyInvalid"));
      return;
    }
    setRestoreKeyBusy(true);
    // Auditoría 2026-12-15 (MS3): la copia del selector se borra al terminar.
    let pickedUri: string | null = null;
    try {
      const uri = await pickBackup();
      if (!uri) return;
      pickedUri = uri;
      // Auditoría 2026-10-29: antes de reemplazar nada, decir de cuándo es el
      // respaldo y qué vuelve. Solo un respaldo portable trae su manifest
      // dentro; con un .db suelto el aviso va sin fecha.
      const { isPortableBundle, validateBackup } = await import("../security/backup");
      const { restoreConfirmText } = await import("../security/restoreNotice");
      const v = (await isPortableBundle(uri)) ? await validateBackup(uri, key) : null;
      if (v && !v.valid) {
        // Un archivo que no sirve, o una clave que no es la suya, se dice antes
        // de preguntar si se reemplaza todo.
        Alert.alert(
          t("backup.invalidTitle"),
          v.reasonCode === "otherInstall" ? t("backup.errors.wrongKey") : invalidBackupText(v.reasonCode, t),
        );
        return;
      }
      if (!(await confirmRestore(restoreConfirmText(t, v?.info, i18n.language)))) return;
      // 0.1.29 (B-2): misma política que el resto de puertas de respaldo:
      // sin PIN en el teléfono no hay nada que la puerta pueda proteger y
      // bloquear dejaba al usuario sin poder restaurar nunca.
      const { unlockForSecret } = await import("../security/biometricGate");
      await unlockForSecret(t("backup.restoreTitle"));
      const { knowledgeSkipped } = await restoreBackupWithKey(uri, restoreKeyText);
      setRestoreKeyVisible(false);
      setRestoreKeyText("");
      tellRestored(knowledgeSkipped ? t("backup.restoreKnowledgeSkipped") : null);
    } catch (e) {
      console.warn("[backup] restaurar con clave:", e instanceof Error ? e.message : String(e));
      Alert.alert(t("backup.errorTitle"), backupErrorText(e, t, "backup.restoreFailed"));
    } finally {
      setRestoreKeyBusy(false);
      if (pickedUri) void discardPickedFiles([pickedUri]);
    }
  };
  const [resetting, setResetting] = useState(false);
  // 0.1.55: buscador de Ajustes y la pantalla de clave/rotación (antes solo en Acerca de).
  const [settingsQuery, setSettingsQuery] = useState(props.mode === "optional" ? (props.initialQuery ?? "") : "");
  const [showBackupScreen, setShowBackupScreen] = useState(false);
  const [, forceRender] = useState(0);
  const [hapticsEnabled, setHapticsEnabledState] = useState(true);
  // TESTFIX-2026-10-08 (Fix 7): toggle de tareas delegadas (default OFF).
  const [delegationEnabled, setDelegationEnabledState] = useState(false);
  const [sealedHelloEnabled, setSealedHelloEnabledState] = useState(false);
  const [privateHelloOnly, setPrivateHelloOnlyState] = useState(false);
  const [ratchetV5Enabled, setRatchetV5EnabledState] = useState(false);
  const [panicEnabled, setPanicEnabledState] = useState(false);
  const [screenCaptureAllowed, setScreenCaptureAllowedState] = useState(false);
  // VEL-5 (0.1.110, acto 3): la opción de NPU y la medición. npuDevice
  // es el deviceName del HTP detectado; null = este teléfono no trae
  // NPU que la puerta reconozca y la opción NI SE VE (la puerta es el
  // diseño: lo que el aparato no corre bien no se ofrece).
  const [npuEnabled, setNpuEnabledState] = useState(false);
  // 0.1.127 (etapa 3): decodificación especulativa (solo 8 GiB o más).
  const [specEnabled, setSpecEnabledState] = useState(false);
  const [specDeviceOk, setSpecDeviceOk] = useState(false);
  useEffect(() => {
    void (async () => {
      try {
        const { getSpeculativeEnabled } = await import("../models/settings");
        const { SPECULATIVE_MIN_TOTAL_RAM } = await import("../inference/speculative");
        const { getDeviceTotalRamBytes } = await import("ram-monitor");
        setSpecEnabledState(await getSpeculativeEnabled());
        setSpecDeviceOk((getDeviceTotalRamBytes() ?? 0) >= SPECULATIVE_MIN_TOTAL_RAM);
      } catch {
        setSpecDeviceOk(false);
      }
    })();
  }, []);
  const toggleSpec = useCallback(async (value: boolean) => {
    setSpecEnabledState(value);
    try {
      const { setSpeculativeEnabled } = await import("../models/settings");
      await setSpeculativeEnabled(value);
    } catch {
      setSpecEnabledState(!value);
    }
  }, []);
  const [npuDevice, setNpuDevice] = useState<string | null>(null);
  const [benchBusy, setBenchBusy] = useState(false);
  const [benchReport, setBenchReport] = useState<ModelBenchReport | null>(null);
  const [benchNote, setBenchNote] = useState<"noModel" | "failed" | "unavailable" | null>(null);

  useEffect(() => subscribeDownloads(() => forceRender((n) => n + 1)), []);

  const refreshStatus = useCallback(async () => {
    // G-1: la velocidad medida se relee con el resto del estado (el
    // lector nunca lanza: sin base devuelve vacío y las filas quedan
    // sin velocidad que enseñar).
    const summaries = await modelSpeedSummaries();
    setSpeedByModel(Object.fromEntries(summaries.map((s) => [s.modelId, s])));
    // 0.1.122: los contextos con que cada modelo ya respondió aquí.
    setProvenByModel(await llamaEngine.provenContexts().catch(() => ({})));
    // 0.1.123 (auditoría E-1): el factor del CrashGuard de la próxima
    // carga, para que las insignias planifiquen con el mismo presupuesto.
    setCrashSafety(await llamaEngine.predictedCrashSafety().catch(() => 1));
    const statuses = await modelManager.statusAll();
    setPresence(Object.fromEntries(statuses.map((s) => [s.asset.id, s.present])));
    setOutdatedIds(Object.fromEntries(statuses.map((s) => [s.asset.id, s.outdated === true])));

    // 0.1.90 (familia 3): el motivo durable de cada tarjeta que no
    // cuenta como descargada, desde el estado verificado y el diario
    // de instalación (installNoticeFor). Hasta aquí esos dos datos se
    // calculaban y se descartaban antes de la tarjeta: una descarga
    // que no asentaba volvía a «Descargar recurso» en silencio.
    const notices: Record<string, string> = {};
    const partials: Record<string, number> = {};
    for (const s of statuses) {
      if (s.present || s.outdated) continue;
      const record = await getInstallRecord(s.asset.id).catch(() => null);
      const notice = installNoticeFor(s, record);
      if (notice?.kind === "paused") partials[s.asset.id] = notice.doneBytes;
      if (notice) {
        notices[s.asset.id] =
          notice.kind === "paused"
            ? t("installNotice.paused", {
                done: formatBytes(notice.doneBytes),
                total: formatBytes(notice.totalBytes),
              })
            : t(`installNotice.${notice.kind}`);
      }
    }
    setNoticeById(notices);
    setPartialById(partials);

    const next: Partial<Record<AssetKind, string>> = {};
    for (const kind of LLM_EMBEDDING_KINDS) {
      const active = await getActiveModelId(kind);
      // RAM-aware default for the LLM kind; required entry for the rest.
      next[kind] =
        active ??
        (kind === "llm"
          ? defaultLlmForDevice().id
          : MODEL_CATALOG.find((m) => m.kind === kind && m.required)?.id);
    }
    setActiveIds(next);

    return statuses;
  }, [t]);

  useEffect(() => {
    refreshStatus();
  }, [refreshStatus]);

  useEffect(() => {
    getHapticsEnabled().then(setHapticsEnabledState);
  }, []);

  // TESTFIX-2026-10-08 (Fix 7): cargar el flag persistido.
  useEffect(() => {
    import("../config/featureFlags").then(async ({ isFeatureEnabled, loadFeatureFlags }) => {
      await loadFeatureFlags().catch(() => {});
      setDelegationEnabledState(isFeatureEnabled("delegation.enabled"));
      setSealedHelloEnabledState(isFeatureEnabled("p2p.sealedHandshake"));
      setPrivateHelloOnlyState(isFeatureEnabled("p2p.privateHelloOnly"));
      setRatchetV5EnabledState(isFeatureEnabled("p2p.ratchetV5"));
      setPanicEnabledState(isFeatureEnabled("security.panicButton"));
      setNpuEnabledState(isFeatureEnabled("inference.npuAccel"));
    }).catch(() => {});
    import("../models/settings")
      .then(({ getScreenCaptureAllowed }) => getScreenCaptureAllowed())
      .then(setScreenCaptureAllowedState)
      .catch(() => {});
  }, []);

  // VEL-5 (0.1.110, acto 3): sonda de visibilidad de la opción de
  // NPU. Solo en el modo de Ajustes (el asistente de primera vez no
  // enseña opciones que el aparato quizá no tenga): si la puerta no
  // detecta HTP, la opción no existe en la pantalla.
  useEffect(() => {
    if (requiredMode) return;
    let alive = true;
    llamaEngine
      .probeNpuDevice()
      .then((name) => {
        if (alive) setNpuDevice(name);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [requiredMode]);

  // VEL-5 (0.1.110, acto 3): el interruptor de la NPU, con el patrón
  // de los demás interruptores de banderas de esta pantalla. Vale
  // desde la siguiente carga del modelo; la conversación en curso
  // no se toca.
  const toggleNpu = useCallback(async (value: boolean) => {
    setNpuEnabledState(value);
    try {
      const { setFeatureEnabled } = await import("../config/featureFlags");
      await setFeatureEnabled("inference.npuAccel", value);
    } catch {
      setNpuEnabledState(!value);
    }
  }, []);

  // VEL-5 (0.1.110, acto 3): la medición del modelo residente. El
  // resultado lleva su foto (modelo y dispositivo que ejecutó la
  // carga): es la velocidad DE ESTE teléfono, medida, no prometida.
  const runBench = useCallback(async () => {
    setBenchBusy(true);
    setBenchNote(null);
    try {
      const report = await llamaEngine.benchLoadedModel();
      if (report) {
        setBenchReport(report);
      } else {
        setBenchReport(null);
        setBenchNote("noModel");
      }
    } catch (err) {
      setBenchReport(null);
      // Tanda too-heavy: el «este build no puede medir» es un hecho
      // distinto del fallo y del «sin modelo», y tiene su mensaje;
      // todo lo demás (incluido el timeout del motor) es el fallo de
      // siempre. La medición siempre sale: informe, nota o error.
      setBenchNote(err instanceof BenchUnavailableError ? "unavailable" : "failed");
    } finally {
      setBenchBusy(false);
    }
  }, []);

  // Hilos: se prueban unos pocos y se queda el que contesta antes en este teléfono.
  const [tune, setTune] = useState<{ step: number; total: number } | { best: number; trials: ThreadTrial[] } | "pressure" | "failed" | null>(null);
  const tuning = tune !== null && typeof tune === "object" && "step" in tune;
  const runTune = useCallback(async () => {
    setBenchBusy(true);
    setTune({ step: 1, total: 1 });
    try {
      const r = await llamaEngine.tuneThreads((done, total) => setTune({ step: done + 1, total }));
      setTune(r);
    } catch (e) {
      console.warn("[bench] hilos:", e instanceof Error ? e.message : String(e));
      setTune("failed");
    } finally {
      setBenchBusy(false);
    }
  }, []);

  // Tanda too-heavy: sin modelo residente en el motor, el botón de
  // medir no corre y la nota «sin modelo» se pinta ANTES de cualquier
  // pulsación — la pantalla ya lee la residencia para las tarjetas
  // (residentInfo) y no necesita una corrida vacía para aprenderla.
  // La nota asentada por una corrida manda sobre la previa.
  const benchIdleNote = benchNote ?? (benchReport == null && residentInfo == null ? "noModel" : null);

  // 0.1.79: permitir capturas de pantalla (apagado por defecto). Las
  // pantallas con secretos siguen protegidas (src/security/screenCapture.ts).
  const toggleScreenCapture = useCallback(async (value: boolean) => {
    setScreenCaptureAllowedState(value);
    try {
      const { setScreenCaptureAllowed } = await import("../security/screenCapture");
      await setScreenCaptureAllowed(value);
      setToast(t(value ? "settings.screenCaptureOn" : "settings.screenCaptureOff"));
    } catch {
      setScreenCaptureAllowedState(!value);
    }
  }, [t]);

  // P2P v4 (2026-10-21): saludo privado, experimental hasta probarlo en dos
  // teléfonos. Solo cambia cómo LLAMA este teléfono a contactos que ya lo
  // soportan; si falla, se apaga y todo vuelve al saludo de siempre.
  const toggleSealedHello = useCallback(async (value: boolean) => {
    setSealedHelloEnabledState(value);
    try {
      const { setFeatureEnabled } = await import("../config/featureFlags");
      await setFeatureEnabled("p2p.sealedHandshake", value);
    } catch {
      setSealedHelloEnabledState(!value);
    }
  }, []);

  // 0.1.55 (P-04): «Solo saludo privado». Apagado por defecto: encendido,
  // los contactos con un NIDO anterior a la 0.1.49 se quedan sin conexión.
  const togglePrivateHelloOnly = useCallback(async (value: boolean) => {
    setPrivateHelloOnlyState(value);
    try {
      const { setFeatureEnabled } = await import("../config/featureFlags");
      await setFeatureEnabled("p2p.privateHelloOnly", value);
    } catch {
      setPrivateHelloOnlyState(!value);
    }
  }, []);

  // 0.1.46: v5 (clave por mensaje + ML-KEM). Solo se usa si los dos
  // teléfonos lo tienen activado; vale desde la siguiente conexión.
  const toggleRatchetV5 = useCallback(async (value: boolean) => {
    setRatchetV5EnabledState(value);
    try {
      const { setFeatureEnabled } = await import("../config/featureFlags");
      await setFeatureEnabled("p2p.ratchetV5", value);
    } catch {
      setRatchetV5EnabledState(!value);
    }
  }, []);

  // 0.1.46: botón de pánico. Activarlo pide la huella/PIN (un tercero con el
  // teléfono desbloqueado no debe poder dejar armado un borrado de 3 s);
  // apagarlo no.
  const togglePanic = useCallback(async (value: boolean) => {
    if (value) {
      try {
        const { unlockForSecret } = await import("../security/biometricGate");
        await unlockForSecret(t("panic.settingTitle"));
      } catch {
        return;
      }
    }
    setPanicEnabledState(value);
    try {
      const { setFeatureEnabled } = await import("../config/featureFlags");
      await setFeatureEnabled("security.panicButton", value);
    } catch {
      setPanicEnabledState(!value);
    }
  }, [t]);

  const toggleDelegation = useCallback(async (value: boolean) => {
    setDelegationEnabledState(value);
    try {
      const { setFeatureEnabled } = await import("../config/featureFlags");
      await setFeatureEnabled("delegation.enabled", value);
    } catch {
      // Si no se pudo persistir, revertir el switch.
      setDelegationEnabledState(!value);
    }
  }, []);

  const toggleHaptics = useCallback(async (value: boolean) => {
    const prev = !value;
    setHapticsEnabledState(value);
    // Cache update happens immediately, not just after the persisted
    // write resolves — a haptic tap could otherwise fire once more (or
    // not fire) between flipping the switch and setHapticsEnabled()
    // finishing, since src/services/haptics.ts reads from an in-memory
    // cache, not settings.ts, on every tap.
    setHapticsEnabledCache(value);
    try {
      await setHapticsEnabled(value);
    } catch {
      // FIX 2026-10-09 (UI-AUDIT/F4): revertir si no se pudo persistir.
      setHapticsEnabledState(prev);
      setHapticsEnabledCache(prev);
    }
  }, []);

  const getRow = useCallback(
    (item: CatalogModel): CatalogRowState => {
      const dl = getDownloadState(item.id);
      return {
        present: presence[item.id] ?? false,
        outdated: outdatedIds[item.id] ?? false,
        downloading: isDownloading(item.id),
        progress: dl?.progress ?? 0,
        error: dl?.error ?? null,
        bytesWritten: dl?.bytesWritten,
        bytesExpected: dl?.bytesExpected,
        speedBytesPerSec: dl?.speedBytesPerSec,
        etaSeconds: dl?.etaSeconds,
        phase: dl?.phase,
        verifyProgress: dl?.verifyProgress,
        statusNotice: noticeById[item.id] ?? null,
        partialBytes: partialById[item.id] ?? null,
      };
    },
    [presence, outdatedIds, noticeById, partialById]
  );

  const download = useCallback(
    async (model: CatalogModel) => {
      impact(ImpactFeedbackStyle.Medium);
      // Ya se va a usar la red porque la persona lo ha tocado: se aprovecha para saber si hay versión nueva.
      if (!requiredMode) void checkLatestVersion();
      await startDownload(model);
      await refreshStatus();

      if (model.format === "sqlite-pack" && !getDownloadState(model.id)?.error) {
        // Multilingual search: build the pack's vector index in the background.
        void import("../rag/embed").then(({ embeddingEngine }) =>
          prepareVectorIndexes(embeddingEngine.loadedModelSha256, embeddingEngine.profile)
        );
      }
      if (model.kind === "corpus" && !requiredMode && !getDownloadState(model.id)?.error) {
        let seedAborted = false;
        try {
          await seedKnowledgeBaseIfEmpty();
        } catch (e) {
          // Clear All Data a mitad del seed: el trabajo obsoleto se aborta
          // a propósito con DbLifecycleEndedError; el wipe ya deja la app en
          // estado limpio, así que no hay nada que reportar aquí — y no se
          // afirma una indexación que no ocurrió.
          if (e instanceof DbLifecycleEndedError) seedAborted = true;
          else throw e;
        }
        if (!seedAborted) setToast(t("modelSetupScreen.toasts.indexed", { name: catalogName(t, model) }));
      }
    },
    [requiredMode, refreshStatus, t]
  );

  const remove = useCallback(
    async (model: CatalogModel) => {
      if (model.format === "sqlite-pack") {
        await closePack(model.id);
        await deletePackIndexes(model).catch(() => {});
      }
      // D-07: the card no longer offers the trash for the active model,
      // but if this path is ever reached for it, don't leave
      // activeModelId pointing at a file that stops existing, nor the
      // engine holding it loaded: move the pick to the kind's default
      // first and unload it.
      if ((await getActiveModelId(model.kind)) === model.id) {
        const fallback =
          model.kind === "llm"
            ? defaultLlmForDevice()
            : MODEL_CATALOG.find((m) => m.kind === model.kind && m.required);
        if (fallback && fallback.id !== model.id) {
          await setActiveModelId(model.kind, fallback.id);
        }
        if (model.kind === "llm" && llamaEngine.getModelInfo()?.filename === model.filename) {
          await llamaEngine.unload().catch(() => {}); // silencio-justificado: si la descarga del motor falla, el fichero se borra igual y el motor lo detecta al cargar; el borrado no debe bloquearse por ello
        }
      }
      // D-08: through the download manager, so an in-flight download is
      // cancelled and its auto-retry cleared before the file goes.
      await deleteDownloadedModel(model);
      await refreshStatus();
      setToast(t("modelSetupScreen.toasts.removed", { name: catalogName(t, model) }));
    },
    [refreshStatus, t]
  );

  // 0.1.92: borra la parte descargada de un modelo en rojo (que ya no
  // ofrece descargar) para devolver el espacio.
  const discardPartial = useCallback(
    async (model: CatalogModel) => {
      await discardPartialDownload(model).catch(() => {});
      await refreshStatus();
      setToast(t("modelSetupScreen.toasts.partialDiscarded", { name: catalogName(t, model) }));
    },
    [refreshStatus, t]
  );

  // Id of the LLM being loaded after "Use"; blocks other Use/delete/Done until it's ready.
  const [activatingId, setActivatingId] = useState<string | null>(null);
  // Auditoría 0.1.79: el estado tarda un render en verse; dos toques
  // rápidos en «Usar» pasaban los dos. La ref cierra la puerta al instante.
  const activatingRef = useRef(false);
  // 0.1.79: escribir la clave del respaldo nunca sale en una captura.
  useSecureScreen(restoreKeyVisible);

  const activateModelNow = useCallback(
    async (model: CatalogModel) => {
      impact(ImpactFeedbackStyle.Light);
      if (model.kind === "embedding") {
        // Never set the search model directly: the knowledge base is stamped
        // with it and its vectors must be rebuilt (embeddingSwitch.ts).
        const { switchEmbeddingModel } = await import("../rag/embeddingSwitch");
        try {
          await switchEmbeddingModel(model);
          setToast(t("modelSetupScreen.toasts.activeSet", { kind: model.kind, name: catalogName(t, model) }));
        } catch (e: any) {
          setToast(t("modelSetupScreen.toasts.loadFailed", { name: catalogName(t, model), error: errorReason(t, e, i18n.language) }));
        }
        await refreshStatus();
        return;
      }
      if (model.kind !== "llm") {
        await setActiveModelId(model.kind, model.id);
        await refreshStatus();
        setToast(t("modelSetupScreen.toasts.activeSet", { kind: model.kind, name: catalogName(t, model) }));
        return;
      }
      // Load it here, so the chat is ready on return and a failure shows
      // next to the model that caused it.
      const previousId =
        (await getActiveModelId("llm")) ?? defaultLlmForDevice().id;
      setActivatingId(model.id);
      await setActiveModelId("llm", model.id);
      try {
        await llamaEngine.load(model.filename);
        setToast(t("modelSetupScreen.toasts.activeSet", { kind: model.kind, name: catalogName(t, model) }));
      } catch (e: any) {
        // Keep the previous model active; the chat reloads it on return.
        await setActiveModelId("llm", previousId);
        setToast(t("modelSetupScreen.toasts.loadFailed", { name: catalogName(t, model), error: errorReason(t, e, i18n.language) }));
      } finally {
        setActivatingId(null);
        await refreshStatus();
      }
    },
    [refreshStatus, t, i18n]
  );

  const useModel = useCallback(
    async (model: CatalogModel) => {
      if (activatingId || activatingRef.current) return;
      activatingRef.current = true;
      try {
        await activateModelNow(model);
      } finally {
        activatingRef.current = false;
      }
    },
    [activatingId, activateModelNow]
  );

  const onRelaunchWizard = !requiredMode
    ? (props as { onRelaunchWizard?: () => void }).onRelaunchWizard
    : undefined;

  const handleExecuteReset = async () => {
    // Blindaje 0.1.44: borrar todo es irreversible, así que pide la huella o
    // el PIN del teléfono, igual que ver la clave o restaurar. Sin bloqueo de
    // pantalla configurado se permite (como en el resto de la app); si el
    // usuario cancela o falla, no se borra nada.
    try {
      const { unlockForSecret } = await import("../security/biometricGate");
      await unlockForSecret(t("modelSetupScreen.dangerModal.title"));
    } catch {
      // El aviso sale en la pantalla: con el diálogo abierto quedaba detrás.
      setDangerModalVisible(false);
      setToast(t("modelSetupScreen.toasts.resetCancelled"));
      return;
    }
    notification(NotificationFeedbackType.Warning);
    setResetting(true);
    try {
      await resetAllAppData();
      setDangerModalVisible(false);
      onRelaunchWizard?.();
    } catch (e) {
      console.warn("[borrado] no terminó:", e instanceof Error ? e.message : String(e));
      setResetting(false);
      setDangerModalVisible(false);
      // Empezado y sin terminar: App lo termina antes de dejar seguir. Si ni
      // siquiera empezó, no se borró nada y se dice por qué.
      if (await wipeInterrupted().catch(() => true)) onRelaunchWizard?.(); // silencio-justificado: sin poder leer el marcador se trata como a medias, que es lo seguro
      else setToast(t("modelSetupScreen.toasts.resetFailed", { error: errorReason(t, e, i18n.language) }));
    }
  };

  // If required on first run, display the 3-step Setup Wizard!
  if (requiredMode) {
    const p = props as {
      onReady: () => void;
      onKeyLossError?: (e: KeyLossError) => void;
      onOpenEmergency?: () => void;
      onOpenLibrary?: () => void;
    };
    return (
      <SetupWizardScreen
        onReady={p.onReady}
        onKeyLossError={p.onKeyLossError}
        onOpenEmergency={p.onOpenEmergency}
        onOpenLibrary={p.onOpenLibrary}
      />
    );
  }

  if (showBackupScreen) {
    return <BackupScreen onClose={() => setShowBackupScreen(false)} />;
  }

  // 0.1.55: Biblioteca › Packs: the same download / remove logic, without the rest of Settings.
  // 0.1.87 (pieza 5): la rama reenvía onOpenLibrary — hasta aquí la
  // prop moría en esta rama y el botón del lector de la pestaña de
  // conocimiento solo existía en el render completo de Ajustes.
  if ((props as OptionalProps).section === "knowledge") {
    return (
      <View style={styles.container}>
        <ScrollView contentContainerStyle={styles.accordionScroll}>
          <CorpusSettingsTab
            corpusItems={OFFERED_CORPUS}
            getRow={getRow}
            download={download}
            remove={remove}
            onOpenLibrary={(props as OptionalProps).inLibrary ? undefined : (props as OptionalProps).onOpenLibrary}
            inLibrary={(props as OptionalProps).inLibrary}
          />
        </ScrollView>
        {toast && <Toast message={toast} onHide={() => setToast(null)} />}
      </View>
    );
  }

  // 0.1.55: grupos con título y buscador. Con búsqueda, los títulos de grupo
  // se ocultan y las secciones que coinciden se abren solas.
  const searching = settingsQuery.trim().length > 0;
  const searchKey = searching ? "open" : "closed";
  let matched = 0;
  const match = (...texts: string[]) => {
    const ok = matchesSearch(settingsQuery, ...texts);
    if (ok) matched += 1;
    return ok;
  };
  /** Los modelos y las voces también se buscan por su nombre. */
  const namesOf = (...kinds: AssetKind[]) => MODEL_CATALOG.filter((m) => kinds.includes(m.kind)).map((m) => catalogName(t, m)).join(" ");
  /**
   * Auditoría IN-7 (2026-12-23): cada interruptor de las herramientas del agente
   * («Controlar el teléfono», «Preparar una llamada»…) se busca por su nombre.
   * Sus etiquetas se leen con una clave dinámica y no entraban en la lista.
   */
  const agentToolNames = AGENT_SWITCHES.map((name) => agentToolLabel(t, name)).join(" ");

  // Optional mode: Settings Screen
  return (
    <View style={styles.container}>
      <Text style={styles.screenTitle} accessibilityRole="header">{t("modelSetupScreen.header.title")}</Text>
      <View style={styles.searchBox}>
        <NidoIcon name="search" size={16} color={colors.text.dim} />
        <TextInput
          value={settingsQuery}
          onChangeText={setSettingsQuery}
          placeholder={t("settingsSearch.placeholder")}
          placeholderTextColor={colors.text.dim}
          accessibilityLabel={t("settingsSearch.label")}
          style={styles.searchInput}
          returnKeyType="search"
        />
        {searching && (
          <Pressable onPress={() => setSettingsQuery("")} hitSlop={10} accessibilityRole="button" accessibilityLabel={t("settingsSearch.clear")} style={styles.searchClear}>
            <NidoIcon name="close" size={14} color={colors.text.dim} />
          </Pressable>
        )}
      </View>

      <ScrollView contentContainerStyle={styles.accordionScroll} keyboardShouldPersistTaps="handled">
        {match(t("mascot.title"), t("mascot.open"), t("mascot.openDesc"), t("settingsSearch.words.mascot")) && (
          <MascotCard onPress={(props as OptionalProps).onOpenMascot} />
        )}
        <SettingsGroup heading={searching ? null : t("settingsGroups.security")}>
          {match(t("modelSetupScreen.sections.security"), t("settingsSearch.words.security"), t("vault.title"), t("vault.strictTitle"), t("settings.sealedHelloTitle"), t("settings.privateHelloOnlyTitle"), t("settings.ratchetV5Title"), t("panic.settingTitle"), t("settings.screenCaptureTitle")) && (
            <AccordionSection key={`1-${searchKey}`} defaultOpen={searching} icon="security" title={t("modelSetupScreen.sections.security")}>
              <HardwareProtectionCard />
              <ListRow title={t("settings.sealedHelloTitle")} subtitle={t("settings.sealedHelloDesc")} toggle={{ value: sealedHelloEnabled, onValueChange: toggleSealedHello }} />
              <ListRow title={t("settings.privateHelloOnlyTitle")} subtitle={t("settings.privateHelloOnlyDesc")} toggle={{ value: privateHelloOnly, onValueChange: togglePrivateHelloOnly }} />
              <ListRow title={t("settings.ratchetV5Title")} subtitle={t("settings.ratchetV5Desc")} toggle={{ value: ratchetV5Enabled, onValueChange: toggleRatchetV5 }} />
              <ListRow title={t("panic.settingTitle")} subtitle={t("panic.settingDesc")} toggle={{ value: panicEnabled, onValueChange: togglePanic, tone: "danger" }} />
              <ListRow title={t("settings.screenCaptureTitle")} subtitle={t("settings.screenCaptureDesc")} toggle={{ value: screenCaptureAllowed, onValueChange: toggleScreenCapture, tone: "warning" }} />
            </AccordionSection>
          )}
        </SettingsGroup>
        <SettingsGroup heading={searching ? null : t("settingsGroups.assistant")}>
          {match(t("modelSetupScreen.sections.tone"), t("settingsSearch.words.tone"), t("personalitySettings.title"), t("personalitySettings.deepResearchTitle"), t("personalitySettings.adaptiveRoutingTitle"), t("personalitySettings.maxOutputTokens")) && (
            <AccordionSection key={`2-${searchKey}`} defaultOpen={searching} icon="chat" title={t("modelSetupScreen.sections.tone")}>
              <PersonalitySettings />
            </AccordionSection>
          )}
          {match(t("settingsMore.agentSection"), t("settingsSearch.words.agent"), t("agentPermissions.toolsTitle"), t("agentPermissions.historyTitle"), t("agentPermissions.clearTitle"), t("skillsCard.title"), agentToolNames) && (
            <AccordionSection key={`102-${searchKey}`} defaultOpen={searching} icon="eye" title={t("settingsMore.agentSection")}>
              <AgentPermissionsCard />
              <SkillsCard />
            </AccordionSection>
          )}
          {match(t("scheduledTasks.title"), t("settingsSearch.words.tasks"), t("scheduledTasks.add")) && (
            <AccordionSection key={`103-${searchKey}`} defaultOpen={searching} icon="clock" title={t("scheduledTasks.title")}>
              <ScheduledTasksCard />
            </AccordionSection>
          )}
          {match(t("handy.title"), t("handy.words"), t("handy.widget.title"), t("handy.assistant.title")) && (
            <AccordionSection key={`104-${searchKey}`} defaultOpen={searching} icon="bolt" title={t("handy.title")}>
              <HandyCard />
            </AccordionSection>
          )}
          {match(t("settings.delegationTitle"), t("settingsSearch.words.delegation")) && (
            <AccordionSection key={`3-${searchKey}`} defaultOpen={searching} icon="flask" title={t("settings.delegationTitle")}>
              <ListRow title={t("settings.delegationTitle")} subtitle={t("settings.delegationDesc")} toggle={{ value: delegationEnabled, onValueChange: toggleDelegation }} />
            </AccordionSection>
          )}
        </SettingsGroup>
        <SettingsGroup heading={searching ? null : t("settingsGroups.models")}>
          {match(t("modelSetupScreen.sections.models"), t("settingsSearch.words.models"), t("modelSetupScreen.installedModels"), t("modelSetupScreen.photoTitle"), TRANSLATORS.length > 0 ? t("modelSetupScreen.translatorTitle") : "", t("settings.gpuAccelTitle"), t("settings.npuAccelTitle"), t("modelSetupScreen.benchTitle"), t("modelSetupScreen.benchRun"), t("modelSetupScreen.tuneRun"), namesOf("llm", "embedding"), specDeviceOk ? t("settings.specTitle") : "") && (
            <AccordionSection key={`4-${searchKey}`} defaultOpen={searching} icon="models" title={t("modelSetupScreen.sections.models")}>
              <VersionNoticeCard />
              <ListRow title={t("settings.gpuAccelTitle")} subtitle={t("settings.gpuAccelDesc")} />
              {npuDevice !== null && (
                <>
                  <ListRow title={t("settings.npuAccelTitle")} subtitle={t("settings.npuAccelDesc")} toggle={{ value: npuEnabled, onValueChange: toggleNpu }} />
                  <Text style={styles.note}>{t("settings.npuAccelModels", { models: NPU_ACCELERATED_LABELS })}</Text>
                  <Text style={styles.note}>{t("settings.npuAccelOthers", { models: NPU_SKIPPED_LABELS })}</Text>
                </>
              )}
              {/* 0.1.127 (etapa 3): decodificación especulativa, apagada por
                  defecto. Auditoría de la casa F-1: como la puerta de la NPU,
                  en un aparato de menos de 8 GB (o sin lectura de RAM) la fila
                  NI SE PINTA; no se ofrece en gris. */}
              {specDeviceOk && (
                <ListRow title={t("settings.specTitle")} subtitle={t("settings.specDesc")} toggle={{ value: specEnabled, onValueChange: toggleSpec }} />
              )}
              <Text style={styles.sectionHeading}>{t("modelSetupScreen.installedModels")}</Text>
              <FlatList
                data={[
                  ...MODEL_CATALOG.filter(
                    (m) =>
                      m.kind === "llm" &&
                      isListedModel(m, presence[m.id] ?? false, (outdatedIds[m.id] ?? false) || (partialById[m.id] ?? 0) > 0)
                  ),
                ]}
                keyExtractor={(m) => m.id}
                scrollEnabled={false}
                contentContainerStyle={styles.list}
                renderItem={({ item }) => (
                  <CatalogItemCard
                    item={item}
                    row={getRow(item)}
                    isActive={activeIds[item.kind] === item.id}
                    onDownload={download}
                    onUse={useModel}
                    onRemove={remove}
                    onDiscardPartial={discardPartial}
                    activating={activatingId === item.id}
                    busy={activatingId !== null}
                    residentLoad={residentLoad}
                    residentLoaded={residentInfo != null}
                    speedSummary={speedByModel[item.filename.split("/").pop() ?? item.filename] ?? null}
                    provenCtx={provenByModel[item.filename.split("/").pop() ?? item.filename] ?? null}
                    crashSafety={crashSafety}
                  />
                )}
              />
              {/* 0.1.126 (etapa 3): preguntar sobre fotos, con las mismas
                  tarjetas y acciones que el resto del catálogo. */}
              <Text style={styles.sectionHeading}>{t("modelSetupScreen.photoTitle")}</Text>
              <Text style={styles.note}>{t("modelSetupScreen.photoDesc")}</Text>
              <FlatList
                data={MODEL_CATALOG.filter(
                  (m) =>
                    (m.kind === "vision" || m.kind === "projector") &&
                    isListedModel(m, presence[m.id] ?? false, (outdatedIds[m.id] ?? false) || (partialById[m.id] ?? 0) > 0)
                )}
                keyExtractor={(m) => m.id}
                scrollEnabled={false}
                contentContainerStyle={styles.list}
                renderItem={({ item }) => (
                  <CatalogItemCard
                    item={item}
                    row={getRow(item)}
                    isActive={false}
                    onDownload={download}
                    onUse={useModel}
                    onRemove={remove}
                    onDiscardPartial={discardPartial}
                    activating={false}
                    busy={activatingId !== null}
                    residentLoad={residentLoad}
                    residentLoaded={residentInfo != null}
                    crashSafety={crashSafety}
                  />
                )}
              />
              {/* El modelo de traducir: descarga aparte, como las demás. */}
              {TRANSLATORS.length > 0 && (
                <>
                  <Text style={styles.sectionHeading}>{t("modelSetupScreen.translatorTitle")}</Text>
                  <Text style={styles.note}>{t("modelSetupScreen.translatorDesc")}</Text>
                  <FlatList
                    data={TRANSLATORS.filter((m) => isListedModel(m, presence[m.id] ?? false, (outdatedIds[m.id] ?? false) || (partialById[m.id] ?? 0) > 0))}
                    keyExtractor={(m) => m.id}
                    scrollEnabled={false}
                    contentContainerStyle={styles.list}
                    renderItem={({ item }) => (
                      <CatalogItemCard
                        item={item}
                        row={getRow(item)}
                        isActive={false}
                        onDownload={download}
                        onUse={useModel}
                        onRemove={remove}
                        onDiscardPartial={discardPartial}
                        activating={false}
                        busy={activatingId !== null}
                        residentLoad={residentLoad}
                        residentLoaded={residentInfo != null}
                        crashSafety={crashSafety}
                      />
                    )}
                  />
                </>
              )}
              <Text style={styles.sectionHeading}>{t("modelSetupScreen.benchTitle")}</Text>
              <Text style={styles.note}>{t("modelSetupScreen.benchDesc")}</Text>
              <Pressable
                style={[styles.wizardBtn, (benchBusy || residentInfo == null) && { opacity: 0.4 }]}
                onPress={() => void runBench()}
                disabled={benchBusy || residentInfo == null}
                accessibilityRole="button"
                accessibilityLabel={t("modelSetupScreen.benchRun")}
              >
                <Text style={styles.wizardBtnText}>{benchBusy && !tuning ? t("modelSetupScreen.benchRunning") : t("modelSetupScreen.benchRun")}</Text>
              </Pressable>
              <Text style={styles.note}>{t("modelSetupScreen.tuneDesc")}</Text>
              <Pressable
                style={[styles.wizardBtn, (benchBusy || residentInfo == null) && { opacity: 0.4 }]}
                onPress={() => void runTune()}
                disabled={benchBusy || residentInfo == null}
                accessibilityRole="button"
                accessibilityLabel={t("modelSetupScreen.tuneRun")}
                testID="tune-threads"
              >
                <Text style={styles.wizardBtnText}>
                  {tuning ? t("modelSetupScreen.tuneRunning", { step: tune.step, total: tune.total }) : t("modelSetupScreen.tuneRun")}
                </Text>
              </Pressable>
              {tune === "pressure" && <Text style={styles.note}>{t("modelSetupScreen.tunePressure")}</Text>}
              {tune === "failed" && <Text style={styles.note}>{t("modelSetupScreen.benchFailed")}</Text>}
              {tune !== null && typeof tune === "object" && "best" in tune && (
                <View accessibilityLiveRegion="polite">
                  {tune.trials.map((r) => (
                    <Text key={r.threads} style={styles.note}>
                      {t("modelSetupScreen.tuneTrial", { n: r.threads, read: formatDecimal(r.read, lang, 1), write: formatDecimal(r.write, lang, 1) })}
                    </Text>
                  ))}
                  <Text style={styles.note}>{t("modelSetupScreen.tuneBest", { n: tune.best })}</Text>
                </View>
              )}
              {benchBusy && !tuning && <Text style={styles.note}>{t("modelSetupScreen.benchExpectation")}</Text>}
              {benchIdleNote === "noModel" && <Text style={styles.note}>{t("modelSetupScreen.benchNoModel")}</Text>}
              {benchIdleNote === "failed" && <Text style={styles.note}>{t("modelSetupScreen.benchFailed")}</Text>}
              {benchIdleNote === "unavailable" && <Text style={styles.note}>{t("modelSetupScreen.benchUnavailable")}</Text>}
              {benchReport !== null && (
                <View>
                  <Text style={styles.note}>
                    {t("modelSetupScreen.benchExecuted", {
                      model: benchReport.modelFilename.split("/").pop() ?? benchReport.modelFilename,
                      device: benchReport.executed,
                    })}
                  </Text>
                  {benchReport.runs.map((r) => (
                    <Text key={`${r.pp}-${r.tg}`} style={styles.note}>
                      {/* 0.1.121: media y, si hubo repeticiones, su rango. */}
                      {r.ppStats && r.tgStats
                        ? t("modelSetupScreen.benchRunRange", {
                            pp: r.pp,
                            tg: r.tg,
                            speedPp: formatDecimal(r.speedPp, lang, 1),
                            speedTg: formatDecimal(r.speedTg, lang, 1),
                            ppMin: formatDecimal(r.ppStats.min, lang, 1),
                            ppMax: formatDecimal(r.ppStats.max, lang, 1),
                            tgMin: formatDecimal(r.tgStats.min, lang, 1),
                            tgMax: formatDecimal(r.tgStats.max, lang, 1),
                          })
                        : t("modelSetupScreen.benchRunResult", {
                            pp: r.pp,
                            tg: r.tg,
                            speedPp: formatDecimal(r.speedPp, lang, 1),
                            speedTg: formatDecimal(r.speedTg, lang, 1),
                          })}
                    </Text>
                  ))}
                  {benchReport.loadMs !== null && (
                    <Text style={styles.note}>
                      {t("modelSetupScreen.benchLoad", { s: formatDecimal(benchReport.loadMs / 1000, lang, 1) })}
                    </Text>
                  )}
                  {benchReport.peakRssBytes !== null && (
                    <Text style={styles.note}>
                      {t("modelSetupScreen.benchPeak", { mb: Math.round(benchReport.peakRssBytes / (1024 * 1024)) })}
                    </Text>
                  )}
                </View>
              )}
            </AccordionSection>
          )}
          {match(t("modelSetupScreen.sections.knowledgeBase"), t("settingsSearch.words.library"), t("corpusSettingsTab.downloadablePacks"), t("multilingual.title"), t("corpusSettingsTab.yourDocuments"), t("guideLibrary.open")) && (
            <AccordionSection key={`5-${searchKey}`} defaultOpen={searching} icon="knowledge" title={t("modelSetupScreen.sections.knowledgeBase")}>
              <VersionNoticeCard />
              <CorpusSettingsTab
                corpusItems={OFFERED_CORPUS}
                getRow={getRow}
                download={download}
                remove={remove}
                onOpenLibrary={(props as OptionalProps).onOpenLibrary}
              />
            </AccordionSection>
          )}
        </SettingsGroup>
        <SettingsGroup heading={searching ? null : t("settingsGroups.memory")}>
          {match(t("modelSetupScreen.sections.memory"), t("settingsSearch.words.memory"), t("memorySettings.title"), t("memorySettings.autoTitlesLabel"), t("memorySettings.autoSummarizeLabel"), t("memorySettings.maxSavedSessions"), t("memorySettings.turnsBeforeSummarizing"), t("memorySettings.clearAllChatHistory"), t("exactAlarm.title"), t("exactAlarm.allow"), t("dailySummary.title"), t("dailySummary.label"), t("settingsMore.openMemory")) && (
            <AccordionSection key={`6-${searchKey}`} defaultOpen={searching} icon="memory" title={t("modelSetupScreen.sections.memory")}>
              {(props as OptionalProps).onOpenMemory && (
                <View style={styles.guideCard}>
                <Text style={styles.guideBody}>{t("settingsMore.openMemoryDesc")}</Text>
                <Pressable style={styles.wizardBtn} onPress={(props as OptionalProps).onOpenMemory} accessibilityRole="button" accessibilityLabel={t("settingsMore.openMemory")}>
                  <Text style={styles.wizardBtnText}>{t("settingsMore.openMemory")}</Text>
                </Pressable>
                </View>
              )}
              <MemorySettings />
              {/* 0.1.32: ¿los recordatorios llegan a tiempo? (Android 12+) */}
              <ExactAlarmCard />
              {/* 0.1.60: el resumen diario es opcional (apagado por defecto). */}
              <DailySummaryCard />
            </AccordionSection>
          )}
        </SettingsGroup>
        <SettingsGroup heading={searching ? null : t("settingsGroups.appearance")}>
          {match(t("modelSetupScreen.sections.displayTheme"), t("settingsSearch.words.look"), t("themeSelector.paletteTitle"), t("themeSelector.textTitle"), t("interfaceSettings.hapticFeedbackLabel")) && (
            <AccordionSection key={`7-${searchKey}`} defaultOpen={searching} icon="appearance" title={t("modelSetupScreen.sections.displayTheme")}>
              <View style={styles.themeSectionWrapper}>
                <ThemeSelector />
              </View>
              <ListRow title={t("interfaceSettings.hapticFeedbackLabel")} subtitle={t("interfaceSettings.hapticFeedbackValue")} toggle={{ value: hapticsEnabled, onValueChange: toggleHaptics }} />
            </AccordionSection>
          )}
          {match(t("modelSetupScreen.sections.language"), t("settingsSearch.words.language")) && (
            <AccordionSection key={`8-${searchKey}`} defaultOpen={searching} icon="language" title={t("modelSetupScreen.sections.language")}>
              <View style={styles.themeSectionWrapper}>
                <LanguageSelector />
              </View>
            </AccordionSection>
          )}
          {match(t("modelSetupScreen.sections.voice"), t("settingsSearch.words.voice"), t("voiceSettings.title"), t("voiceSettings.enabledLabel"), t("voiceSettings.readAloudLabel"), t("voiceSettings.readAloudEngineLabel"), t("voiceSettings.kokoroLabel"), t("voiceSettings.whisperLabel"), t("voiceSettings.speechEngineLabel"), t("voiceSettings.onDeviceOnlyLabel"), namesOf("speech", "tts")) && (
            <AccordionSection key={`9-${searchKey}`} defaultOpen={searching} icon="mic" title={t("modelSetupScreen.sections.voice")}>
              {(() => {
                // 0.1.125: Whisper (dictado sin internet) vive en Voz, con la
                // misma tarjeta y las mismas acciones que el resto del catálogo.
                const whisper = MODEL_CATALOG.filter((m) => m.kind === "speech");
                // Voz Kokoro: el modelo y las tres voces, con las mismas
                // tarjetas. La lectura la usa cuando están el modelo y la voz
                // del idioma de la app.
                const kokoroModel = kokoroModelAsset();
                const kokoroLang = kokoroLangFor(i18n.language);
                const kokoroVoice = kokoroLang ? kokoroVoiceAsset(kokoroLang) : undefined;
                const kokoroItems = [kokoroModel, ...kokoroVoiceAssets()].filter((m): m is CatalogModel => m !== undefined);
                return (
                  <VoiceSettings
                    kokoroReady={
                      !!kokoroModel &&
                      !!kokoroVoice &&
                      (getRow(kokoroModel)?.present ?? false) &&
                      (getRow(kokoroVoice)?.present ?? false) &&
                      // K-3 (auditoría en solo lectura, 2026-12-16): apartado
                      // tras dos fallos, lee la voz del sistema y el ajuste
                      // no puede decir que el texto no sale del teléfono.
                      !kokoroEngine.isSuspended()
                    }
                    kokoroCards={
                      kokoroItems.length > 0 ? (
                        <>
                          {kokoroItems.map((item) => (
                            <CatalogItemCard
                              key={item.id}
                              item={item}
                              row={getRow(item)}
                              isActive={false}
                              onDownload={download}
                              onUse={useModel}
                              onRemove={remove}
                              onDiscardPartial={discardPartial}
                              activating={false}
                              busy={activatingId !== null}
                            />
                          ))}
                        </>
                      ) : undefined
                    }
                    whisperPresent={whisper.some((m) => getRow(m)?.present)}
                    whisperCard={
                      <>
                        {whisper.map((item) => (
                          <CatalogItemCard
                            key={item.id}
                            item={item}
                            row={getRow(item)}
                            isActive={false}
                            onDownload={download}
                            onUse={useModel}
                            onRemove={remove}
                            onDiscardPartial={discardPartial}
                            activating={false}
                            busy={activatingId !== null}
                          />
                        ))}
                      </>
                    }
                  />
                );
              })()}
            </AccordionSection>
          )}
        </SettingsGroup>
        <SettingsGroup heading={searching ? null : t("settingsGroups.backup")}>
          {match(t("backup.screenTitle"), t("settingsSearch.words.backup"), ...BACKUP_ACTIONS.map((a) => t(a.label)), t("backup.restoreWithKeyButton"), t("backup.showKey"), t("backup.rotateKey"), t("settingsMore.openBackupKey"), t("memoryExport.title"), t("memoryExport.exportButton"), t("memoryExport.importButton")) && (
            <AccordionSection key={`104-${searchKey}`} defaultOpen={searching} icon="backup" title={t("backup.screenTitle")}>
              <View style={styles.recoveryContainer}>
                {/* BACKUP 2026-10-07: respaldo y restauración de la base cifrada. */}
                <View style={styles.recoveryCard}>
                  <View style={styles.recoveryHeader}>
                    <NidoIcon name="security" size={18} />
                    <Text style={styles.recoveryTitle}>{t("backup.screenTitle")}</Text>
                  </View>
                  <Text style={styles.recoveryDesc}>
                    {t("backup.sectionDesc")}
                  </Text>
                  {/* Mientras NIDO trabaja, el botón tocado gira y los demás esperan:
                      comprobar un respaldo grande lleva unos segundos, y sin señal
                      parecía que el toque no había hecho nada. */}
                  {BACKUP_ACTIONS.map(({ id, label }) => (
                    <Pressable
                      key={id}
                      style={[styles.wizardBtn, styles.backupButton, backupBusy !== null && backupBusy !== id && styles.modalConfirmBtnDisabled]}
                      onPress={() => void runBackupAction(id)}
                      disabled={backupBusy !== null}
                      accessibilityRole="button"
                      accessibilityLabel={t(label)}
                      accessibilityState={{ disabled: backupBusy !== null, busy: backupBusy === id }}
                    >
                      {backupBusy === id ? (
                        <ActivityIndicator color={colors.text.primary} size="small" />
                      ) : (
                        <Text style={styles.wizardBtnText}>{t(label)}</Text>
                      )}
                    </Pressable>
                  ))}
                  <Pressable
                    style={[styles.wizardBtn, styles.backupButton, backupBusy !== null && styles.modalConfirmBtnDisabled]}
                    onPress={() => setRestoreKeyVisible(true)}
                    disabled={backupBusy !== null}
                    accessibilityRole="button"
                    accessibilityLabel={t("backup.restoreWithKeyButton")}
                  >
                    <Text style={styles.wizardBtnText}>{t("backup.restoreWithKeyButton")}</Text>
                  </Pressable>
                  {/* 2026-12-05: la memoria como archivo cifrado con age,
                      que se abre fuera de NIDO (docs/MEMORY_EXPORT.md). */}
                  {memoryExport.card}
                </View>
                <View style={styles.recoveryCard}>
                  <Text style={styles.recoveryDesc}>{t("settingsMore.backupKeyDesc")}</Text>
                  <Pressable style={styles.wizardBtn} onPress={() => setShowBackupScreen(true)} accessibilityRole="button" accessibilityLabel={t("settingsMore.openBackupKey")}>
                    <Text style={styles.wizardBtnText}>{t("settingsMore.openBackupKey")}</Text>
                  </Pressable>
                </View>
              </View>
            </AccordionSection>
          )}
        </SettingsGroup>
        <SettingsGroup heading={searching ? null : t("settingsGroups.diagnostics")}>
          {match(t("modelSetupScreen.sections.telemetry"), t("settingsSearch.words.metrics"), t("settingsMore.openTelemetry"), t("executionTelemetry.title")) && (
            <AccordionSection key={`10-${searchKey}`} defaultOpen={searching} icon="telemetry" title={t("modelSetupScreen.sections.telemetry")}>
              {(props as OptionalProps).onOpenTelemetry && (
                <View style={styles.guideCard}>
                <Text style={styles.guideBody}>{t("settingsMore.openTelemetryDesc")}</Text>
                <Pressable style={styles.wizardBtn} onPress={(props as OptionalProps).onOpenTelemetry} accessibilityRole="button" accessibilityLabel={t("settingsMore.openTelemetry")}>
                  <Text style={styles.wizardBtnText}>{t("settingsMore.openTelemetry")}</Text>
                </Pressable>
              </View>
              )}
              <UsageStatsContent />
            </AccordionSection>
          )}
          {match(t("settingsMore.crashSection"), t("settingsSearch.words.crash"), t("crashReport.title")) && (
            <AccordionSection key={`105-${searchKey}`} defaultOpen={searching} icon="error" title={t("settingsMore.crashSection")}>
              <CrashReportCard />
            </AccordionSection>
          )}
          {/* Pulido 2026-12-08: la comprobación de seguridad y el registro
              de red vivían en el grupo de Seguridad; son diagnóstico, y
              aquí quedan junto a las mediciones y los fallos. Nada se
              quita: la sección es la misma, con las mismas tarjetas, y su
              match suma el nombre del grupo nuevo para seguir
              encontrándola también por él. */}
          {match(t("settingsMore.checkSection"), t("settingsSearch.words.check"), t("securityStatus.title"), t("securityStatus.run"), t("networkLog.title"), t("settingsGroups.diagnostics")) && (
            <AccordionSection key={`101-${searchKey}`} defaultOpen={searching} icon="success" title={t("settingsMore.checkSection")}>
              <SecurityStatusCard />
              <NetworkAuditCard />
            </AccordionSection>
          )}
        </SettingsGroup>
        <SettingsGroup heading={searching ? null : t("settingsGroups.help")}>
          {match(t("guide.helpSection"), t("settingsSearch.words.help"), t("guide.helpButton")) && (
            <AccordionSection key={`11-${searchKey}`} defaultOpen={searching} icon="compass" title={t("guide.helpSection")}>
              <View style={styles.guideCard}>
                <Text style={styles.guideBody}>{t("guide.helpBody")}</Text>
                <Pressable
                  style={styles.wizardBtn}
                  onPress={() => (props as { onOpenGuide?: () => void }).onOpenGuide?.()}
                  accessibilityRole="button"
                  accessibilityLabel={t("guide.helpButton")}
                >
                  <Text style={styles.wizardBtnText}>{t("guide.helpButton")}</Text>
                </Pressable>
              </View>
            </AccordionSection>
          )}
          {match(t("settingsMore.aboutSection"), t("settingsSearch.words.about"), t("modelSetupScreen.recovery.wizardTitle"), t("modelSetupScreen.recovery.wizardButton"), t("settingsMore.openAbout"), t("aboutScreen.licensesTitle")) && (
            <AccordionSection key={`106-${searchKey}`} defaultOpen={searching} icon="info" title={t("settingsMore.aboutSection")}>
              <View style={styles.recoveryContainer}>
                {/* Setup Wizard Shortcut */}
                <View style={styles.recoveryCard}>
                  <View style={styles.recoveryHeader}>
                    <NidoIcon name="wizard" size={18} />
                    <Text style={styles.recoveryTitle}>{t("modelSetupScreen.recovery.wizardTitle")}</Text>
                  </View>
                  <Text style={styles.recoveryDesc}>{t("modelSetupScreen.recovery.wizardDesc")}</Text>
                  <Pressable
                    style={styles.wizardBtn}
                    onPress={() => onRelaunchWizard?.()}
                    disabled={!onRelaunchWizard}
                    accessibilityRole="button"
                    accessibilityLabel={t("modelSetupScreen.recovery.wizardButton")}
                    accessibilityState={{ disabled: !onRelaunchWizard }}
                  >
                    <Text style={styles.wizardBtnText}>{t("modelSetupScreen.recovery.wizardButton")}</Text>
                  </Pressable>
                </View>

              </View>
              {(props as OptionalProps).onOpenAbout && (
                <View style={styles.guideCard}>
                <Text style={styles.guideBody}>{t("settingsMore.aboutDesc")}</Text>
                <Pressable style={styles.wizardBtn} onPress={(props as OptionalProps).onOpenAbout} accessibilityRole="button" accessibilityLabel={t("settingsMore.openAbout")}>
                  <Text style={styles.wizardBtnText}>{t("settingsMore.openAbout")}</Text>
                </Pressable>
              </View>
              )}
            </AccordionSection>
          )}
        </SettingsGroup>
        <SettingsGroup heading={searching ? null : t("settingsGroups.danger")}>
          {match(t("settingsGroups.danger"), t("settingsMore.eraseSection"), t("settingsSearch.words.danger"), t("modelSetupScreen.recovery.dangerButton")) && (
            <AccordionSection key={`107-${searchKey}`} defaultOpen={searching} icon="warning" title={t("settingsMore.eraseSection")}>
              <View style={styles.recoveryContainer}>
                {/* Danger Zone Card */}
                <View style={styles.dangerZoneCard}>
                  <View style={styles.dangerHeader}>
                    <View style={styles.dangerBadge}>
                      <Text style={styles.dangerBadgeText}>{t("modelSetupScreen.recovery.dangerBadge")}</Text>
                    </View>
                  </View>
                  <Text style={styles.dangerDesc}>{t("modelSetupScreen.recovery.dangerDesc")}</Text>
                  <Pressable
                    style={styles.dangerActionBtn}
                    onPress={() => {
                      impact(ImpactFeedbackStyle.Heavy);
                      setDangerModalVisible(true);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={t("modelSetupScreen.recovery.dangerButton")}
                    accessibilityHint={t("modelSetupScreen.recovery.dangerDesc")}
                  >
                    <Text style={styles.dangerActionBtnText}>{t("modelSetupScreen.recovery.dangerButton")}</Text>
                  </Pressable>
                </View>

              </View>
            </AccordionSection>
          )}
        </SettingsGroup>
        {searching && matched === 0 && (
          <Text style={styles.searchEmpty}>{t("settingsSearch.empty", { query: settingsQuery.trim() })}</Text>
        )}
      </ScrollView>

      {/* A1: restaurar con la clave del respaldo.
          0.1.32: capa de esta misma ventana (con FLAG_SECURE), no un <Modal>
          (ventana aparte sin la protección): aquí se ESCRIBE la clave del
          respaldo y no debe salir en capturas, grabaciones ni en Recientes.
          Mismo arreglo que BackupKeyModal (0.1.29, M-1). */}
      {restoreKeyVisible && (
        <View style={[styles.modalBackdrop, styles.inWindowOverlay]} accessibilityViewIsModal>
          <View style={styles.modalCard}>
            <Text accessibilityRole="header" style={styles.modalTitle}>{t("backup.restoreWithKeyTitle")}</Text>
            <Text style={styles.modalSubtitle}>{t("backup.restoreWithKeyBody")}</Text>
            <TextInput
              style={styles.restoreKeyInput}
              value={restoreKeyText}
              maxLength={200}
              onChangeText={setRestoreKeyText}
              placeholder={t("backup.keyPlaceholder")}
              placeholderTextColor={colors.text.muted}
              autoCapitalize="none"
              autoCorrect={false}
              // SN-7 (auditoría 2026-12-23): aquí se escribe o se pega la
              // clave de cifrado. Como el campo de la clave de la memoria
              // (MemoryExportCard): teclado de incógnito (PrivateTextInput),
              // sin autorrelleno ni oferta de guardarla, sin corrector.
              autoComplete="off"
              importantForAutofill="no"
              spellCheck={false}
              multiline
              accessibilityLabel={t("backup.keyPlaceholder")}
            />
            <View style={styles.modalActions}>
              <Pressable
                style={[styles.modalCancelBtn, restoreKeyBusy && styles.modalConfirmBtnDisabled]}
                onPress={() => {
                  setRestoreKeyVisible(false);
                  setRestoreKeyText("");
                }}
                disabled={restoreKeyBusy}
                accessibilityRole="button"
                accessibilityLabel={t("backup.cancel")}
              >
                <Text style={styles.modalCancelText}>{t("backup.cancel")}</Text>
              </Pressable>
              <Pressable
                style={styles.restoreKeyConfirm}
                onPress={() => void handleRestoreWithKey()}
                disabled={restoreKeyBusy}
                accessibilityRole="button"
                accessibilityLabel={t("backup.chooseFile")}
                accessibilityState={{ disabled: restoreKeyBusy, busy: restoreKeyBusy }}
              >
                {restoreKeyBusy ? (
                  <ActivityIndicator color={kc.buttonPrimaryText} size="small" />
                ) : (
                  <Text style={styles.modalConfirmText}>{t("backup.chooseFile")}</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      )}

      {/* High-Impact Danger Confirmation Modal */}
      <Modal
        visible={dangerModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setDangerModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalIconCircle}>
              <NidoIcon name="warning" size={22} />
            </View>
            <Text accessibilityRole="header" style={styles.modalTitle}>{t("modelSetupScreen.dangerModal.title")}</Text>
            <Text style={styles.modalSubtitle}>{t("modelSetupScreen.dangerModal.subtitle")}</Text>

            {/* Itemized consequences list */}
            <View style={styles.consequencesBox}>
              <Text style={styles.consequencesHeader}>{t("modelSetupScreen.dangerModal.consequencesHeader")}</Text>
              <View style={styles.consequenceItem}>
                <Text style={styles.consequenceBullet}>•</Text>
                <Text style={styles.consequenceText}>{t("modelSetupScreen.dangerModal.consequenceModels")}</Text>
              </View>
              <View style={styles.consequenceItem}>
                <Text style={styles.consequenceBullet}>•</Text>
                <Text style={styles.consequenceText}>{t("modelSetupScreen.dangerModal.consequenceEmbeddings")}</Text>
              </View>
              <View style={styles.consequenceItem}>
                <Text style={styles.consequenceBullet}>•</Text>
                <Text style={styles.consequenceText}>{t("modelSetupScreen.dangerModal.consequenceHistory")}</Text>
              </View>
            </View>

            <View style={styles.modalActions}>
              <Pressable
                style={styles.modalCancelBtn}
                onPress={() => setDangerModalVisible(false)}
                disabled={resetting}
                accessibilityRole="button"
                accessibilityLabel={t("common.cancel")}
                accessibilityState={{ disabled: resetting }}
              >
                <Text style={styles.modalCancelText}>{t("common.cancel")}</Text>
              </Pressable>
              <Pressable
                style={[styles.modalConfirmBtn, resetting && styles.modalConfirmBtnDisabled]}
                onPress={handleExecuteReset}
                disabled={resetting}
                accessibilityRole="button"
                accessibilityLabel={t("modelSetupScreen.dangerModal.confirm")}
                accessibilityHint={t("modelSetupScreen.dangerModal.consequenceHistory")}
                accessibilityState={{ disabled: resetting, busy: resetting }}
              >
                {resetting ? (
                  <ActivityIndicator color={kc.buttonDangerText} size="small" />
                ) : (
                  <Text style={styles.modalDangerText}>{t("modelSetupScreen.dangerModal.confirmButton")}</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {toast && <Toast message={toast} onHide={() => setToast(null)} />}
      {/* 0.1.29 (M-1): la clave se muestra en una capa de esta misma
          ventana (con FLAG_SECURE), montada en la raíz de la pantalla. */}
      <BackupKeyModal
        dek={backupKeyModal?.dek ?? null}
        dest={backupKeyModal?.dest ?? ""}
        onClose={() => setBackupKeyModal(null)}
      />
      {memoryExport.layer}
    </View>
  );
}

const getStyles = (colors: Colors, typography: Typography) => {
  const ui = makeSurfaces(colors, typography);
  const k = kitColors(colors.id);
  return StyleSheet.create({
  screenTitle: { ...typography.ui.headline, color: colors.text.heading, paddingHorizontal: calmSpacing.comfortable, paddingTop: 14, paddingBottom: 4 },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 48,
    marginHorizontal: 16,
    marginTop: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border.default,
    backgroundColor: colors.bg.surface,
  },
  searchInput: { flex: 1, ...typography.ui.body, color: colors.text.primary, paddingVertical: 8 },
  searchClear: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  searchEmpty: { ...typography.ui.body, color: colors.text.secondary, textAlign: "center", marginTop: 24 },
  container: ui.page,
  accordionScroll: {
    paddingBottom: calmSpacing.generous,
  },
  sectionHeading: {
    ...ui.sectionLabel,
    marginHorizontal: calmSpacing.comfortable + 4,
    marginTop: calmSpacing.airy,
    marginBottom: calmSpacing.cozy,
  },
  list: {
    paddingHorizontal: calmSpacing.comfortable,
    gap: calmSpacing.cozy,
  },
  themeSectionWrapper: {
    paddingHorizontal: calmSpacing.comfortable,
    paddingVertical: calmSpacing.tight,
  },
  note: { ...typography.ui.caption, color: colors.text.secondary, marginTop: 2, paddingHorizontal: calmSpacing.comfortable },
  recoveryContainer: {
    padding: calmSpacing.comfortable,
    gap: calmSpacing.comfortable,
  },
  recoveryCard: ui.card,
  recoveryHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  // Auditoría UI (2026-12-15): texto junto a un icono en fila; sin encogerse, al envolver se salía por la derecha.
  recoveryTitle: { ...typography.ui.body, color: colors.text.heading, fontWeight: "700", flexShrink: 1 },
  recoveryDesc: ui.caption,
  guideCard: { gap: 10, paddingHorizontal: 16, paddingBottom: 12 },
  guideBody: ui.caption,
  wizardBtn: ui.secondaryButton,
  wizardBtnText: ui.secondaryButtonText,
  dangerZoneCard: { ...ui.card, backgroundColor: k.dangerSoft, borderColor: k.danger },
  dangerHeader: {
    flexDirection: "row",
    alignItems: "center",
  },
  dangerBadge: {
    backgroundColor: k.dangerSoft,
    borderRadius: calmRadii.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  dangerBadgeText: { ...typography.ui.micro, color: k.dangerText, fontWeight: "700" },
  dangerDesc: ui.caption,
  dangerActionBtn: ui.dangerButton,
  dangerActionBtnText: ui.dangerButtonText,
  // 0.1.32: capa a pantalla completa dentro de la ventana de la actividad.
  inWindowOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1000,
    elevation: 1000,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: colors.bg.modalOverlay,
    alignItems: "center",
    justifyContent: "center",
    padding: calmSpacing.airy,
  },
  modalCard: {
    width: "100%",
    maxWidth: 380,
    backgroundColor: colors.bg.card,
    borderRadius: 20,
    padding: calmSpacing.airy,
    alignItems: "center",
    gap: calmSpacing.cozy,
  },
  modalIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: k.dangerSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  modalTitle: { ...typography.ui.title, color: colors.text.heading, fontWeight: "700", textAlign: "center" },
  modalSubtitle: { ...typography.ui.caption, color: colors.text.secondary, textAlign: "center" },
  consequencesBox: { ...ui.inset, width: "100%", gap: 6, marginVertical: 4 },
  consequencesHeader: ui.sectionLabel,
  consequenceItem: {
    flexDirection: "row",
    gap: 6,
  },
  consequenceBullet: { color: k.dangerText, fontWeight: "700" },
  consequenceText: { ...typography.ui.caption, color: colors.text.secondary, flex: 1 },
  modalActions: {
    flexDirection: "row",
    gap: calmSpacing.cozy,
    width: "100%",
    marginTop: calmSpacing.tight,
  },
  modalCancelBtn: { ...ui.secondaryButton, flex: 1 },
  modalCancelText: ui.secondaryButtonText,
  modalConfirmBtn: { ...ui.primaryButton, flex: 1, backgroundColor: k.buttonDangerBg, borderColor: k.danger },
  restoreKeyInput: { ...ui.input, width: "100%", minHeight: 88, fontFamily: "monospace", textAlignVertical: "top" },
  restoreKeyConfirm: { ...ui.primaryButton, flex: 1 },
  backupButton: { marginTop: 8 },
  modalConfirmBtnDisabled: {
    opacity: 0.5,
  },
  modalConfirmText: ui.primaryButtonText,
  modalDangerText: { ...ui.primaryButtonText, color: k.buttonDangerText },
});
};
