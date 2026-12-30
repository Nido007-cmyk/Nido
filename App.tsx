/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { useEffect, useRef, useState } from "react";
import { StatusBar } from "expo-status-bar";
import { AppState, BackHandler, StyleSheet, ActivityIndicator, Text, View, useWindowDimensions } from "react-native";
import { Pressable } from "./src/ui/components/Pressable";
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import i18n from "./src/i18n";
import { LanguageProvider } from "./src/i18n/LanguageContext";
import { ChatScreen } from "./src/ui/ChatScreen";
import { ModelSetupScreen } from "./src/ui/ModelSetupScreen";
import { EmergencyScreen } from "./src/ui/EmergencyScreen";
import { GuideLibraryScreen } from "./src/ui/GuideLibraryScreen";
import type { GuideTarget } from "./src/ui/library/useGuideSections";
import { HandoffScreen } from "./src/ui/HandoffScreen";
import { UsbImportScreen } from "./src/ui/UsbImportScreen";
import { usbWaiting } from "./src/models/usbSession";
import type { UsbNote } from "./src/models/usbImport";
import { ReadingColumn } from "./src/ui/ReadingColumn";
// DEV-ONLY: V42 idle character PoC (Phase 1, Option D). Removable: delete
// src/ui/dev/ + assets/poc/ and the __DEV__ block below.
// T-17 (0.1.99, P-40): SIN import estático a propósito — con él, el
// módulo entraba en el grafo de Metro del release aunque su render
// viviera tras __DEV__. Se carga diferido en DevPreviewHost, que
// solo se monta dentro de la rama __DEV__.
import { ModelManager } from "./src/models/ModelManager";
import {
  verifyCatalogSignature,
  ManifestTrustError,
} from "./src/models/manifestTrust";
import { MODEL_CATALOG } from "./src/models/manifest";
import { MANIFEST_SIGNATURE_BASE64 } from "./src/models/manifestSignature";
import { ThemeProvider } from "./src/ui/theme";
import { AlertHost, Button, dismissAlerts, fontFace, resumeAlerts, useKit } from "./src/ui/kit";
import { ENTRY, setupEntriesFit } from "./src/ui/setupFit";
import { useDialogStyle } from "./src/ui/kit/dialogStyle";
import { NidoMascot } from "./src/ui/components/calm/NidoMascot";
import { provideReadingVoice } from "./src/ui/useReadAloud";
import { NidoIcon } from "./src/ui/components/icons/NidoIcon";
import { ensureBundledPacks } from "./src/services/packsInUse";
import { initHaptics } from "./src/services/haptics";
import { runStartupRoutines } from "./src/routines/startup";
import { wipeInterrupted, recoverInterruptedWipe } from "./src/services/appReset";
import { holdLaunchActions, onLaunchAction, relaunchApp, takeEmergencyLaunch } from "./src/services/launchActions";
import { initScreenCapture } from "./src/security/screenCapture";
import { sweepOrphanedCollectionExports } from "./src/services/documentImporter";
import { getDatabaseKeyHex, KeyLossError } from "./src/privacy/keyManager";
import { KeyLossRecoveryScreen } from "./src/ui/KeyLossRecoveryScreen";
import { routeStartupError } from "./src/ui/keyLossRecovery";
import {
  BiometricCancelled,
  BiometricUnavailable,
  ensureUnlocked,
  lockNow,
} from "./src/security/biometricGate";
import { isPermissionFlowActive, permissionAwayExpired } from "./src/p2p/permissionGuard";
import { loadFeatureFlags } from "./src/config/featureFlags";
import { followPhoneFormat } from "./src/utils/phoneFormatSync";
import { fontFamilies } from "./src/ui/theme/typography";

// Auditoría completa 2026-10-31 (F1 B-9): la carga arranca en el
// ámbito del módulo, pero nadie esperaba la promesa y la garantía
// quedaba en el aire: finishStartup, el embudo de todas las vías de
// arranque, espera featureFlagsReady antes de mostrar pantalla alguna.
// 0.1.46: los interruptores (saludo privado, v5, pánico…) se cargan al
// arrancar, antes de cualquier reconexión P2P: un handshake lee el de v5 de
// forma síncrona y no debe ver todavía los valores por defecto.
const featureFlagsReady: Promise<void> = loadFeatureFlags();

followPhoneFormat();

const modelManager = new ModelManager();

/**
 * C1-2026-10-06: ventana de gracia para "inactive" transitorio del sistema
 * (diálogos de permiso, llamadas entrantes, PiP...). Si la app vuelve a
 * "active" dentro de este plazo, no se re-bloquea. "background" real
 * siempre bloquea de inmediato.
 */
const TRANSIENT_INACTIVE_GRACE_MS = 3_000;

type Screen = "checking" | "wipe-recovering" | "wipe-blocked" | "startup-error" | "key-loss" | "vault-locked" | "locked" | "usb-import" | "required-setup" | "chat";

/**
 * T-17 (P-40): anfitrión de la pantalla dev del PoC V42. El require
 * vive DENTRO del componente, que solo se monta tras la puerta
 * __DEV__ del render: así el grafo estático de release no contiene
 * src/ui/dev ni assets/poc. En desarrollo se monta igual que antes.
 */
function DevPreviewHost({ onClose }: { onClose: () => void }) {
  const { CharacterPreviewScreen } = require("./src/ui/dev/CharacterPreviewScreen");
  return <CharacterPreviewScreen onClose={onClose} />;
}

/**
 * Pantalla de bloqueo: gate biométrico/PIN del sistema antes de mostrar
 * cualquier dato sensible. Es capa UX: el cifrado en reposo (SQLCipher +
 * Keystore) no depende de ella. Si el dispositivo no tiene nada enrolado,
 * se avisa de forma explícita y el usuario decide continuar (nunca bypass
 * silencioso).
 */
/**
 * Emergencia desde la pantalla de bloqueo, como en cualquier teléfono: los
 * números del país y las guías de primeros auxilios no son datos de nadie, y
 * quien ayuda puede no saber el PIN.
 */
function LockedEmergencyButton({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation();
  return (
    <Button
      label={t("emergency.title")}
      onPress={onPress}
      icon="emergency"
      variant="tertiary"
      style={styles.lockEmergency}
      testID="lock-open-emergency"
    />
  );
}

/** Guarda (u olvida) que se sigue sin puerta en un teléfono sin PIN ni huella. Nunca lanza. */
function rememberNoGate(accepted: boolean): void {
  void (async () => {
    const { getNoGateAccepted, setNoGateAccepted } = await import("./src/models/settings");
    if ((await getNoGateAccepted()) !== accepted) await setNoGateAccepted(accepted);
  })().catch((e: unknown) => {
    console.warn("[lock] noGateAccepted:", e instanceof Error ? e.message : e);
  });
}

function LockScreen({ onUnlocked, onOpenEmergency }: { onUnlocked: () => void; onOpenEmergency: () => void }) {
  const { t } = useTranslation();
  const kit = useKit();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [noGate, setNoGate] = useState(false);

  const tryUnlock = async () => {
    setBusy(true);
    setError(null);
    try {
      await ensureUnlocked(t("lockScreen.subtitle"));
      // El teléfono ya tiene con qué cerrar: si algún día lo quita, se vuelve a avisar.
      rememberNoGate(false);
      onUnlocked();
    } catch (e) {
      if (e instanceof BiometricUnavailable) {
        // Degradado explícito: el usuario decide, y una vez basta. Recién
        // instalada aún no hay nada que proteger: la primera pantalla era «NIDO
        // bloqueado» y un aviso. Se pregunta la siguiente vez, ya con datos.
        const { getGuideOnboardingDone, getNoGateAccepted } = await import("./src/models/settings");
        const [accepted, started] = await Promise.all([getNoGateAccepted().catch(() => false), getGuideOnboardingDone().catch(() => true)]);
        if (accepted || !started) return onUnlocked();
        setNoGate(true);
      } else if (e instanceof BiometricCancelled) {
        setError(t("lockScreen.cancelled"));
      } else {
        setError(t("lockScreen.failed"));
      }
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    tryUnlock();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <View style={[styles.centered, { backgroundColor: kit.c.bgPage }]}>
      <NidoMascot role="connection" size={150} mood={busy ? "thinking" : noGate ? "calm" : "asleep"} playful={false} />
      {/* Sin PIN ni huella no hay nada bloqueado: se dice eso, no «NIDO bloqueado». */}
      <Text accessibilityRole="header" style={[kit.text("titleLg"), styles.lockTitle, { color: kit.c.textPrimary }]}>
        {noGate ? t("lockScreen.noGateTitle") : t("lockScreen.title")}
      </Text>
      <Text style={[kit.text("body"), styles.lockSubtitle, { color: kit.c.textSecondary }]}>
        {noGate ? t("lockScreen.noGate") : t("lockScreen.subtitle")}
      </Text>
      {error && !noGate && (
        <Text style={[kit.text("body"), styles.lockWarning, { color: kit.c.dangerText }]}>{error}</Text>
      )}
      <Button
        label={
          busy
            ? t("lockScreen.unlocking")
            : noGate
              ? t("lockScreen.continueWithoutGate")
              : error
                ? t("lockScreen.retry")
                : t("lockScreen.unlock")
        }
        onPress={
          noGate
            ? () => {
                rememberNoGate(true);
                onUnlocked();
              }
            : tryUnlock
        }
        loading={busy}
        icon={noGate ? undefined : "lock"}
        style={styles.lockButton}
      />
      <LockedEmergencyButton onPress={onOpenEmergency} />
    </View>
  );
}

/**
 * HW-VAULT (docs/design/BLOQUEO_BIOMETRICO_REAL.md): desbloqueo REAL. La
 * llave de la base solo se abre con el PIN o la huella del dueño; sin eso,
 * los datos de NIDO no se pueden leer ni con la tablet en otras manos.
 */
function VaultLockScreen({
  onUnlocked,
  onKeyLost,
  onOpenEmergency,
}: {
  onUnlocked: () => void;
  onKeyLost: (message: string) => void;
  onOpenEmergency: () => void;
}) {
  const { t } = useTranslation();
  const kit = useKit();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const tryUnlock = async () => {
    setBusy(true);
    setError(null);
    try {
      const { unlockVault } = await import("./src/security/keyVault");
      await unlockVault({ title: t("lockScreen.title"), subtitle: t("lockScreen.subtitle") });
      const { markUnlockedNow } = await import("./src/security/biometricGate");
      markUnlockedNow();
      onUnlocked();
    } catch (e) {
      const code = (e as { code?: string } | null)?.code;
      if (code === "E_CANCELLED") setError(t("lockScreen.cancelled"));
      else if (code === "E_KEY_INVALIDATED") onKeyLost(t("vault.keyInvalidated"));
      // S6 (auditoría de Claude, verificada por la casa 2026-12-19):
      // E_NO_KEK (la KEK ya no está en el Keystore) y E_BLOB_CORRUPT
      // (el sobre con la DEK no se puede leer) caían en el else
      // genérico, cuyo único botón reintenta el mismo desbloqueo
      // imposible: pantalla de bloqueo sin salida. Son pérdida de
      // clave como E_KEY_INVALIDATED — la DEK no se puede desenvolver
      // en este aparato — así que van a la misma pantalla honesta de
      // recuperación (archivar las bases y restaurar con clave o
      // empezar de nuevo), con su propio texto.
      else if (code === "E_NO_KEK" || code === "E_BLOB_CORRUPT") onKeyLost(t("vault.keyUnusable"));
      else setError(t("lockScreen.failed"));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    tryUnlock();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <View style={[styles.centered, { backgroundColor: kit.c.bgPage }]}>
      <NidoMascot role="connection" size={150} mood={busy ? "thinking" : "asleep"} playful={false} />
      <Text accessibilityRole="header" style={[kit.text("titleLg"), styles.lockTitle, { color: kit.c.textPrimary }]}>{t("lockScreen.title")}</Text>
      <Text style={[kit.text("body"), styles.lockSubtitle, { color: kit.c.textSecondary }]}>{t("vault.lockSubtitle")}</Text>
      {error && <Text style={[kit.text("body"), styles.lockWarning, { color: kit.c.dangerText }]}>{error}</Text>}
      <Button
        label={busy ? t("lockScreen.unlocking") : t("lockScreen.unlock")}
        onPress={tryUnlock}
        loading={busy}
        icon="lock"
        style={styles.lockButton}
      />
      <LockedEmergencyButton onPress={onOpenEmergency} />
    </View>
  );
}

/**
 * Mejora de la auditoría 0.1.146: re-hash rotatorio de UN archivo
 * instalado (src/models/modelReverify.ts), unos minutos después de
 * arrancar, solo si el teléfono está cargando y no hay una respuesta en
 * curso. Se cancela si la app pasa a segundo plano. Nunca bloquea nada.
 */
const REVERIFY_DELAY_MS = 3 * 60 * 1000;
function scheduleRotatingReverify(onCorrupt: () => void): void {
  setTimeout(() => {
    void (async () => {
      const controller = new AbortController();
      const sub = AppState.addEventListener("change", (st) => {
        if (st !== "active") controller.abort();
      });
      try {
        const [{ reverifyOneInstalled }, RamMonitor, { llamaEngine }] = await Promise.all([
          import("./src/models/modelReverify"),
          import("ram-monitor"),
          import("./src/inference/LlamaEngine"),
        ]);
        const outcome = await reverifyOneInstalled({
          catalog: MODEL_CATALOG,
          charging: () => {
            try {
              return RamMonitor.getBatteryStatus?.()?.charging === true;
            } catch {
              return false;
            }
          },
          busy: () => llamaEngine.isGenerating(),
          signal: controller.signal,
        });
        if (outcome.kind !== "skipped") console.log("[startup] re-verificación rotatoria:", JSON.stringify(outcome));
        // Auditoría 2026-12-15 (MF11): el archivo dañado ya se borró; la
        // app tiene que enterarse para no dejar el chat sobre un modelo
        // que no existe.
        if (outcome.kind === "corrupt") onCorrupt();
      } catch (e) {
        console.warn("[startup] re-verificación rotatoria:", e instanceof Error ? e.message : String(e));
      } finally {
        sub.remove();
      }
    })();
  }, REVERIFY_DELAY_MS);
}

function AppContent() {
  const [screen, setScreen] = useState<Screen>("checking");
  const [modelsReady, setModelsReady] = useState(false);
  // En el asistente se elige idioma, y con él el buscador: al llegar al chat,
  // las guías que trae la app van en su variante.
  useEffect(() => {
    if (screen === "chat") void ensureBundledPacks();
  }, [screen]);
  // Lo que mandó una computadora por el cable y todavía no se guarda (usbImport.ts).
  const [usbNote, setUsbNote] = useState<UsbNote | null>(null);
  // R13: si la recuperación de un wipe interrumpido falla, la app no entra
  // en estado normal: se muestra el error y la opción de reintentar.
  const [wipeError, setWipeError] = useState<string | null>(null);
  // N4-RECOVERY-UI: el Keystore perdido/degradado debe emerger como la
  // pantalla honesta de recovery — nunca un crash genérico, un fallback
  // silencioso ni un falso first-run. La resolución de la DEK ya se intenta
  // de forma perezosa al arrancar (runStartupRoutines); esta comprobación
  // solo enruta el error tipado a la pantalla explícita.
  const [keyLossError, setKeyLossError] = useState<KeyLossError | null>(null);
  // DEV-ONLY PoC flag. Always false in release builds (__DEV__ gate below);
  // production home/chat flow is untouched.
  const [devPreview, setDevPreview] = useState(false);
  // Lector de guías como documentos (2026-11-08): capa propia sobre el
  // wizard o el chat. Abrirla no monta ChatScreen ni carga el modelo: la
  // lectura de guías solo usa el almacén local de packs.
  const [libraryOpen, setLibraryOpen] = useState<GuideTarget | "all" | null>(null);
  // 0.1.95: Emergencia antes del modelo. En el asistente de instalación, y
  // desde la 0.1.157 también con NIDO bloqueado, la pestaña de Emergencia
  // (números comprobados del país, llamar, práctica de RCP) se abre como capa
  // propia, igual que la biblioteca: no monta ChatScreen ni carga el modelo.
  const [emergencyOpen, setEmergencyOpen] = useState(false);
  /** «Recibir de otro NIDO» desde el asistente de inicio. */
  const [receiveOpen, setReceiveOpen] = useState(false);
  // Al salir de las pantallas desbloqueadas (re-bloqueo, pérdida de
  // clave, error de arranque) la biblioteca se cierra de verdad, no
  // solo se deja de pintar: sin este reseteo, al desbloquear de nuevo
  // la capa reaparecía sola sobre el wizard sin que el usuario la
  // abriera (defecto cazado por la prueba de integración de App del
  // 2026-11-08, «al re-bloquear…»).
  // Con NIDO bloqueado las dos se pueden abrir después, desde Emergencia.
  useEffect(() => {
    if (screen !== "chat" && screen !== "required-setup") setLibraryOpen(null);
    // Al chat sí pasa: él la enseña en su pestaña (startOnEmergency).
    if (screen !== "required-setup" && screen !== "chat") setEmergencyOpen(false);
  }, [screen]);
  const isLocked = screen === "locked" || screen === "vault-locked";
  useEffect(() => {
    if (screen === "chat" || screen === "required-setup") resumeAlerts();
  }, [screen]);
  // La tecla Atrás de Android cierra la capa de Emergencia y vuelve a la
  // pantalla de debajo, en vez de sacar a la persona de la app. La hoja de
  // países, si está abierta, es un Modal y se cierra antes por sí sola. La
  // biblioteca atiende la tecla ella misma (GuideLibraryScreen).
  useEffect(() => {
    if (!emergencyOpen) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setEmergencyOpen(false);
      return true;
    });
    return () => sub.remove();
  }, [emergencyOpen]);
  // SOS del widget: con NIDO bloqueado o sin modelo, la emergencia se abre igual
  // que con su botón. Con el chat delante, la abre el chat en su pestaña.
  useEffect(() => {
    if (!isLocked && screen !== "required-setup") return;
    const look = () => {
      if (takeEmergencyLaunch()) setEmergencyOpen(true);
    };
    look();
    const off = onLaunchAction(look);
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") look();
    });
    return () => {
      off();
      sub.remove();
    };
  }, [isLocked, screen]);
  const { t } = useTranslation();
  const kit = useKit();
  // Con la letra grande, «Leer las guías» no cabía al lado de «Emergencia»: cada una en su fila.
  const win = useWindowDimensions();
  const setupSideBySide = setupEntriesFit({ width: win.width, fontSize: Number(kit.text("body").fontSize), fontScale: win.fontScale, labels: [t("emergency.title"), t("guideLibrary.open")] });
  useDialogStyle();
  const insets = useSafeAreaInsets();
  // Lo que queda debajo de una capa tampoco se lee: sin esto, el lector de
  // pantalla seguía recorriendo el asistente por detrás de Emergencia.
  const under = libraryOpen !== null || emergencyOpen || (receiveOpen && screen === "required-setup") ? ("no-hide-descendants" as const) : ("auto" as const);
  const screenRef = useRef(screen);
  screenRef.current = screen;
  // C1-2026-10-06: timestamp del último "inactive" para la ventana de gracia
  // de overlays transitorios del sistema.
  const lastInactiveAtRef = useRef(0);
  // HW-VAULT nivel B ("máxima seguridad"): momento en que NIDO pasó a
  // segundo plano y temporizador que lo cierra por completo.
  const strictBackgroundAtRef = useRef(0);
  const strictTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Auditoría 2026-12-15 (MS6): salida a segundo plano durante un flujo de permiso.
  const permissionAwayAtRef = useRef(0);

  /**
   * Auditoría 2026-12-15 (MF11): si la verificación de fondo borra un
   * modelo necesario cuando la persona ya desbloqueó, el chat se quedaba
   * abierto sobre un modelo que ya no existe y cada mensaje fallaba. Ahora
   * la app vuelve al asistente de modelos, que ofrece descargarlo otra vez.
   */
  const leaveChatForMissingModel = () => {
    setModelsReady(false);
    if (screenRef.current === "chat") setScreen("required-setup");
  };

  /** Desbloqueado: lo que llegó por USB va antes que el asistente o el chat. */
  const enterApp = async () => {
    const note = await usbWaiting();
    if (screenRef.current !== "locked") return; // se volvió a bloquear mientras se miraba la carpeta
    setUsbNote(note);
    setScreen(note ? "usb-import" : modelsReady ? "chat" : "required-setup");
  };

  /**
   * De vuelta sin pasar por el bloqueo. En un teléfono recién instalado, el
   * aviso de permiso de notificaciones evita el bloqueo, y lo que la computadora
   * mandaba se quedaba esperando un desbloqueo que no llegaba (tablet emulada).
   */
  const lookForUsb = async () => {
    const open = () => screenRef.current === "chat" || screenRef.current === "required-setup";
    if (!open()) return;
    const note = await usbWaiting();
    if (!note || !open()) return;
    setUsbNote(note);
    setScreen("usb-import");
  };

  /** Lo de USB quedó en su sitio, o se dejó para luego. */
  const leaveUsbImport = async () => {
    const ready = await modelManager.requiredModelsPresentBySize().catch(() => false); // silencio-justificado: sin poder leer los modelos, el asistente lo explica y ofrece bajarlos
    setModelsReady(ready);
    setUsbNote(null);
    setScreen(ready ? "chat" : "required-setup");
  };

  /** Arranque normal: rutinas, modelos y gate biométrico. */
  const finishStartup = async () => {
    // F1 B-9: los interruptores deben estar hidratados antes de entrar
    // en la app; loadFeatureFlags nunca lanza (fail-open a defaults).
    await featureFlagsReady;
    initHaptics();
    // Historial de acciones del agente: guardarlo en la base cifrada.
    // CM-2 (auditoría 2026-12-06): ya no se traga el fallo en silencio —
    // se reintenta una vez y, si sigue fallando, queda registrado en el
    // diagnóstico local y marcado en el estado de startupBackground.
    void (async () => {
      const { startActionLogPersistenceWithRetry } = await import("./src/services/startupBackground");
      await startActionLogPersistenceWithRetry(async () => {
        const m = await import("./src/agent/actionLogStore");
        m.startActionLogPersistence();
      });
    })().catch((e: unknown) => {
      // Auditoría 0.1.138 (H-09): ni el import de la política puede fallar en silencio.
      console.warn("[startup] registro de acciones:", e instanceof Error ? e.message : String(e));
    });
    // Permisos del agente: cargar las herramientas que el usuario apagó.
    // H-10 (decisión del dueño): falla cerrado. Hasta que la lista se lee,
    // y si no se puede leer tras un reintento, todas las herramientas
    // cuentan como apagadas; CM-2: el fallo queda en el diagnóstico local.
    void (async () => {
      const { loadDisabledToolsWithDiagnostic } = await import("./src/services/startupBackground");
      await loadDisabledToolsWithDiagnostic(
        async () => {
          const m = await import("./src/models/settings");
          return m.getDisabledToolNames();
        },
        async (names) => {
          const { setDisabledTools } = await import("./src/agent/tools/toolPermissions");
          setDisabledTools(names);
        },
        async () => {
          const { markToolPermissionsUnreadable } = await import("./src/agent/tools/toolPermissions");
          markToolPermissionsUnreadable();
        },
      );
    })().catch((e: unknown) => {
      console.warn("[startup] herramientas deshabilitadas:", e instanceof Error ? e.message : String(e));
    });
    // Rutinas proactivas locales: notificaciones, vencidos, resumen diario.
    runStartupRoutines();
    // Auditoría 2026-12-15 (MS3): copias en claro que el selector de
    // archivos dejó en la caché si la app se cerró a medias.
    void import("./src/services/pickedFileCleanup")
      .then((m) => m.purgePickerCache())
      .catch(() => undefined); // silencio-justificado: limpieza de mejor esfuerzo
    void import("./src/papers/paperSource")
      .then((m) => m.purgePaperPhotos())
      .catch(() => undefined); // silencio-justificado: limpieza de mejor esfuerzo
    try {
      // Meta #2 (update integrity): el catálogo de descargas debe estar
      // firmado por la clave de manifiestos de NIDO antes de confiar en sus
      // URLs/pins. Fail-closed con mensaje claro — nunca crash silencioso.
      verifyCatalogSignature(MODEL_CATALOG, MANIFEST_SIGNATURE_BASE64);
      // 0.1.95: los packs de primer arranque (guías esenciales y números de
      // emergencia) se instalan desde el APK, verificados contra el
      // catálogo recién comprobado. Sin red y sin modelo. Nunca bloquea
      // el arranque: si falla, la app sigue como en la 0.1.94.
      await ensureBundledPacks();
      // Auditoría 0.1.146 (C-02): la pantalla de bloqueo ya no espera a
      // re-hashear los modelos. Decide con los tamaños; la verificación
      // de bytes corre detrás y la carga del modelo sigue fallando cerrado
      // (assertTrustedModelFile) si los bytes no son los verificados.
      const ready = await modelManager.requiredModelsPresentBySize();
      setModelsReady(ready);
      setScreen("locked"); // el gate biométrico va antes de mostrar datos
      if (ready) {
        void modelManager
          .requiredModelsPresent()
          .then((verified) => {
            // Un archivo que no pasó la verificación ya se borró en
            // statusOf: el desbloqueo lleva al asistente, no al chat.
            if (!verified) leaveChatForMissingModel();
          })
          .catch((e: unknown) => {
            console.warn("[startup] verificación de modelos en segundo plano:", e instanceof Error ? e.message : String(e));
          });
      }
      scheduleRotatingReverify(() => {
        void modelManager
          .requiredModelsPresentBySize()
          .then((stillReady) => {
            if (!stillReady) leaveChatForMissingModel();
          })
          .catch(() => leaveChatForMissingModel());
      });
    } catch (e) {
      // GAP-1 fix: si requiredModelsPresent() lanza (error de filesystem),
      // no quedarse en spinner infinito — mostrar error honesto con retry.
      // ManifestTrustError cae aquí también: mensaje claro, sin bypass.
      setWipeError(e instanceof Error ? e.message : String(e));
      setScreen("startup-error");
    }
  };

  /**
   * FIX 2026-10-09 (CR-2): verificar si hay un staging de rekey pendiente
   * de un crash anterior. Si el rekey se interrumpió, completar la
   * recuperación antes de abrir la DB.
   *
   * Auditoría completa 2026-10-31 (F3-01): esta comprobación vivía SOLO
   * dentro de runWipeRecovery, así que un corte a mitad de
   * rotateAllDatabaseKeys sin borrado de por medio dejaba las bases con
   * la DEK nueva y el Keystore con la vieja, sin ruta de recuperación en
   * el arranque normal, aunque el propio keyRotation.ts dice de esta
   * función que «debe llamarse al arranque». Ahora la llaman las dos
   * vías de arranque (normal y recuperación de borrado).
   */
  const recoverStaleRekeyIfAny = async () => {
    try {
      const { checkStaleRekeyStaging } = await import("./src/security/keyRotation");
      const FS = await import("expo-file-system/legacy");
      const stagingPath = `${FS.documentDirectory}rekey-staging.json`;
      const { openSqlite } = await import("./src/utils/openSqlite");
      const { applyDatabaseKey } = await import("./src/privacy/keyManager");
      const result = await checkStaleRekeyStaging(
        stagingPath,
        async (dekHex: string) => {
          // HW-VAULT: por keyManager, que la envuelve si la bóveda está activa
          // (escribir "nido_db_key" a mano dejaría la DEK en claro y el blob viejo).
          const { storeDatabaseKeyHex } = await import("./src/privacy/keyManager");
          await storeDatabaseKeyHex(dekHex);
        },
        async (path: string, dekHex: string) => {
          const db = await openSqlite(path);
          await applyDatabaseKey(db as any, dekHex, "rekey-recovery");
          return {
            exec: async (sql: string) => { await (db as any).execAsync(sql); },
            close: async () => { await (db as any).closeAsync(); },
          };
        }
      );
      if (result.recovered) {
        console.log("[startup] Rekey interrumpido recuperado.");
      }
    } catch (e) {
      // Si la recuperación falla, no bloquear el arranque — el usuario puede
      // rotar manualmente desde BackupScreen. Log para diagnóstico.
      console.warn("[startup] checkStaleRekeyStaging falló:", e instanceof Error ? e.message : e);
    }
  };

  /**
   * R13: un Clear All Data interrumpido (Android mató el proceso a mitad)
   * debe reanudarse y verificarse ANTES de que cualquier rutina toque las
   * bases, los modelos o la UI normal. Si la recuperación falla, fail
   * closed: no se entra al estado normal con restos a medias.
   */
  const runWipeRecovery = async () => {
    setWipeError(null);
    setScreen("wipe-recovering");
    try {
      await recoverInterruptedWipe();
    } catch (e) {
      setWipeError(e instanceof Error ? e.message : String(e));
      setScreen("wipe-blocked");
      return;
    }
    if (await enterKeyLossIfNeeded()) return;
    await recoverStaleRekeyIfAny();
    await finishStartup();
  };

  /**
   * Tras «Borrar todo» o el botón de pánico. Si el borrado quedó a medias se
   * termina aquí mismo, con la misma pantalla que al arrancar: antes el aviso
   * salía detrás del diálogo y parecía que no había pasado nada.
   */
  const afterWipe = async () => {
    setWipeError(null);
    try {
      if (await wipeInterrupted()) {
        setScreen("wipe-recovering");
        await recoverInterruptedWipe();
      }
      // Como recién instalada: un proceso nuevo, sin nada de lo de antes.
      if (await relaunchApp()) return;
      await ensureBundledPacks();
      setScreen("required-setup");
    } catch (e) {
      setWipeError(e instanceof Error ? e.message : String(e));
      setScreen("wipe-blocked");
    }
  };

  const runStartupGate = async () => {
    // R13 fail-closed: si el marcador de wipe no se puede ni comprobar, no
    // se entra a la UI normal. El reintento vuelve a comprobar primero: un
    // error de lectura nunca debe disparar un borrado completo a ciegas.
    setWipeError(null);
    setScreen("checking");
    try {
      if (await wipeInterrupted()) {
        await runWipeRecovery();
        return;
      }
    } catch (e) {
      setWipeError(e instanceof Error ? e.message : String(e));
      setScreen("wipe-blocked");
      return;
    }
    if (await enterKeyLossIfNeeded()) return;
    // Auditoría completa 2026-10-31 (F3-01): la recuperación de un rekey
    // interrumpido también corre en el arranque normal, no solo tras un
    // borrado interrumpido; si no, el staging quedaba sin procesar y las
    // bases inaccesibles con la DEK vieja en el Keystore.
    await recoverStaleRekeyIfAny();
    await finishStartup();
  };

  /**
   * N4-RECOVERY-UI: detectar la pérdida de clave ANTES de entrar a la UI
   * normal. Un KeyLossError significa "bases cifradas presentes, DEK
   * ausente": la app no puede funcionar y no debe fingir un first-run.
   * Devuelve true si enrutó a la pantalla honesta de recovery.
   */
  const enterKeyLossIfNeeded = async (): Promise<boolean> => {
    setKeyLossError(null);
    // HW-VAULT: con la bóveda de hardware activa, nada puede tocar las bases
    // hasta que el dueño se autentique. Tras desbloquear, la pantalla
    // VaultLockScreen vuelve a correr el arranque completo.
    try {
      const { isVaultActive } = await import("./src/security/keyVault");
      const { isDatabaseKeyUnlocked } = await import("./src/privacy/keyManager");
      if (!isDatabaseKeyUnlocked() && (await isVaultActive())) {
        setScreen("vault-locked");
        return true;
      }
    } catch {
      // Sin poder leer el estado de la bóveda: seguir; getDatabaseKeyHex
      // falla cerrado (VaultLockedError / SecureStoreReadError) más abajo.
    }
    try {
      await getDatabaseKeyHex();
    } catch (e) {
      if (routeStartupError(e) === "key-loss") {
        setKeyLossError(e as KeyLossError);
        setScreen("key-loss");
        return true;
      }
      // Cualquier otro error de clave conserva el comportamiento previo:
      // emergerá de forma natural donde la base se use por primera vez.
    }
    return false;
  };

  useEffect(() => {
    runStartupGate();
    // 0.1.79: «Permitir capturas de pantalla» (apagado por defecto). La
    // ventana arranca protegida; solo se quita si la persona lo activó.
    void initScreenCapture();
    // SEC-04: recoger los JSON de exportación que un proceso anterior
    // dejó huérfanos en caché (su finally no corrió). Sin await: no
    // bloquea el arranque, no toca la base ni la clave, y limpia aunque
    // la puerta biométrica siga cerrada.
    void sweepOrphanedCollectionExports().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Background → bloquear; foreground → volver al gate si se estaba en chat o setup.
  // GAP-2 fix: background durante required-setup también re-bloquea (antes solo chat).
  // T-permiso-2026-10-06: un diálogo de permiso del sistema (p. ej.
  // Bluetooth) pausa la Activity ("inactive") sin que el usuario haya
  // salido de la app. No re-bloquear mientras ese flujo está activo.
  // C1-2026-10-06: generalizar a CUALQUIER "inactive" transitorio (no solo
  // permisos): otros overlays del sistema (llamadas, PiP, etc.) también
  // producen "inactive" breve. Si la app vuelve a "active" dentro de la
  // ventana de gracia, no se bloquea. "background" real siempre bloquea.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => {
      // Integración 0.1.7: un diálogo de permiso o el selector de archivos
      // (withPermissionRequest) no deben mandar a la pantalla de bloqueo,
      // pero el modo máxima seguridad (nivel B) SÍ sigue contando: si el
      // usuario se va a otra app desde el selector, NIDO se cierra igual tras
      // la espera elegida (mínimo 30 s, mucho más que un diálogo de permiso).
      let permissionFlow = isPermissionFlowActive();
      if (s === "background") {
        if (!permissionFlow) {
          lockNow();
          holdLaunchActions(true);
          lastInactiveAtRef.current = 0;
        } else if (!permissionAwayAtRef.current) {
          // Auditoría 2026-12-15 (MS6): desde cuándo está fuera durante
          // el flujo de permiso, para no saltarse el bloqueo sin tope.
          permissionAwayAtRef.current = Date.now();
        }
        // Nivel B: si está activo, cerrar NIDO por completo tras la espera
        // elegida (borra la llave y todo lo descifrado de la memoria).
        strictBackgroundAtRef.current = Date.now();
        void (async () => {
          try {
            const { getStrictLockState, strictLockSecondsOrFailClosed, isVaultActive, lockAndTerminate } =
              await import("./src/security/keyVault");
            // T-15 (m-02): lectura estricta del nivel B. Si el ajuste no
            // se pudo leer, el ayudante fail-closed da la espera mínima
            // (30 s) en vez de «desactivado»: no fallar en abierto.
            const secs = strictLockSecondsOrFailClosed(await getStrictLockState());
            if (secs === null || !(await isVaultActive())) return;
            if (strictTimerRef.current) clearTimeout(strictTimerRef.current);
            strictTimerRef.current = setTimeout(() => {
              void lockAndTerminate();
            }, secs * 1000);
          } catch {
            /* sin bóveda: nada que hacer */
          }
        })();
      } else if (s === "inactive") {
        if (permissionFlow) return;
        // Posible overlay transitorio: registrar el momento, decidir al volver.
        lastInactiveAtRef.current = Date.now();
      } else if (s === "active") {
        if (strictTimerRef.current) {
          clearTimeout(strictTimerRef.current);
          strictTimerRef.current = null;
        }
        // Si el temporizador no llegó a dispararse (Android puede congelar
        // los timers en segundo plano) pero ya pasó la espera, cerrar ahora.
        const bgAt = strictBackgroundAtRef.current;
        strictBackgroundAtRef.current = 0;
        if (bgAt) {
          void (async () => {
            try {
              const { getStrictLockState, strictLockSecondsOrFailClosed, isVaultActive, lockAndTerminate } =
                await import("./src/security/keyVault");
              // T-15 (m-02): misma lectura estricta que en background.
              const secs = strictLockSecondsOrFailClosed(await getStrictLockState());
              if (secs !== null && (await isVaultActive()) && Date.now() - bgAt >= secs * 1000) {
                await lockAndTerminate();
              }
            } catch {
              /* sin bóveda: nada que hacer */
            }
          })();
        }
        const awayAt = permissionAwayAtRef.current;
        permissionAwayAtRef.current = 0;
        if (permissionFlow && permissionAwayExpired(awayAt, Date.now())) {
          // Fuera más del tope: se bloquea como cualquier vuelta.
          permissionFlow = false;
        }
        if (permissionFlow) return void lookForUsb();
        const inactiveAt = lastInactiveAtRef.current;
        lastInactiveAtRef.current = 0;
        // Si venimos de un "inactive" breve, fue un overlay transitorio del
        // sistema: no re-bloquear ni resetear la navegación.
        if (inactiveAt && Date.now() - inactiveAt < TRANSIENT_INACTIVE_GRACE_MS) {
          return void lookForUsb();
        }
        lockNow();
        holdLaunchActions(true);
        dismissAlerts();
        if (screenRef.current === "chat" || screenRef.current === "required-setup" || screenRef.current === "usb-import") {
          setScreen("locked");
        }
      }
    });
    return () => sub.remove();
  }, []);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: kit.c.bgPage }]} edges={["top", "bottom"]}>
      <StatusBar style={kit.dark ? "light" : "dark"} />
      {screen === "checking" && (
        <View style={styles.centered}>
          <ActivityIndicator color={kit.c.accent} size="large" />
        </View>
      )}
      {/* R13: reanudando un Clear All Data interrumpido (antes de todo lo demás). */}
      {screen === "wipe-recovering" && (
        <View style={styles.centered}>
          <ActivityIndicator color={kit.c.accent} size="large" />
          <Text style={[kit.text("body"), styles.lockSubtitle, { color: kit.c.textSecondary }]}>
            {t("modelSetupScreen.wipeRecovery.recovering")}
          </Text>
        </View>
      )}
      {/* R13: la recuperación falló: fail closed, reintentar o reinstalar. */}
      {screen === "wipe-blocked" && (
        <View style={styles.centered}>
          <Text accessibilityRole="header" style={[kit.text("titleLg"), styles.lockTitle, { color: kit.c.textPrimary }]}>
            {t("modelSetupScreen.wipeRecovery.blockedTitle")}
          </Text>
          <Text style={[kit.text("body"), styles.lockSubtitle, { color: kit.c.textSecondary }]}>
            {t("modelSetupScreen.wipeRecovery.blockedBody")}
          </Text>
          {wipeError && (
            <Text style={[kit.text("body"), styles.lockWarning, { color: kit.c.dangerText }]}>{wipeError}</Text>
          )}
          <Button label={t("modelSetupScreen.wipeRecovery.retry")} onPress={runStartupGate} icon="refresh" style={styles.lockButton} />
        </View>
      )}
      {/* GAP-1: error honesto si la comprobación de modelos falla (filesystem).
          Nunca spinner infinito sin salida. */}
      {screen === "startup-error" && (
        <View style={styles.centered}>
          <Text accessibilityRole="header" style={[kit.text("titleLg"), styles.lockTitle, { color: kit.c.textPrimary }]}>
            {t("modelSetupScreen.startupError.title")}
          </Text>
          <Text style={[kit.text("body"), styles.lockSubtitle, { color: kit.c.textSecondary }]}>
            {t("modelSetupScreen.startupError.body")}
          </Text>
          {wipeError && (
            <Text style={[kit.text("body"), styles.lockWarning, { color: kit.c.dangerText }]}>{wipeError}</Text>
          )}
          <Button label={t("modelSetupScreen.startupError.retry")} onPress={runStartupGate} icon="refresh" style={styles.lockButton} />
        </View>
      )}
      {screen === "vault-locked" && (
        <ReadingColumn>
          <VaultLockScreen
            onUnlocked={() => void runStartupGate()}
            onOpenEmergency={() => setEmergencyOpen(true)}
            onKeyLost={(message) => {
              // Android invalidó la llave de hardware (p. ej. se quitó el PIN):
              // misma pantalla honesta de recuperación que la pérdida de clave.
              setKeyLossError(new KeyLossError([], message));
              setScreen("key-loss");
            }}
          />
        </ReadingColumn>
      )}
      {screen === "locked" && (
        <ReadingColumn>
          <LockScreen
            onUnlocked={() => void enterApp()}
            onOpenEmergency={() => setEmergencyOpen(true)}
          />
        </ReadingColumn>
      )}
      {/* N4-RECOVERY-UI: Keystore perdido/degradado con bases cifradas
          presentes: pantalla honesta de recovery, nunca un error genérico. */}
      {screen === "key-loss" && keyLossError && (
        <ReadingColumn>
          <KeyLossRecoveryScreen
            error={keyLossError}
            onRecoveryComplete={runStartupGate}
            onRetryCheck={runStartupGate}
          />
        </ReadingColumn>
      )}
      {screen === "usb-import" && usbNote && <UsbImportScreen note={usbNote} onClose={() => void leaveUsbImport()} />}
      {screen === "required-setup" && (
        <View style={styles.container} importantForAccessibility={under}>
          <ModelSetupScreen
            mode="required"
            onReady={() => {
              // El desbloqueo lee modelsReady: sin decírselo aquí, el primer día, al
              // salir de NIDO y volver, salía otra vez el asistente en vez del chat.
              setModelsReady(true);
              setScreen("chat");
            }}
            onOpenEmergency={() => setEmergencyOpen(true)}
            onOpenLibrary={() => setLibraryOpen("all")}
            onKeyLossError={(e) => {
              // N4: el indexado del wizard detectó pérdida de clave — la misma
              // pantalla honesta de recuperación que usa el gate de arranque.
              // Tras recuperar, runStartupGate reintenta y vuelve al wizard.
              setKeyLossError(e);
              setScreen("key-loss");
            }}
          />
        </View>
      )}
      {screen === "required-setup" && !libraryOpen && !emergencyOpen && (
        <View style={[styles.setupEntries, { borderTopColor: kit.c.borderDefault, backgroundColor: kit.c.bgPage }]}>
          <View style={setupSideBySide ? styles.setupRow : undefined}>
            <Pressable
              onPress={() => setEmergencyOpen(true)}
              accessibilityRole="button"
              accessibilityLabel={t("emergency.title")}
              style={[styles.setupEntry, setupSideBySide ? styles.setupEntryBeside : styles.setupEntryAlone]}
              testID="setup-open-emergency"
            >
              <NidoIcon name="emergency" size={20} color={kit.c.dangerText} />
              <Text style={[kit.text("body"), fontFace("sans", 700), styles.libraryEntryText, { color: kit.c.dangerText }]}>{t("emergency.title")}</Text>
            </Pressable>
            <Pressable
              onPress={() => setLibraryOpen("all")}
              accessibilityRole="button"
              accessibilityLabel={t("guideLibrary.open")}
              style={[styles.setupEntry, setupSideBySide ? styles.setupEntryBeside : styles.setupEntryAlone]}
            >
              <NidoIcon name="library" size={20} color={kit.c.accentText} />
              <Text style={[kit.text("body"), fontFace("sans", 700), styles.libraryEntryText, { color: kit.c.accentText }]}>{t("guideLibrary.open")}</Text>
            </Pressable>
          </View>
          <Pressable
            onPress={() => setReceiveOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={t("handoff.setup")}
            style={[styles.setupEntry, styles.setupEntryAlone]}
            testID="setup-open-receive"
          >
            <NidoIcon name="devices" size={20} color={kit.c.accentText} />
            <Text style={[kit.text("body"), fontFace("sans", 700), styles.libraryEntryText, { color: kit.c.accentText }]}>{t("handoff.setup")}</Text>
          </Pressable>
        </View>
      )}
      {receiveOpen && !emergencyOpen && !libraryOpen && screen === "required-setup" && (
        <View style={[styles.libraryOverlay, { backgroundColor: kit.c.bgPage, paddingTop: insets.top, paddingBottom: insets.bottom }]}>
          <HandoffScreen
            receiveOnly
            onClose={() => setReceiveOpen(false)}
            onReceived={() => {
              setReceiveOpen(false);
              void lookForUsb();
            }}
          />
        </View>
      )}
      {emergencyOpen && !libraryOpen && (screen === "required-setup" || isLocked) && (
        // Una capa absoluta no hereda el margen del SafeAreaView de fuera: sin
        // sumarlo aquí, «Cerrar» quedaba debajo de la hora y de la batería.
        <View
          style={[
            styles.libraryOverlay,
            { backgroundColor: kit.c.bgPage, paddingTop: insets.top, paddingBottom: insets.bottom },
          ]}
        >
          <View style={[styles.overlayBar, { borderBottomColor: kit.c.borderDefault }]}>
            <Pressable
              onPress={() => setEmergencyOpen(false)}
              accessibilityRole="button"
              accessibilityLabel={t("emergency.close")}
              style={styles.overlayClose}
              testID="setup-close-emergency"
            >
              <NidoIcon name="close" size={20} color={kit.c.accentText} />
              <Text style={[kit.text("body"), fontFace("sans", 700), styles.libraryEntryText, { color: kit.c.accentText }]}>{t("emergency.close")}</Text>
            </Pressable>
          </View>
          {/* La biblioteca se pone delante y, al cerrarla, se vuelve aquí. */}
          <EmergencyScreen onOpenLibrary={() => setLibraryOpen("all")} />
        </View>
      )}
      {screen === "chat" && !devPreview && (
        <View style={styles.container} importantForAccessibility={under}>
          <ChatScreen
            onRelaunchWizard={() => void afterWipe()}
            // Quien tocó SOS con NIDO bloqueado sigue en Emergencia al
            // desbloquear: antes esa capa se iba y quedaba el chat.
            startOnEmergency={emergencyOpen}
            onEmergencyShown={() => setEmergencyOpen(false)}
            onOpenLibrary={(target) => setLibraryOpen(target?.packId ? target : "all")}
            onFilesArrived={() => void lookForUsb()}
          />
        </View>
      )}
      {/* El lector se pinta sobre el wizard o el chat ya desbloqueado, y al
          re-bloquear la app la capa desaparece con su pantalla madre. Con
          NIDO bloqueado solo se llega desde Emergencia, y solo a las guías
          del catálogo: lo que cada quien importó sigue detrás del bloqueo. */}
      {libraryOpen && (screen === "chat" || screen === "required-setup" || (isLocked && emergencyOpen)) && (
        <View style={styles.libraryOverlay}>
          <ReadingColumn>
            <GuideLibraryScreen onClose={() => setLibraryOpen(null)} catalogOnly={isLocked} initial={libraryOpen === "all" ? undefined : libraryOpen} />
          </ReadingColumn>
        </View>
      )}
      {/* DEV-ONLY: V42 idle character PoC entry. Not rendered in release
          builds. Remove together with src/ui/dev/ + assets/poc/. */}
      {__DEV__ && !devPreview && screen === "chat" && (
        <Pressable
          accessibilityRole="button"
          onPress={() => setDevPreview(true)}
          style={styles.devPocButton}
        >
          <Text style={styles.devPocButtonText}>DEV · Character PoC</Text>
        </Pressable>
      )}
      {__DEV__ && devPreview && (
        <DevPreviewHost onClose={() => setDevPreview(false)} />
      )}
      <AlertHost />
    </SafeAreaView>
  );
}

// «Escuchar» en el lector de guías: la voz se carga al tocarlo, nunca al abrir una guía.
provideReadingVoice(() => import("./src/voice/tts"));

export default function App() {
  return (
    <SafeAreaProvider>
      <LanguageProvider>
        <ThemeProvider>
          <AppContent />
        </ThemeProvider>
      </LanguageProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  // Lector de guías: capa a pantalla completa (también para Emergencia).
  // 0.1.95: Emergencia y biblioteca, una al lado de la otra bajo el asistente.
  setupEntries: {
    borderTopWidth: 1,
  },
  setupRow: { flexDirection: "row" },
  // Una fila para ella sola: en tercios, en un teléfono estrecho se partía en
  // tres líneas. Sin `flex`: con él ocupaba media pantalla y tapaba las otras dos.
  setupEntryAlone: { flex: 0, flexGrow: 0, flexShrink: 0, flexBasis: "auto" },
  setupEntry: {
    flexDirection: "row",
    gap: ENTRY.gap,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 52,
    paddingHorizontal: ENTRY.pad,
    paddingVertical: 14,
  },
  setupEntryBeside: { flex: 1 },
  overlayBar: {
    flexDirection: "row",
    justifyContent: "flex-end",
    borderBottomWidth: 1,
  },
  overlayClose: {
    flexDirection: "row",
    gap: 8,
    minHeight: 48,
    minWidth: 48,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  libraryEntryText: {
    flexShrink: 1,
  },
  libraryOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  // DEV-ONLY PoC entry button. Remove with the PoC.
  devPocButton: {
    position: "absolute",
    right: 12,
    bottom: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  devPocButtonText: {
    color: "#FFFFFF",
    fontFamily: fontFamilies.sans,
    fontSize: 12,
    fontWeight: "700",
  },
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
  },
  // UI común: la letra sale del kit (titleLg, body); aquí solo el sitio.
  lockTitle: {
    marginTop: 16,
    textAlign: "center",
    marginBottom: 8,
  },
  lockSubtitle: {
    textAlign: "center",
    marginBottom: 24,
  },
  lockWarning: {
    textAlign: "center",
    marginBottom: 16,
  },
  lockButton: {
    minWidth: 200,
  },
  lockEmergency: {
    marginTop: 12,
  },
});
