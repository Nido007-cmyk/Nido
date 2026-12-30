/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  FlatList,
  ActivityIndicator,
  Animated,
  AppState,
  BackHandler,
  Linking,
  useWindowDimensions,
} from "react-native";
import { Pressable } from "./components/Pressable";
import { useAnswerAnnouncement } from "./chat/useAnswerAnnouncement";
import { VaultOfferBanner } from "./VaultOfferBanner";
import { RestoreHealthBanner } from "./RestoreHealthBanner";
import { PanicButton } from "./components/PanicButton";
import { ScrollToBottomButton } from "./components/ScrollToBottomButton";
import { readingGutter, showIdeasOnStart, toBottomLeft } from "./ChatScreen.pure";
import { ReadingColumn } from "./ReadingColumn";
import { SMALL_TRANSLATOR_BYTES } from "../translate/translate";
import { isTranslatorFile } from "../translate/translatorModel";
import { TalkScreen } from "./TalkScreen";
import { FamilyScreen } from "./FamilyScreen";
import { HandoffScreen } from "./HandoffScreen";
import { PrivateTextInput as TextInput } from "./components/PrivateTextInput";
import { LinearGradient } from "expo-linear-gradient";
import { impact, ImpactFeedbackStyle } from "../services/haptics";
import { buildAnswerReportMailto, openReportThenMark } from "./reportAnswer";
import { APP_VERSION } from "../security/backup";
import { NidoIcon, type IconName } from "./components/icons/NidoIcon";
import * as Clipboard from "expo-clipboard";
import { useTranslation } from "react-i18next";
import { llamaEngine } from "../inference/LlamaEngine";
import { currentDevicePressure, refreshDevicePressure } from "../inference/devicePressure";
import { embeddingEngine } from "../rag/embed";
import { embeddingIdleUnloadDue } from "../rag/embedPolicy";
import { isNativeGateTaken } from "../inference/nativeGate";
import { createLowMemoryWatch, handleMemoryPressure } from "../inference/memoryPressure";
import {
  isEmergencyText,
} from "../routing/emergencyGate";
import { onSeedProgress, seedKnowledgeBaseIfEmpty } from "../rag/seedCorpus";
import { MODEL_CATALOG, CORPUS_CATALOG, CatalogModel } from "../models/manifest";
import { subscribeDownloads, listDownloadStates } from "../services/downloadManager";
import {
  getHidePromptIdeas,
  getGuideOnboardingDone,
  setGuideOnboardingDone,
  getPersonalityId,
  setPersonalityId,
  getCustomSystemPrompt,
  getMemorySettings,
  MemorySettings as MemorySettingsType,
  DEFAULT_MEMORY_SETTINGS,
  getDeepResearchMode,
  setDeepResearchMode,
  getVoiceInputEnabled,
  getAdaptiveRoutingEnabled,
  takeSettingsRecoveryNotice,
  takeSettingsVersionNotice,
  clearSettings,
} from "../models/settings";
import { speakAloud, stopSpeaking, type VoiceUsed } from "../voice/tts";
import { createListenToggle, type ListenToggle } from "./chat/listenToggle";
import { useVoiceAvailable } from "./chat/useVoiceAvailable";
import { canTalkOrSayWhy } from "./chat/voiceMissing";
import { takeVoiceNotice } from "../voice/voiceNotice";
import { showSecureAlert } from "nido-secure-dialog";
// NIDO agent: loop agéntico local con herramientas (Fase A).
import { resetConversationState, type ChoiceStore } from "../agent/loop/toolRouter";
import { applyEdit, createBurstState, type BurstState, type InputSource, type Segment } from "../agent/input/provenance";
import { toFallbackLang } from "../agent/loop/fallbackText";
import { getPersonality, PersonalityId, PERSONALITIES } from "../constants/personalities";
import { catalogName } from "../models/catalogName";
import {
  updateAssistantDraft,
  deleteMessage,
  getChatSpace,
  getMessagesPage,
  type ChatSpace,
  type ChatPageCursor,
  type ChatMessageRecord,
  listSessions,
  deleteSession,
  setMessageFeedback,
  setMessageReported,
  ChatSession,
} from "../services/chatHistory";
import { PromptIdeas } from "./PromptIdeas";
import { UserGuideScreen } from "./UserGuideScreen";
import { GuideOnboarding } from "./GuideOnboarding";
import { ProcessingStatus } from "./ProcessingIndicator";
import { Drawer, DrawerItem } from "./Drawer";
import { useStable } from "./useStable";
import { AboutScreen } from "./AboutScreen";
import { MascotScreen } from "./MascotScreen";
import { PaperScreen } from "./PaperScreen";
import { KnowledgeBaseScreen } from "./KnowledgeBaseScreen";
import { MapScreen } from "./MapScreen";
import type { Place } from "../maps/places";
import { MemoryManagerScreen } from "./MemoryManagerScreen";
import { NidoScreen } from "./NidoScreen";
import { ExecutionTelemetryScreen } from "./ExecutionTelemetryScreen";
import { ModelSetupScreen } from "./ModelSetupScreen";
import { EvaluationScreen } from "./EvaluationScreen";
import { takePendingEvalRequest } from "../eval/deviceEvalRequest";
import { runEmbedProbeRequest, takePendingEmbedProbeRequest } from "../eval/embedProbeRequest";
import type { EvalRequest } from "../eval/deviceEvalRequest.pure";
import { ChatHeader } from "./ChatHeader";
import { SendGuard } from "./sendGuard";
import { Toast } from "./Toast";
import { ModelLoadErrorCard } from "./components/ModelLoadErrorCard";
import { SourceReader } from "./components/SourceReader";
import { holdLaunchActions, onLaunchAction, registerShortcuts, takeLaunchAction, takeSharedFiles, type SharedFile } from "../services/launchActions";
import { discardPickedFiles } from "../services/pickedFileCleanup";
import { recordRouterSample, type StageDropReason } from "../services/routerStats";
import { addMemoryPressureListener, getAvailableMemory } from "ram-monitor";

import { useTheme } from "./theme";
import { spacing } from "./theme/spacing";
import { kitColors } from "./kit/colors";
import { displayLang, formatInt } from "../utils/safeFormat";
import { BottomTabBar } from "./navigation/BottomTabBar";
import type { MainTab } from "./navigation/tabs";
import { EmergencyScreen } from "./EmergencyScreen";
import { LibraryScreen, type LibrarySection } from "./LibraryScreen";
import type { GuideTarget } from "./library/useGuideSections";
import { historyForModel, planRetry } from "./chatRetry";
import { plannedChatModel } from "../services/adaptiveChat";
import { expectedTurnShape } from "../rag/turnShape";
import { Prewarm } from "./chat/prewarm";
import { draftNeedsModel, readTurnAhead } from "./chat/chatPrewarm";
import { getStyles } from "./ChatScreen.styles";
import { resolveActiveModel, embeddingLoadFailureNote, llmLoadFailureNote } from "./chat/chatScreenModel";
import { verbatimTurns } from "./chat/verbatimWindow";
import type { Message } from "./chat/chatScreenModel";
import { ChatMessageRow } from "./chat/ChatMessageRow";
import { ChatHome } from "./chat/ChatHome";
import { ChatComposer } from "./chat/ChatComposer";
import { IncomingSheet, type FilesChoice, type Incoming, type SelectionChoice } from "./chat/IncomingSheet";
import type { DictationPhase } from "./VoiceInputButton";
import { useEmergencyAsk } from "./chat/useEmergencyAsk";
import { BackgroundSummary } from "./chat/backgroundSummary";
import { useHandsFree } from "./chat/useHandsFree";
import { useChatScroll } from "./chat/useChatScroll";
import { turnOutcome, type HandsFreeState, type HandsFreeTurn } from "../voice/handsFree";
import { runScheduledCheck } from "./chat/scheduledCheck";
import { chunkOfGuide } from "../rag/guideAnswerRun";
import { runChatSend } from "./chat/chatSend";
import { useKeyboardHeight } from "./useKeyboardHeight";
import { pickFiles } from "../utils/systemDialogs";

export { embeddingLoadFailureNote, llmLoadFailureNote };

/** Un registro guardado, como mensaje de la lista. */
function recordToMessage(r: ChatMessageRecord): Message {
  return { id: r.id, role: r.role, text: r.text, feedback: r.feedback, reported: r.reported, interrupted: r.interrupted, createdAt: r.createdAt, provenance: r.provenance ?? undefined, ...(r.guideChunkId ? { guideChunkId: r.guideChunkId } : {}) };
}


export function ChatScreen({
  onRelaunchWizard,
  startOnEmergency = false,
  onEmergencyShown,
  onOpenLibrary,
  onFilesArrived,
}: {
  onRelaunchWizard?: () => void;
  /** Se tocó SOS con NIDO bloqueado: al abrirse, sigue en Emergencia. */
  startOnEmergency?: boolean;
  onEmergencyShown?: () => void;
  /** 0.1.86: abre el lector de guías (la capa vive en App). */
  /** Abre el lector de guías: entero, en una colección o en una guía. */
  onOpenLibrary?: (target?: GuideTarget) => void;
  /** Otro teléfono pasó modelos o paquetes: la app los comprueba y los guarda. */
  onFilesArrived?: () => void;
}) {
  const { colors, typography } = useTheme();
  const styles = useMemo(() => getStyles(colors, typography), [colors, typography]);
  // UI común (fase 2, chat): el texto de aviso y de peligro sale de los
  // tokens del kit (warningText y dangerText), que pasan AA en las cuatro
  // superficies de los dos temas; antes se elegía a mano por tema.
  const kc = useMemo(() => kitColors(colors.id), [colors.id]);
  const warningTextColor = kc.warningText;
  const dangerTextColor = kc.dangerText;
  const { t, i18n } = useTranslation();
  // Auditoría 2026-12-15 (MA8): los avisos de las tareas programadas
  // salen de un efecto de larga vida; con la ref usan el idioma actual.
  const tRef = useRef(t);
  tRef.current = t;
  const [messages, setMessages] = useState<Message[]>([]);
  // 0.1.59: «Abrir la guía completa» under a verbatim guide answer.
  const [guideReaderChunkId, setGuideReaderChunkId] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [ready, setReady] = useState(false);
  const readyRef = useRef(false);
  readyRef.current = ready;
  const [loadStatus, setLoadStatus] = useState<string | null>(t("chatScreen.initializingCore"));
  const [loadError, setLoadError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  // F3-16 (auditoría 2026-11-13): el espejo en ref de `generating`
  // vive AQUÍ y se actualiza de forma SÍNCRONA en el mismo gesto que
  // el estado, vía setGeneratingNow. Hasta la 0.1.98 lo sincronizaba
  // un efecto tras el render: entre el setState y el efecto, el
  // listener de presión de memoria (y los pulsos de inactividad)
  // podían leer el valor anterior — una generación recién nacida se
  // leía como «sin generar» y la presión descargaba los motores bajo
  // la respuesta en vuelo, o al revés, una ya asentada se leía como
  // viva y la presión no actuaba. La declaración estaba además muy
  // por debajo de sus lectores; aquí queda junto a su estado.
  const generatingRef = useRef(false);
  const setGeneratingNow = (value: boolean) => {
    generatingRef.current = value;
    setGenerating(value);
  };
  const [showPromptIdeas, setShowPromptIdeas] = useState(false);
  /** Se entró por algo (compartir, el widget, SOS): eso va primero, sin las ideas encima. */
  const cameWithRef = useRef(startOnEmergency);
  /**
   * Ya hay conversación elegida (nueva u otra del cajón). La última se reabre al
   * montar leyendo la base, y llegaba después: el «Chat nuevo» del icono o el
   * texto de otra app acababan en la charla de antes.
   */
  const chatChosen = useRef(false);
  // 0.1.14: guía de usuario y onboarding de primera vez.
  const [showGuide, setShowGuide] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [showAbout, setShowAbout] = useState(false);
  const [showMascot, setShowMascot] = useState(false);
  const [showPaper, setShowPaper] = useState(false);
  const [showTalk, setShowTalk] = useState(false);
  /** Lo que otra app compartió, a la espera de que la persona diga qué hacer. */
  const [incoming, setIncoming] = useState<Incoming | null>(null);
  const [paperFiles, setPaperFiles] = useState<SharedFile[] | undefined>(undefined);
  const [documentFiles, setDocumentFiles] = useState<SharedFile[] | undefined>(undefined);
  /** Entraron por «Hablar»: se escucha en cuanto el chat está listo. */
  const [voiceWanted, setVoiceWanted] = useState(false);
  const [showFamily, setShowFamily] = useState(false);
  const [showHandoff, setShowHandoff] = useState(false);
  const [showKnowledgeBase, setShowKnowledgeBase] = useState(false);
  /** El mapa abierto, y el punto que hay que enseñar si vino en un mensaje. */
  const [openMap, setOpenMap] = useState<{ at: Place | null } | null>(null);
  const showMap = openMap !== null;
  const showMapAt = useStable((at: Place | null) => setOpenMap({ at }));
  const [showMemoryManager, setShowMemoryManager] = useState(false);
  const [showExecutionTelemetry, setShowExecutionTelemetry] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  // Lo que se busca al abrir Ajustes desde un aviso (p. ej. el modelo de fotos que falta).
  const [settingsSearch, setSettingsSearch] = useState("");
  // 0.1.55: barra inferior. Ajustes y NIDO siguen siendo showSettings /
  // showNido (sus efectos dependen de ellos); Emergencia y Biblioteca son
  // pestañas nuevas. La pestaña visible sale de effectiveTab, más abajo.
  const [activeTab, setActiveTab] = useState<MainTab>("chat");
  // Auditoría 0.1.55: «Mis documentos» del menú abre la Biblioteca en Mis documentos.
  const [librarySection, setLibrarySection] = useState<LibrarySection>("guides");
  // 0.1.46: botón de pánico (opt-in en Ajustes). Se relee al cerrar Ajustes.
  // Cargar los interruptores aquí, al arrancar, también deja listos los del
  // P2P (saludo privado, v5) antes de la primera reconexión.
  const [panicEnabled, setPanicEnabled] = useState(false);
  // Auditoría completa 2026-10-31 (F3-10): si settings.json estaba
  // dañado y los ajustes volvieron a los valores de fábrica en
  // silencio, el marcador durable se consume aquí, una sola vez,
  // y el usuario se entera (una herramienta apagada pudo volver
  // encendida sin que nadie lo dijera).
  useEffect(() => {
    let alive = true;
    takeSettingsRecoveryNotice()
      .then((at) => {
        if (alive && at !== null) {
          // Por el diálogo seguro, como todo aviso de esta pantalla:
          // la guarda R3 la mantiene sin el Alert de React Native.
          void showSecureAlert({
            title: tRef.current("settings.recoveredTitle"),
            message: tRef.current("settings.recoveredNotice"),
            cancelLabel: tRef.current("common.close"),
            confirmLabel: tRef.current("common.understood"),
          }).catch(() => {});
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  // S16: si los ajustes son de una versión más nueva de la app,
  // la lectura degradó sin tocar el fichero y dejó este marcador:
  // se explica qué pasa (la app sigue con los valores de fábrica
  // y los datos no se tocan) y se ofrece el restablecimiento,
  // que es la única salida si no se va a volver a la versión nueva.
  useEffect(() => {
    let alive = true;
    takeSettingsVersionNotice()
      .then(async (notice) => {
        if (!alive || notice === null) return;
        const reset = await showSecureAlert({
          title: tRef.current("settings.versionTitle"),
          message: tRef.current("settings.versionNotice"),
          cancelLabel: tRef.current("common.close"),
          confirmLabel: tRef.current("settings.versionReset"),
          danger: true,
        }).catch(() => false);
        if (reset) await clearSettings().catch(() => {}); // silencio-justificado: el restablecimiento es de mejor esfuerzo desde el aviso; si falla, el marcador y el aviso quedan para el próximo arranque
      })
      .catch(() => {}); // silencio-justificado: el aviso de versión es de mejor esfuerzo; si la lectura del marcador falla, la lectura de ajustes sigue degradada y segura
    return () => {
      alive = false;
    };
  }, []);
  useEffect(() => {
    if (showSettings) return;
    let alive = true;
    import("../config/featureFlags")
      .then(async ({ isFeatureEnabled, loadFeatureFlags }) => {
        await loadFeatureFlags().catch(() => {});
        if (alive) setPanicEnabled(isFeatureEnabled("security.panicButton"));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [showSettings]);

  // 0.1.46: los mensajes temporales vencidos se borran al arrancar y cada
  // vez que NIDO vuelve a primer plano, aunque no se abra ese chat.
  useEffect(() => {
    const purge = () => {
      import("../p2p/store")
        .then(({ deleteExpiredMessages }) => deleteExpiredMessages())
        .catch(() => {});
    };
    purge();
    // 0.1.47: tras una restauración, la copia previa se borra en cuanto la
    // base restaurada abre bien. Auditoría 0.1.146 (B-2): esa comprobación
    // la hace ahora RestoreHealthBanner, que además ofrece volver atrás
    // si la base restaurada no la pasa.
    const sub = AppState.addEventListener("change", (st) => {
      if (st === "active") purge();
    });
    return () => sub.remove();
  }, []);
  const [showNido, setShowNido] = useState(false);
  const [voiceInputEnabled, setVoiceInputEnabledState] = useState(true);
  const showSettingsRef = useRef(false);
  showSettingsRef.current = showSettings;
  // 0.1.55: selectTab and the Android back action are rebuilt every render;
  // callbacks and the BackHandler read the current ones through these refs.
  const selectTabRef = useRef<((tab: MainTab) => void) | null>(null);
  const backActionRef = useRef<() => boolean>(() => false);
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => backActionRef.current());
    return () => sub.remove();
  }, []);
  const [deviceEvalRequest, setDeviceEvalRequest] = useState<EvalRequest | null>(null);
  const embedProbeBusyRef = useRef(false);
  const [personalityId, setPersonalityIdState] = useState<PersonalityId>("succinct");
  const [processing, setProcessing] = useState<{ messageId: string; status: ProcessingStatus; label?: string; icon?: IconName } | null>(null);
  const [deepResearchActive, setDeepResearchActive] = useState(false);
  const [deepResearchEnabled, setDeepResearchEnabled] = useState(false);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeModel, setActiveModel] = useState<CatalogModel | null>(null);
  // send() reads the loaded model for telemetry without re-creating itself on every model change.
  const activeModelRef = useRef<CatalogModel | null>(null);
  activeModelRef.current = activeModel;
  const keyboardHeight = useKeyboardHeight();
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);
  // 0.1.117: respuesta que se está leyendo con «Escuchar» (una a la vez).
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  useEffect(() => () => {
    // Al salir del chat no se sigue leyendo en segundo plano.
    stopSpeaking();
  }, []);
  const voiceNoticeRef = useRef<((message: string) => void) | null>(null);
  // V-3: el estado del modo conversación, espejado en una ref
  // para que toggleListen (definido antes que el gancho) lo vea.
  const handsFreeStateRef = useRef<HandsFreeState>("idle");
  // 0.1.151: si sonó la voz del sistema con la voz NIDO instalada, se
  // dice por qué (una vez por motivo y sesión).
  const onVoiceRef = useRef<(v: VoiceUsed) => void>(() => {});
  onVoiceRef.current = (v) => {
    const key = takeVoiceNotice(v);
    if (key) voiceNoticeRef.current?.(t(`chatScreen.voiceNotice.${key}`));
  };
  // VN-18: cada lectura lleva su número (listenToggle.ts).
  const listenToggleRef = useRef<ListenToggle | null>(null);
  if (!listenToggleRef.current) {
    listenToggleRef.current = createListenToggle({
      speak: (text, onEnd) => void speakAloud(text, onEnd, { onVoice: (v) => onVoiceRef.current(v) }),
      stop: stopSpeaking,
      onChange: setSpeakingId,
    });
  }
  const toggleListen = useStable((id: string, text: string) => {
    // V-3: con el modo conversación vivo, «Escuchar» no compite:
    // su lectura cortaba la del bucle y el bucle abría la escucha
    // con esta sonando. El botón además se pinta deshabilitado.
    if (handsFreeStateRef.current !== "idle") return;
    impact(ImpactFeedbackStyle.Light);
    listenToggleRef.current?.toggle(id, text);
  });
  // Assistant messages whose model reasoning (<think>…</think>) is expanded.
  const [shownReasoning, setShownReasoning] = useState<Set<string>>(new Set());
  const toggleReasoning = useCallback((id: string) => {
    setShownReasoning((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);
  // Aviso breve con icono opcional: el icono va al lado del texto, nunca
  // como emoji dentro de la cadena traducida.
  const [toast, setToastState] = useState<{ message: string; icon?: IconName } | null>(null);
  const setToast = useCallback(
    (message: string | null, icon?: IconName) => setToastState(message === null ? null : { message, icon }),
    [],
  );
  voiceNoticeRef.current = (message: string) => setToast(message);

  // Auditoría 0.1.146 (C-01): la conversación abierta se carga por
  // páginas; el cursor apunta al mensaje más antiguo cargado.
  const earlierRef = useRef<ChatPageCursor | null>(null);
  const [hasEarlier, setHasEarlier] = useState(false);
  // N-11: cuánto le queda a esta conversación y qué se le quitó ya.
  const [chatSpace, setChatSpace] = useState<ChatSpace | null>(null);
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  // Columna de lectura en pantallas grandes (ChatScreen.pure.ts).
  const { width: windowWidth, fontScale } = useWindowDimensions();
  const gutter = readingGutter(windowWidth, spacing.md);
  // Con el menú abierto, TalkBack no lee el chat que queda detrás. `collapsable`
  // fijo: así abrir el menú no rehace las vistas ni quita el foco de la caja.
  const behindDrawer = {
    collapsable: false,
    importantForAccessibility: drawerOpen ? ("no-hide-descendants" as const) : ("auto" as const),
  };
  const [homeRoom, setHomeRoom] = useState(0);
  const inputRef = useRef<TextInput>(null);
  // Labels for whatever's downloadable — the built-in catalog (sync,
  // available immediately).
  const assetLabelsRef = useRef<Record<string, string>>(
    Object.fromEntries([...MODEL_CATALOG, ...CORPUS_CATALOG].map((m) => [m.id, m.label]))
  );
  // Which asset ids we've personally observed mid-download, so a
  // downloadManager notification firing for an unrelated reason (or one
  // that was already finished/failed before this screen mounted) doesn't
  // produce a false "download complete" toast.
  const seenDownloadingRef = useRef<Set<string>>(new Set());
  const memorySettingsRef = useRef<MemorySettingsType>(DEFAULT_MEMORY_SETTINGS);
  const deepResearchModeRef = useRef(false);
  // 0.1.25: elección pendiente («¿cuál nota?») entre turnos del chat.
  const choiceStoreRef = useRef<ChoiceStore>({ current: null });
  // 0.1.37: idioma del turno anterior (al cambiar, se olvida todo seguimiento).
  const lastTurnLangRef = useRef<string | null>(null);
  // 0.1.38: de dónde vino cada tramo de la caja (escrito, dictado, pegado,
  // compartido, ejemplo) y la orden preparada como chip. El chip va ligado
  // al texto, al idioma y al modo: si cambia cualquiera, cae en silencio y
  // el siguiente envío vuelve a analizar el texto actual.
  const segmentsRef = useRef<Segment[]>([]);
  // T-11 (m-13b): estado del rastreador de ráfaga de la cerca de pegado;
  // la pantalla solo lo alimenta, la lógica vive en provenance.ts.
  const burstRef = useRef<BurstState>(createBurstState());
  const inputValueRef = useRef("");
  // 0.1.126 (etapa 3): la foto elegida para la próxima pregunta (copia en
  // la caché; se borra al contestar o al quitarla).
  const [pendingPhoto, setPendingPhoto] = useState<{ uri: string; name: string } | null>(null);
  const pendingPhotoRef = useRef<{ uri: string; name: string } | null>(null);
  const setPhoto = useCallback((p: { uri: string; name: string } | null) => {
    pendingPhotoRef.current = p;
    setPendingPhoto(p);
  }, []);
  // 0.1.128 (auditoría profunda H-1): el dictado graba o transcribe. Mientras
  // tanto el envío y la foto se cierran: la transcripción de Whisper gasta
  // ~388 MB y no puede coincidir con la carga de un modelo ni con un turno.
  const [dictating, setDictatingState] = useState(false);
  const [dictationPhase, setDictationPhase] = useState<DictationPhase>(null);
  const dictatingRef = useRef(false);
  const setDictating = useCallback((busy: boolean, phase: DictationPhase = null) => {
    dictatingRef.current = busy;
    setDictatingState(busy);
    setDictationPhase(phase);
  }, []);
  // 0.1.126: quitar la foto elegida también borra su copia de la caché.
  const dropPhoto = useCallback(() => {
    const prev = pendingPhotoRef.current;
    setPhoto(null);
    if (prev) void import("../vision/photoQuestion").then(({ deletePhotoCopy }) => deletePhotoCopy(prev.uri));
  }, [setPhoto]);
  /** Pone una foto para la próxima pregunta: la que llega compartida, o la que se elige. */
  const pickPhoto = useCallback(async (shared?: { uri: string; name: string }) => {
    // H-1: con el dictado grabando o transcribiendo, no se elige foto.
    if (dictatingRef.current) return;
    try {
      const { photoRouteNow, deletePhotoCopy, sweepStalePhotoCopies } = await import("../vision/photoQuestion");
      // Copias de fotos de una sesión cortada antes de preguntar: fuera.
      await sweepStalePhotoCopies(shared?.uri ?? pendingPhotoRef.current?.uri ?? null);
      const active = await resolveActiveModel("llm").catch(() => undefined);
      if (!(await photoRouteNow(active))) {
        const go = await showSecureAlert({
          title: t("chatScreen.photo.noModelTitle"),
          message: t("chatScreen.photo.noModel"),
          cancelLabel: t("common.close"),
          confirmLabel: t("chatScreen.photo.openModels"),
        });
        if (go) {
          setSettingsSearch(t("modelSetupScreen.photoTitle"));
          selectTabRef.current?.("settings");
        }
        if (shared) await deletePhotoCopy(shared.uri);
        return;
      }
      const r = shared ? null : await pickFiles({ type: "image/*", copyToCacheDirectory: true, multiple: false });
      const chosen = shared ?? (r && !r.canceled ? r.assets?.[0] : undefined);
      if (!chosen) return;
      const prev = pendingPhotoRef.current;
      if (prev) await deletePhotoCopy(prev.uri);
      setPhoto({ uri: chosen.uri, name: chosen.name ?? "" });
    } catch {
      // El selector del sistema falló o se cerró: no hay foto.
    }
  }, [setPhoto, t]);
  const [staged, setStaged] = useState<null | {
    text: string;
    lang: string;
    deep: boolean;
    label: string;
    runText: string;
    draft: string;
  }>(null);
  // 0.1.43: espejo sincrónico del chip. Registra la caída del chip (si lo
  // hay) con su motivo — solo la etiqueta, nunca texto — y anula el espejo
  // al registrar: una caída = un registro, aunque varios sitios la
  // intenten en el mismo tick.
  const stagedRef = useRef<typeof staged>(null);
  useEffect(() => {
    stagedRef.current = staged;
  }, [staged]);
  const recordChipDrop = useCallback((reason: StageDropReason) => {
    if (!stagedRef.current) return;
    stagedRef.current = null;
    recordRouterSample(0, "stageDropped", { route: reason, modelTools: [], retry: null });
  }, []);
  const updateInput = useCallback((next: string, source?: InputSource) => {
    segmentsRef.current = applyEdit(segmentsRef.current, inputValueRef.current, next, source, burstRef.current);
    inputValueRef.current = next;
    setInput(next);
    // 0.1.43: si el texto deja de ser el del chip, el chip cae.
    if (stagedRef.current && stagedRef.current.text !== next) recordChipDrop("text_edited");
    setStaged((cur) => (cur && cur.text !== next ? null : cur));
  }, [recordChipDrop]);
  const sessionSummaryRef = useRef<string | null>(null);
  const messagesRef = useRef<Message[]>([]);
  // Por dónde se lee: lo recién preguntado, desde su principio (chat/chatScroll.ts).
  const { scroll: chatScroll, awayFromBottom, goToBottom, listProps } = useChatScroll(messagesRef);
  // Otra conversación es otra lista: la de React Native recuerda hasta qué fila midió, y con
  // las filas de la anterior daba por medidas las de la nueva y saltaba a donde no era.
  const [listKey, setListKey] = useState(0);
  const startAsking = useCallback(() => chatScroll.asked(), [chatScroll]);
  // Auditoría 2026-12-15 (MA2): aviso al lector de pantalla al terminar.
  useAnswerAnnouncement(generating, messagesRef, t("chatScreen.a11yAnswerReady"));
  // El resumen de lo antiguo, por detrás (chat/backgroundSummary.ts).
  const [background] = useState(() => new BackgroundSummary(() => llamaEngine.stop(), () => llamaEngine.isLoaded && AppState.currentState === "active"));
  const sendTaskRef = useRef<Promise<void> | null>(null);
  // N3 (2026-09-28): synchronous in-flight guard for send(). Consulted at
  // entry before any await; set synchronously so a second tap in the same
  // tick observes the first (batched `setGenerating` cannot do that).
  const sendGuardRef = useRef<SendGuard>(new SendGuard());
  // Espejo §1, pieza A (H-LOOP-1/3): la clave de guía que el botón
  // de Emergencia dejó junto a su pregunta fija, atada al texto
  // exacto que la trajo. Se consume en el primer envío, case o no.
  const pendingGuideKeyRef = useRef<{ text: string; guideKey: string } | null>(null);
  const processingRef = useRef<{ messageId: string; status: ProcessingStatus; label?: string; icon?: IconName } | null>(null);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    processingRef.current = processing;
  }, [processing]);

  const activeSessionIdRef = useRef<string | null>(null);
  useEffect(() => {
    activeSessionIdRef.current = activeSessionId;
  }, [activeSessionId]);

  // Labels for download toasts: the catalog is the only source of models now
  // (the Hugging Face browser was removed for privacy), and assetLabelsRef
  // is already seeded from MODEL_CATALOG + CORPUS_CATALOG above.

  // downloadManager is a module-level singleton (see its own comment) —
  // a download started from the Models screen keeps running after the user
  // leaves Settings, so this toasts its completion in chat. Only toasts a
  // transition we actually watched happen (downloading -> done, no error),
  // and not one that finished while Settings was open: the user already saw
  // it there, and the toast would only appear later, on returning to chat.
  useEffect(() => {
    return subscribeDownloads(() => {
      for (const { assetId, state: dl } of listDownloadStates()) {
        if (dl.downloading) {
          seenDownloadingRef.current.add(assetId);
        } else if (seenDownloadingRef.current.has(assetId)) {
          seenDownloadingRef.current.delete(assetId);
          if (!dl.error && !showSettingsRef.current) {
            setToast(t("chatScreen.modelDownloadComplete", { label: catalogName(t, { id: assetId, label: assetLabelsRef.current[assetId] }) }), "success");
          }
        }
      }
    });
  }, [t]);

  const refreshSessions = useCallback(async () => {
    setSessions(await listSessions());
  }, []);

  useEffect(() => {
    (async () => {
      // 0.1.14: en una instalación nueva (sin conversaciones) se muestra el
      // onboarding de la guía UNA vez, en lugar de las ideas de prompts.
      // Quien ya usaba NIDO no lo ve: se marca como hecho sin mostrarlo.
      let onboarding = false;
      try {
        if (!(await getGuideOnboardingDone())) {
          const existing = await listSessions();
          if (existing.length === 0) onboarding = true;
          else await setGuideOnboardingDone(true);
        }
      } catch {
        /* settings unreadable: no onboarding, as before */
      }
      if (onboarding) setShowOnboarding(true);
      setPersonalityIdState(await getPersonalityId());
      memorySettingsRef.current = await getMemorySettings();
      const drMode = await getDeepResearchMode();
      deepResearchModeRef.current = drMode;
      setVoiceInputEnabledState(await getVoiceInputEnabled());
      setDeepResearchEnabled(drMode);
      await refreshSessions();
      // T-008: reabrir la última sesión al arrancar en frío, en vez de
      // mostrar siempre un chat vacío. El historial sí persiste en la base;
      // solo faltaba recargarlo al montar.
      let restoredMessages = 0;
      try {
        const ss = await listSessions();
        const latest = ss[0];
        const page = latest && !chatChosen.current ? await getMessagesPage(latest.id) : null;
        if (page && !chatChosen.current) {
          restoredMessages = page.messages.length;
          chatScroll.opened();
          setMessages(page.messages.map(recordToMessage));
          earlierRef.current = page.hasEarlier ? page.cursor : null;
          setHasEarlier(page.hasEarlier);
          setActiveSessionId(latest.id);
          sessionSummaryRef.current = latest.summary ?? null;
        }
      } catch {
        /* noop: si falla, arranca en chat vacío como antes */
      }
      if (showIdeasOnStart({ onboarding, restoredMessages, hidden: await getHidePromptIdeas(), cameWithSomething: cameWithRef.current })) setShowPromptIdeas(true);
    })();
  }, [refreshSessions]);

  const copyMessage = useCallback(
    async (id: string, text: string) => {
      await Clipboard.setStringAsync(text);
      impact(ImpactFeedbackStyle.Light);
      setCopiedMessageId(id);
      setTimeout(() => setCopiedMessageId((cur) => (cur === id ? null : cur)), 1500);
    },
    []
  );

  // Tapping the currently-active thumb again clears the rating (matches
  // copyMessage's own toggle-back-off pattern) rather than being a
  // one-way, unchangeable vote.
  const rateMessage = useCallback(
    async (id: string, rating: "up" | "down") => {
      const current = messagesRef.current.find((m) => m.id === id)?.feedback ?? null;
      const next = current === rating ? null : rating;
      impact(ImpactFeedbackStyle.Light);
      setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, feedback: next } : m)));
      await setMessageFeedback(id, next);
    },
    []
  );

  // «Reportar esta respuesta» (política de Play para IA generativa): abre
  // el correo del usuario con un borrador que él revisa y envía. NIDO no
  // envía nada; si no hay app de correo, se dice.
  // Cierre Play (tanda 2): además deja la marca persistida en el
  // dispositivo (answer_reports) y el botón pasa a estar en TODAS las
  // respuestas del asistente, no solo tras un pulgar abajo: la política
  // pide poder señalar cualquier contenido generado por la IA, y la
  // marca local es la señal que el filtrado en el dispositivo conserva.
  const reportMessage = useCallback(
    (id: string) => {
      const list = messagesRef.current;
      const idx = list.findIndex((m) => m.id === id);
      if (idx < 0) return;
      let question: string | undefined;
      for (let k = idx - 1; k >= 0; k--) {
        if (list[k].role === "user") { question = list[k].text; break; }
      }
      const url = buildAnswerReportMailto({ question, answer: list[idx].text, lang: i18n.language, version: APP_VERSION });
      // Auditoría de Claude (cierre Play, tanda 2): la marca «Reportada»
      // solo cuando el borrador de correo se abrió de verdad. Antes se
      // ponía primero: sin app de correo salía el aviso, pero el botón ya
      // decía «Reportada» y no dejaba volver a intentarlo.
      void openReportThenMark({
        open: () => Linking.openURL(url),
        mark: () => {
          setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, reported: true } : m)));
          void setMessageReported(id).catch(() => { /* la marca es best-effort: el borrador de correo ya salió */ });
        },
        onNoMail: () => setToast(t("chatScreen.reportAnswerNoMail")),
      });
    },
    [t, i18n]
  );

  // Cycles every tone; Custom only when a custom prompt is written (an empty one acts like the default).
  // Long-press a sent message to put it back in the input and send it again.
  const reuseMessage = useCallback(
    (text: string) => {
      updateInput(text, "typed");
      inputRef.current?.focus();
      impact(ImpactFeedbackStyle.Medium);
      setToast(t("chatScreen.messageReused"));
    },
    [t]
  );

  // 0.1.14: un ejemplo de la guía se escribe en el chat; nunca se envía solo.
  const tryGuideExample = useCallback((text: string) => {
    setShowGuide(false);
    setShowOnboarding(false);
    // 0.1.55 (auditoría): la guía también se abre desde Biblioteca y Ajustes;
    // el ejemplo se escribe en el chat, así que hay que mostrar el chat.
    selectTabRef.current?.("chat");
    setGuideOnboardingDone(true).catch(() => {});
    updateInput(text, "example");
    requestAnimationFrame(() => inputRef.current?.focus());
  }, []);

  const finishOnboarding = useCallback(() => {
    setShowOnboarding(false);
    setGuideOnboardingDone(true).catch(() => {});
  }, []);

  const cycleTone = useCallback(async () => {
    const customPrompt = (await getCustomSystemPrompt()) ?? "";
    const order = PERSONALITIES.map((p) => p.id).filter((id) => id !== "custom" || customPrompt.trim().length > 0);
    const next = order[(order.indexOf(personalityId) + 1) % order.length];
    setPersonalityIdState(next);
    await setPersonalityId(next);
    impact(ImpactFeedbackStyle.Light);
    setToast(t("chatScreen.toneChanged", { tone: t(`personalities.${next}.label`) }), getPersonality(next).icon);
  }, [personalityId, t]);

  // 0.1.55: Investigación profunda también desde el chat (chip junto al
  // cuadro de texto); sigue guardándose en Ajustes, que lo muestra igual.
  const toggleDeepResearch = useCallback(async () => {
    const next = !deepResearchModeRef.current;
    deepResearchModeRef.current = next;
    setDeepResearchEnabled(next);
    impact(ImpactFeedbackStyle.Light);
    setToast(t(next ? "chatScreen.researchOn" : "chatScreen.researchOff"));
    await setDeepResearchMode(next).catch(() => {});
  }, [t]);

  const initModels = useCallback(async () => {
    try {
      setLoadError(null);
      setReady(false);
      setLoadStatus(t("chatScreen.mountingWeights"));
      // Optimización 2026-11-08 (fase 3): refrescar la foto de
      // presión del aparato antes de cargar — batería y temperatura
      // de ahora, no las de un arranque anterior.
      refreshDevicePressure();
      const llm = await resolveActiveModel("llm");
      const emb = await resolveActiveModel("embedding");
      setActiveModel(llm);

      // Fase 2 (reapertura del defecto, 2026-11-08): los motores ya no
      // cargan en Promise.all. Antes los dos initLlama corrían a la
      // vez y cada pre-flight leía la misma foto de RAM sin ver al
      // otro: la suma de ambos podía no caber aunque cada «sí» por
      // separado fuera cierto, y el pico transitorio de la doble
      // carga era la tormenta que la puerta nativa (M1) describe. La
      // puerta de carga ya serializa los motores entre sí; esta
      // secuencia además hace que el error nombre al motor que falló
      // (la tarjeta enseñaba el primer rechazo de la pareja y no
      // decía de cuál venía).
      //
      // Optimización 2026-11-08 (fases 1 y 4): el arranque carga SOLO
      // el embedding — las guías y la búsqueda funcionan sin modelo,
      // que es la mitad del uso real — y el LLM pasa a ser residente
      // bajo demanda: lo carga el primer envío (ensureChatModel) y lo
      // descargan la inactividad (3 min) y la presión de memoria. Si
      // el embedding no cabe, la tarjeta nombra a ese motor, como
      // hasta ahora (desde ARR-M1 la tarjeta convive con el chat
      // listo: ver el escalón de ready más abajo).
      embeddingEngine.setEnsureLoadedProvider(async () => (await resolveActiveModel("embedding")).filename);

      // ARR-M1 (auditoría de arranque, 2026-12-19): ready en dos
      // escalones, la forma que PC cerró con su ARRANQUE-1a. Hasta
      // hoy esta función esperaba la carga ENTERA del embedding y la
      // comprobación de siembra antes de setReady(true), y la puerta
      // de chatSend.ts rechazaba TODO envío mientras tanto: también
      // una frase de crisis o un número de emergencia, que la capa
      // determinista responde sin tocar ningún motor (0,6 a 3 s de
      // espera en cada arranque en frío, estimación del papel de
      // arranque). La capa determinista no necesita ningún motor: la
      // pantalla queda lista en cuanto el proveedor perezoso está
      // registrado. Los caminos que buscan en semántica esperan al
      // motor por ese proveedor (ensureLoaded en rag/embed.ts, con
      // su degradación a búsqueda léxica si la carga falla), y el
      // LLM sigue siendo residente bajo demanda (ensureChatModel).
      lastChatActivityRef.current = Date.now();
      setLoadStatus(null);
      setReady(true);

      // Calentamiento en segundo plano (vuelo olvidado, como el e5
      // de PC al desbloquear): la comprobación de siembra, la carga
      // del embedding y los índices de packs, fuera del camino de
      // ready. Si el embedding
      // no cabe, la tarjeta nombra a ese motor (setLoadError) sin
      // volver a cerrar el chat: lo determinista ya está sirviendo.
      void (async () => {
        // La siembra ya no necesita el motor (los vectores vienen en la app):
        // va primero, y la base está entera aunque el motor no quepa.
        setLoadStatus(t("chatScreen.indexingKnowledgeBase"));
        const stopProgress = onSeedProgress((p) =>
          setLoadStatus(`${t("chatScreen.indexingKnowledgeBase")} ${formatInt(p.done, displayLang(i18n.language))} / ${formatInt(p.total, displayLang(i18n.language))}`)
        );
        try {
          await seedKnowledgeBaseIfEmpty();
        } catch (e: any) {
          setLoadError(e?.message ?? String(e));
          return;
        } finally {
          stopProgress();
        }
        setLoadStatus(null);
        // 0.1.84: la marca de último uso del embedding vive en el motor
        // (lastUsedAtMs, renovada en cada búsqueda); el ref local murió
        // con la desviación de la fase 4 que dejaba ciclar la descarga.
        try {
          await embeddingEngine.load(emb.filename);
        } catch (e: any) {
          setLoadError(embeddingLoadFailureNote(emb.label, e?.message ?? String(e)));
          return;
        }
        // Multilingual search (0.2.0): finish a model switch that was
        // interrupted, and build pack vector indexes. Background, never blocks
        // the chat; both are no-ops when there's nothing to do.
        void import("../rag/reembed")
          .then(({ reembedMissing }) => reembedMissing())
          .catch(() => {})
          .finally(() => {
            lastBackgroundDoneRef.current = Date.now();
          });
        void import("../rag/packs")
          .then(({ prepareVectorIndexes }) => prepareVectorIndexes(embeddingEngine.loadedModelSha256, embeddingEngine.profile, embeddingEngine.isLoaded))
          .catch(() => {});
      })();
    } catch (e: any) {
      setLoadError(e?.message ?? String(e));
    }
  }, [t]);

  // --- Optimización 2026-11-08 (fases 1 y 4): residencia bajo demanda ---
  // El LLM ya no carga en el arranque: lo pide el primer envío y lo
  // sueltan la inactividad y la presión de memoria. Estos refs viven
  // fuera de initModels para que el temporizador y el evento de
  // presión lean siempre la misma foto.
  const lastChatActivityRef = useRef(0);
  const backgroundedAtRef = useRef<number | null>(null);
  const lastBackgroundDoneRef = useRef<number | null>(null);
  const modelLoadingRef = useRef<Promise<boolean> | null>(null);
  /** La última carga fue por adelantado (prewarm.ts): si falló, nadie lo ha dicho todavía. */
  const loadingQuietRef = useRef(false);

  // 2026-11-11 (carga cuando se necesita): el error real de la última carga fallida, para que el
  // turno que necesitaba el modelo lo enseñe en su burbuja con el mismo
  // texto de siempre (userFacingError lee el motivo de RAM del propio
  // error). La tarjeta sigue saliendo por setLoadError.
  const lastModelLoadErrorRef = useRef<unknown>(null);

  /**
   * Garantiza el LLM residente, cargándolo con su pre-flight si hace
   * falta. Vuelo único. true = residente; false = no cupo o falló
   * (el error queda en la tarjeta vía setLoadError, con la nota que
   * nombra al motor — el prefijo evita las palabras del patrón de
   * memoria, así que la tarjeta sigue siendo la de memoria cuando el
   * motivo es la RAM).
   */
  const ensureChatModel = useCallback(async (planned?: CatalogModel, quiet = false): Promise<boolean> => {
    // F6-8 (ROMPER Tanda F): la foto de presión se refresca en CADA
    // paso por aquí, también cuando el modelo ya está cargado (antes
    // ese retorno temprano se saltaba el refresco y la generación
    // corría con la foto de la carga; el motor además refresca al
    // inicio de cada generate()).
    refreshDevicePressure();
    // M-06: refrescar la foto no bajaba los hilos de un modelo ya
    // cargado (se fijan al cargar). Solo se recarga para APRETAR: al
    // aflojar la presión, el modelo se queda como está.
    // El de traducir no sabe contestar: con él cargado, el chat carga el suyo.
    const resident = () =>
      llamaEngine.isLoaded &&
      !llamaEngine.exceedsThreadCap &&
      !isTranslatorFile(llamaEngine.getModelInfo()?.filename) &&
      (!planned || llamaEngine.getModelInfo()?.filename === planned.filename);
    if (resident()) return true;
    // Si ya se está cargando (la preparación mientras se escribe, prewarm.ts), se
    // aprovecha esa carga: quien espera la respuesta la ve, y si falló o era otro
    // modelo, lo intenta por su cuenta y enseña su error.
    while (modelLoadingRef.current) {
      if (!quiet) setLoadStatus(t("chatScreen.loadingModel"));
      const loading = modelLoadingRef.current;
      const ok = await loading.finally(() => {
        if (!quiet) setLoadStatus(null);
      });
      if (resident()) return true;
      if (!ok && !loadingQuietRef.current) return false;
    }
    if (!modelLoadingRef.current) {
      loadingQuietRef.current = quiet;
      modelLoadingRef.current = (async () => {
        if (quiet) {
          try {
            await llamaEngine.load((planned ?? (await resolveActiveModel("llm"))).filename);
            return true;
          } catch {
            return false; // silencio-justificado: era por adelantado; al enviar se intenta otra vez y se dice por qué
          } finally {
            modelLoadingRef.current = null;
          }
        }
        try {
          setLoadError(null);
          lastModelLoadErrorRef.current = null;
          // chatScreen.loadingModel existe en los tres locales (la
          // clave homónima de catalogItemCard es otra: aquella vive
          // en la tarjeta del catálogo, esta en la franja del chat).
          setLoadStatus(t("chatScreen.loadingModel"));
          const llm = planned ?? (await resolveActiveModel("llm"));
          setActiveModel(llm);
          await llamaEngine.load(llm.filename);
          return true;
        } catch (e: any) {
          lastModelLoadErrorRef.current = e;
          try {
            const llm = planned ?? (await resolveActiveModel("llm"));
            setLoadError(llmLoadFailureNote(llm.label, e?.message ?? String(e)));
          } catch {
            setLoadError(e?.message ?? String(e));
          }
          return false;
        } finally {
          setLoadStatus(null);
          modelLoadingRef.current = null;
        }
      })();
    }
    return modelLoadingRef.current;
  }, [t]);

  useEffect(() => {
    initModels();
  }, [initModels]);

  // NIDO se prepara mientras se le escribe (chat/prewarm.ts): trae el modelo que
  // va a contestar y lee lo que irá delante de la pregunta.
  const prewarmRef = useRef<Prewarm | null>(null);
  prewarmRef.current ??= new Prewarm({
    allowed: () => {
      refreshDevicePressure();
      const { threadCap } = currentDevicePressure();
      return (
        readyRef.current && threadCap === null && AppState.currentState === "active" && !generatingRef.current &&
        !deepResearchModeRef.current && pendingPhotoRef.current === null && !background.working
      );
    },
    worth: draftNeedsModel,
    load: async (draft) => {
      lastChatActivityRef.current = Date.now();
      await embeddingEngine.ensureLoaded().catch(() => {}); // silencio-justificado: sin buscador por significado se busca por palabras
      return ensureChatModelRef.current((await getAdaptiveRoutingEnabled()) ? await plannedChatModel(draft) : undefined, true);
    },
    read: (draft, signal) =>
      readTurnAhead(draft, { summary: sessionSummaryRef.current, turns: verbatimTurns(historyForModel(messagesRef.current)) }, signal),
  });
  const prewarm = prewarmRef.current;
  useEffect(() => {
    if (input.length > 0 && !generating) {
      prewarm.typing(input, (draft) =>
        [llamaEngine.getModelInfo()?.filename, activeSessionIdRef.current, messagesRef.current.length, sessionSummaryRef.current?.length, expectedTurnShape(draft)?.sources].join("|"),
      );
    }
  }, [input, generating, prewarm]);
  useEffect(() => () => prewarm.drop(), [prewarm]);

  // Descargas por inactividad y presión (fases 1, 4 y 5): un pulso
  // de 30 s decide con la política pura; el paso a segundo plano se
  // anota y al volver, si duró más que el umbral y no hay generación,
  // se descarga el LLM; la presión de memoria del sistema descarga
  // los dos motores sin generación en vuelo, y generando pide la
  // parada limpia de la respuesta (F3-04: el parcial se asienta y la
  // residencia se cede en el siguiente evento).
  useEffect(() => {
    const LLM_IDLE_MS = 180_000;
    const EMBED_IDLE_MS = 600_000;
    const lowMemory = createLowMemoryWatch(getAvailableMemory);
    const tick = () => {
      // «Explícame este papel» también escribe con este modelo, fuera del chat.
      // El traductor también escribe con este modelo, fuera del chat.
      if (generatingRef.current || llamaEngine.isGenerating()) return;
      const now = Date.now();
      if ((llamaEngine.isLoaded || embeddingEngine.isLoaded) && !isNativeGateTaken() && lowMemory()) {
        void handleMemoryPressure({ generating: false }, { llm: llamaEngine, embedding: embeddingEngine });
        return;
      }
      if (
        llamaEngine.isLoaded &&
        lastChatActivityRef.current > 0 &&
        now - lastChatActivityRef.current > LLM_IDLE_MS
      ) {
        void llamaEngine.unload().catch(() => {});
      }
      if (
        embeddingEngine.isLoaded &&
        !isNativeGateTaken() &&
        embeddingIdleUnloadDue(now, embeddingEngine.lastUsedAtMs, lastBackgroundDoneRef.current, EMBED_IDLE_MS)
      ) {
        void embeddingEngine.unload().catch(() => {});
      }
    };
    const id = setInterval(tick, 30_000);
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "background" || state === "inactive") {
        if (backgroundedAtRef.current === null) backgroundedAtRef.current = Date.now();
      } else if (state === "active") {
        refreshDevicePressure();
        const since = backgroundedAtRef.current;
        backgroundedAtRef.current = null;
        if (since !== null && Date.now() - since > LLM_IDLE_MS && !generatingRef.current && llamaEngine.isLoaded) {
          void llamaEngine.unload().catch(() => {});
        }
      }
    });
    const pressureSub = addMemoryPressureListener((event) => {
      // P-36: el nivel del evento viaja al manejador — los niveles de
      // fondo/UI oculta no paran la generación ni descargan motores.
      void handleMemoryPressure(
        { generating: generatingRef.current },
        { llm: llamaEngine, embedding: embeddingEngine },
        event?.level,
      );
    });
    return () => {
      clearInterval(id);
      sub.remove();
      pressureSub.remove();
    };
  }, []);


  // (El espejo generatingRef vive junto al estado `generating`,
  // arriba: se actualiza síncrono vía setGeneratingNow — F3-16.)

  // Development builds only: pick up an evaluation request written over adb
  // by scripts/eval-device.mjs (see src/eval/deviceEvalRequest.ts). Waits
  // until models are loaded, and leaves the request pending while a chat
  // reply is still generating.
  useEffect(() => {
    if (typeof __DEV__ === "undefined" || !__DEV__ || !ready || deviceEvalRequest) return;
    let cancelled = false;
    const check = async () => {
      if (cancelled || generatingRef.current) return;
      try {
        const request = await takePendingEvalRequest();
        if (request && !cancelled) setDeviceEvalRequest(request);
      } catch (e: any) {
        console.warn("[EVAL] could not read device request:", e?.message ?? e);
      }
      // Captura de las sondas de embeddings con el motor del teléfono
      // (scripts/embed-probes-device.mjs; auditoría de la 0.1.143). Solo
      // desarrollo, como la evaluación; una a la vez.
      if (embedProbeBusyRef.current || cancelled) return;
      embedProbeBusyRef.current = true;
      try {
        const probe = await takePendingEmbedProbeRequest();
        if (probe && !cancelled) await runEmbedProbeRequest(probe);
      } catch (e: any) {
        console.warn("[EMBED-PROBES] could not read device request:", e?.message ?? e);
      } finally {
        embedProbeBusyRef.current = false;
      }
    };
    check();
    const id = setInterval(check, 3000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [ready, deviceEvalRequest]);

  // Tareas programadas: se revisan al quedar listo el modelo, cada minuto y
  // al volver a primer plano. Usan el mismo candado que send(): nunca corren
  // a la vez que una respuesta del chat, y mientras corren el chat se muestra
  // ocupado.
  // Auditoría profesional 2026-12-15 (MF1, MF8): la lógica vive en
  // chat/scheduledCheck.ts, probada sin render. Con tareas vencidas se
  // carga el modelo por el mismo camino del chat (ensureChatModel), y
  // la pasada lleva su señal de aborto para que «Parar» la corte.
  const ensureChatModelRef = useRef(ensureChatModel);
  ensureChatModelRef.current = ensureChatModel;
  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    const check = async () => {
      if (cancelled) return;
      await runScheduledCheck({
        isGenerating: () => generatingRef.current,
        tryAcquire: () => sendGuardRef.current.tryAcquire(),
        release: () => sendGuardRef.current.release(),
        hasDueTasks: async () => {
          const { getDueTasks } = await import("../agent/scheduled/taskStore");
          return (await getDueTasks()).length > 0;
        },
        ensureModel: () => ensureChatModelRef.current(),
        setBusy: (busy) => {
          if (busy) stopRequestedRef.current = false;
          setGeneratingNow(busy);
        },
        setAbortController: (ctrl) => {
          agentAbortRef.current = ctrl;
        },
        clearStopping: () => setStopping(false),
        run: async (signal) => {
          const { runScheduledTasksNow } = await import("../agent/scheduled/runScheduled");
          await runScheduledTasksNow({
            engine: llamaEngine,
            nCtx: llamaEngine.getModelInfo()?.nCtx,
            // 0.1.24 (H-9): el mismo mapeo de idioma que la ruta del
            // chat (toFallbackLang admite pt).
            lang: toFallbackLang(i18n.resolvedLanguage ?? i18n.language),
            signal,
            strings: {
              doneTitle: (name) => tRef.current("scheduledTasks.notifyDone", { name }),
              failedTitle: (name) => tRef.current("scheduledTasks.notifyFailed", { name }),
              failedBody: tRef.current("scheduledTasks.notifyFailedBody"),
              dueTitle: (name) => tRef.current("scheduledTasks.notifyDue", { name }),
              dueBody: tRef.current("scheduledTasks.notifyDueBody"),
            },
          });
        },
      });
    };
    void check();
    const id = setInterval(() => void check(), 60_000);
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void check();
    });
    return () => {
      cancelled = true;
      clearInterval(id);
      sub.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const stopRequestedRef = useRef(false);
  // T-10 (0.1.99, M-20): controlador de aborto del turno del agente.
  // La ref de arriba sigue siendo la fuente de verdad del cierre del
  // turno; esta señal es la que viaja al bucle, al despacho y al motor
  // para parar también lo que está en vuelo entre tokens (las
  // generaciones que faltan y el despacho en curso).
  const agentAbortRef = useRef<AbortController | null>(null);

  // Stop only takes effect between generated tokens, so while the prompt is
  // still being processed it can take a while; show that the tap registered.
  const [stopping, setStopping] = useState(false);
  const stopGeneration = useCallback(async () => {
    stopRequestedRef.current = true;
    agentAbortRef.current?.abort();
    setStopping(true);
    setProcessing((prev) => (prev ? { ...prev, label: t("chatScreen.stopping") } : prev));
    impact(ImpactFeedbackStyle.Heavy);
    await llamaEngine.stop();
  }, [t]);

  /**
   * Stops whatever's actively generating (single-pass or Deep Research) and
   * waits for send()'s own promise to fully settle — including its finally
   * block and DB persistence — before returning. Switching sessions or
   * starting a new chat while a generation is in flight used to just swap
   * `messages`/`activeSessionId` out from under it: the old generation kept
   * running against a now-stale assistantId, so its token updates and even
   * its final "insert the finished answer" update silently no-opped (a
   * .map() that can't find a matching id), losing the response from the
   * live UI even though it was still correctly persisted to that session's
   * history (only a fresh DB read — e.g. re-selecting the session — ever
   * surfaced it again). Awaiting the real generation task here, not just
   * the post-generation title/summary background task, closes that gap.
   */
  const stopAndAwaitGeneration = useCallback(async () => {
    if (!sendTaskRef.current) return;
    stopRequestedRef.current = true;
    agentAbortRef.current?.abort();
    await llamaEngine.stop();
    await sendTaskRef.current.catch(() => {});
  }, []);

  /**
   * 2026-10-30 (prueba física del dueño, Tab A9+): la política anterior de
   * docs/ADAPTIVE_ROUTING.md §14 («al pasar a segundo plano, cancelar
   * siempre») queda DEROGADA. Su foto enseñó su mensaje sin respuesta, sin
   * texto parcial y sin aviso: el listener cancelaba la generación al
   * salir, y el aviso vivía solo en este estado de React, que se perdió
   * con el proceso. La 0.1.37, sin listener, terminaba la respuesta sola
   * en segundo plano. Política nueva: la generación en curso NO se
   * cancela al salir — sigue bajo el servicio «NIDO está respondiendo»
   * (answerKeepAlive, 0.1.55), que existe para proteger el proceso
   * mientras genera. Este listener ya no detiene nada: solo guarda en la
   * fila borrador del historial lo generado hasta el momento (la marca de
   * interrumpida sigue puesta), para que si Android mata el proceso en
   * segundo plano, al reabrir quede la respuesta a medias con su aviso
   * honesto en vez de un hueco. Si el proceso sobrevive, la generación
   * termina y finishAssistantMessage guarda el texto final sin marca.
   */
  useEffect(() => {
    const sub = AppState.addEventListener("change", (nextState) => {
      if (nextState !== "background") return;
      if (!sendTaskRef.current) return;
      const inFlightId = processingRef.current?.messageId;
      if (!inFlightId || !activeSessionIdRef.current) return;
      const partial = messagesRef.current.find((m) => m.id === inFlightId)?.text ?? "";
      void updateAssistantDraft(inFlightId, partial).catch(() => {});
    });
    return () => sub.remove();
  }, []);

  const resetToNewChat = useCallback(async () => {
    chatChosen.current = true;
    await stopAndAwaitGeneration();
    background.drop();
    prewarmRef.current?.drop();
    if (messagesRef.current.length > 0) setListKey((n) => n + 1);
    setMessages([]);
    earlierRef.current = null;
    setHasEarlier(false);
    setActiveSessionId(null);
    sessionSummaryRef.current = null;
    // 0.1.37 (auditoría): una pregunta pendiente del chat anterior no debe
    // convertir el primer mensaje del nuevo en un recordatorio o un borrado.
    choiceStoreRef.current.current = null;
    resetConversationState();
    // 0.1.132 (auditoría n.º 2, C-2): la foto pendiente era el
    // único estado que no se olvidaba al cambiar de
    // conversación: el primer mensaje del chat nuevo salía con
    // la foto del anterior adjunta. dropPhoto la descarta y
    // borra su copia de la caché, como al quitarla con la X.
    dropPhoto();
    recordChipDrop("new_chat");
    setStaged(null);
    impact(ImpactFeedbackStyle.Medium);
  }, [stopAndAwaitGeneration, background, recordChipDrop, dropPhoto]);

  // 0.1.10: NIDO desde fuera de la app (Compartir → NIDO, atajos del
  // icono, acceso rápido). La acción espera en el módulo nativo hasta que el
  // chat está visible; el texto compartido solo se pone en el campo de texto
  // (no se envía solo: viene de otra app y no es de confianza).
  const applyLaunchAction = useCallback(async () => {
    const action = takeLaunchAction();
    if (!action) return;
    cameWithRef.current = true;
    setShowPromptIdeas(false);
    if (action.action === "p2p") {
      setShowNido(true);
      setActiveTab("nido");
      return;
    }
    // SOS del widget, con NIDO ya abierto.
    if (action.action === "emergency") {
      selectTabRef.current?.("emergency");
      return;
    }
    // 0.1.55 (auditoría): «Compartir → NIDO» o el atajo de nuevo chat con otra
    // pestaña abierta dejaba el texto escondido en el chat.
    selectTabRef.current?.("chat");
    if (action.action === "paper") {
      setPaperFiles(undefined);
      setShowPaper(true);
      return;
    }
    if (action.action === "selection") {
      setIncoming({ text: action.text });
      return;
    }
    if (action.action === "files") {
      const got = await takeSharedFiles();
      if (got.files.length > 0) setIncoming(got);
      else setToast(t("incoming.allFailed"));
      return;
    }
    await resetToNewChat();
    if (action.action === "voice") setVoiceWanted(true);
    // 0.1.38: lo compartido queda cercado: si se envía, el router no lo mira.
    if (action.action === "share") updateInput(action.text, "shared");
  }, [resetToNewChat, setToast, t]);

  const dropIncoming = useCallback(() => {
    if (incoming && "files" in incoming) void discardPickedFiles(incoming.files.map((f) => f.uri));
    setIncoming(null);
  }, [incoming]);

  const takeIncomingFiles = async (choice: FilesChoice, files: SharedFile[]) => {
    setIncoming(null);
    if (choice === "paper") {
      setPaperFiles(files);
      setShowPaper(true);
    } else if (choice === "documents") {
      setDocumentFiles(files);
      setShowKnowledgeBase(true);
    } else {
      await resetToNewChat();
      await pickPhoto(files[0]);
    }
  };

  const takeIncomingText = async (choice: SelectionChoice, text: string) => {
    setIncoming(null);
    await resetToNewChat();
    const prompt = choice === "ask" ? "" : `${t(`incoming.text.${choice}.prompt`)}\n\n`;
    // La orden es de NIDO; el texto, de otra app: va cercado y el router no lo mira.
    if (prompt) updateInput(prompt, "example");
    updateInput(prompt + text, "shared");
  };

  const showEmergencyFirst = useStable(() => {
    if (!startOnEmergency) return;
    selectTabRef.current?.("emergency");
    onEmergencyShown?.();
  });
  useEffect(() => showEmergencyFirst(), [showEmergencyFirst]);

  // Este chat ya es el de después del desbloqueo: lo que esperaba es suyo.
  useEffect(() => holdLaunchActions(false), []);
  useEffect(() => {
    void applyLaunchAction();
    const off = onLaunchAction(() => void applyLaunchAction());
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") void applyLaunchAction();
    });
    return () => {
      off();
      sub.remove();
    };
  }, [applyLaunchAction]);

  useEffect(() => {
    registerShortcuts({ newChat: t("launch.shortcutNewChat"), p2p: t("launch.shortcutP2P") });
  }, [t]);

  const selectSession = useCallback(async (id: string) => {
    chatChosen.current = true;
    await stopAndAwaitGeneration();
    background.drop();
    prewarmRef.current?.drop();
    const page = await getMessagesPage(id);
    chatScroll.opened(); // Una conversación de antes se abre por el final.
    setListKey((n) => n + 1);
    setMessages(page.messages.map(recordToMessage));
    earlierRef.current = page.hasEarlier ? page.cursor : null;
    setHasEarlier(page.hasEarlier);
    setActiveSessionId(id);
    choiceStoreRef.current.current = null;
    resetConversationState();
    // 0.1.132 (C-2): la foto pendiente tampoco cruza a otra
    // conversación del cajón (ver resetToNewChat).
    dropPhoto();
    recordChipDrop("session_switch");
    setStaged(null);
    const session = sessions.find((s) => s.id === id);
    sessionSummaryRef.current = session?.summary ?? null;
  }, [stopAndAwaitGeneration, background, sessions, recordChipDrop, dropPhoto]);

  // N-11: se mide al abrir la conversación y al terminar cada respuesta.
  useEffect(() => {
    if (!activeSessionId) {
      setChatSpace(null);
      return;
    }
    if (generating) return;
    let alive = true;
    getChatSpace(activeSessionId)
      .then((s) => {
        if (alive) setChatSpace(s);
      })
      .catch((e) => console.warn("[chat] getChatSpace:", e));
    return () => {
      alive = false;
    };
  }, [activeSessionId, generating]);

  // Auditoría 0.1.146 (C-01): «Ver mensajes anteriores» trae la página
  // anterior y la pone delante; la lista conserva la posición a la vista.
  const loadEarlier = useCallback(async () => {
    const sid = activeSessionId;
    const before = earlierRef.current;
    if (!sid || !before || loadingEarlier) return;
    setLoadingEarlier(true);
    try {
      const page = await getMessagesPage(sid, { before });
      if (activeSessionIdRef.current !== sid) return;
      chatScroll.hold();
      setMessages((prev) => {
        const known = new Set(prev.map((m) => m.id));
        return [...page.messages.filter((m) => !known.has(m.id)).map(recordToMessage), ...prev];
      });
      earlierRef.current = page.hasEarlier ? page.cursor : null;
      setHasEarlier(page.hasEarlier);
    } catch (e) {
      console.warn("[chat] getMessagesPage:", e);
      setToast(t("chatScreen.loadEarlierFailed"));
    } finally {
      setLoadingEarlier(false);
    }
  }, [activeSessionId, loadingEarlier, t]);

  const removeSession = useCallback(
    async (id: string) => {
      // Auditoría 0.1.79: la papelera de cada chat borraba al instante,
      // sin confirmar ni deshacer; con la lista larga, un toque al desplazar
      // bastaba. Ahora pregunta. Y no se borra el chat que está respondiendo
      // (la respuesta en curso lo volvía a escribir a medias).
      if (id === activeSessionId && generating) {
        setToast(t("drawer.deleteBusy"));
        return;
      }
      const title = sessions.find((x) => x.id === id)?.title ?? "";
      let ok = false;
      try {
        ok = await showSecureAlert({
          title: t("drawer.deleteTitle"),
          message: t("drawer.deleteBody", { title }),
          cancelLabel: t("common.cancel"),
          confirmLabel: t("drawer.deleteConfirm"),
          danger: true,
        });
      } catch {
        ok = false;
      }
      if (!ok) return;
      await deleteSession(id);
      await refreshSessions();
      if (id === activeSessionId) await resetToNewChat();
    },
    [activeSessionId, generating, sessions, refreshSessions, resetToNewChat, t]
  );

  const send = useCallback(async (override?: { text: string; draft: string; segments?: Segment[] }) => {
    return runChatSend(override, { pendingPhotoRef, input, t, generating, ready, dictatingRef, sendGuardRef, lastChatActivityRef, ensureChatModel, lastModelLoadErrorRef, segmentsRef, setStaged, inputValueRef, i18n, deepResearchModeRef, pendingGuideKeyRef, stagedRef, updateInput, setGeneratingNow, stopRequestedRef, activeSessionId, setActiveSessionId, setMessages, setProcessing, activeModelRef, lastTurnLangRef, choiceStoreRef, dropPhoto, memorySettingsRef, refreshSessions, setStopping, setPhoto, agentAbortRef, messagesRef, sessionSummaryRef, setDeepResearchActive, setActiveModel, background, prewarm, activeSessionIdRef, openMap: showMapAt });
  }, [input, generating, ready, activeSessionId, background, prewarm, refreshSessions, updateInput, t, i18n, ensureChatModel]);

  // send() itself isn't awaited by its callers (onPress/onSubmitEditing) —
  // stopAndAwaitGeneration needs a handle on the in-flight promise so a
  // session switch can wait for it to actually finish. Only the entry point
  // sets sendTaskRef; send() doesn't need to know about it.
  const handleSend = useCallback(() => {
    // Programa bounty, tanda 2: con una generación en curso el envío
    // normal NO entra. send() lo rechazaría igualmente, pero llamarlo
    // pisaría sendTaskRef — que es justo lo que stopAndAwaitGeneration
    // espera — y la generación viva quedaría sin su promesa. La única
    // vía de envío con generación en curso es la de emergencia, abajo.
    if (generating) return;
    // H-1: ni se envía mientras el dictado graba o transcribe.
    if (dictatingRef.current) return;
    startAsking();
    sendTaskRef.current = send().finally(() => {
      sendTaskRef.current = null;
    });
  }, [send, startAsking, generating]);

  // Programa bounty, tanda 2 (emergencia primero, pieza 06 de Field
  // Atlas): lo de emergencia no hace cola. Si lo tecleado durante una
  // generación casa con los detectores de las rutas fijas
  // (emergencyGate.isEmergencyText), la pantalla ofrece enviarlo ya:
  // se detiene y se ESPERA la generación en curso por la vía de
  // stopAndAwaitGeneration (la misma de cambiar de sesión, que deja la
  // respuesta vieja asentada con su marca de detenida) y, cuando el
  // estado «generating» cae, el efecto envía el texto por el camino
  // normal — donde la ruta fija lo pinta al instante y primero.
  const emergencyPendingRef = useRef(false);
  const handleEmergencySend = useCallback(async () => {
    if (!isEmergencyText(inputValueRef.current, toFallbackLang(i18n.resolvedLanguage ?? i18n.language))) return;
    emergencyPendingRef.current = true;
    impact(ImpactFeedbackStyle.Heavy);
    await stopAndAwaitGeneration();
  }, [stopAndAwaitGeneration, i18n]);
  useEffect(() => {
    if (generating || !emergencyPendingRef.current) return;
    emergencyPendingRef.current = false;
    // Si al asentarse la generación el texto ya no es la emergencia
    // (se editó o se cambió de sesión), no se envía nada.
    if (!isEmergencyText(inputValueRef.current, toFallbackLang(i18n.resolvedLanguage ?? i18n.language))) return;
    handleSend();
  }, [generating, handleSend, i18n]);

  // Lo de la pestaña Emergencia sale ya (useEmergencyAsk.ts).
  const askInEmergency = useEmergencyAsk({
    ready,
    busy: generating || dictating,
    failed: loadError !== null,
    stop: stopAndAwaitGeneration,
    box: {
      read: () => ({ text: inputValueRef.current, segments: segmentsRef.current }),
      write: (draft) => {
        updateInput(draft.text, "typed");
        segmentsRef.current = draft.segments;
      },
    },
    send: (question, guideKey, draft) => {
      pendingGuideKeyRef.current = guideKey ? { text: question, guideKey } : null;
      // En una emergencia, más que nunca: la guía se lee desde su primer paso.
      startAsking();
      sendTaskRef.current = send({ text: question, draft: draft.text, segments: draft.segments }).finally(() => {
        sendTaskRef.current = null;
      });
    },
    openGuide: async (guideKey) => {
      try {
        const id = await chunkOfGuide(guideKey, toFallbackLang(i18n.resolvedLanguage ?? i18n.language));
        if (id) setGuideReaderChunkId(id);
        return Boolean(id);
      } catch (e: unknown) {
        console.warn("[emergency] guía:", e instanceof Error ? e.message : String(e));
        return false;
      }
    },
  });

  // Modo conversación (manos libres): lo dicho entra como dictado y sale
  // por el envío normal, con todas sus puertas. Cuando el turno acaba, el
  // estado ya asentado (los mensajes y el chip) dice cómo acabó.
  const handsFreeSubmitRef = useRef<{ text: string; before: number; resolve: (turn: HandsFreeTurn) => void } | null>(null);
  const handsFreeLastSaidRef = useRef<string | null>(null);
  const handsFreeOutcomeRef = useRef<{ before: number; resolve: (turn: HandsFreeTurn) => void } | null>(null);
  const [handsFreeTick, setHandsFreeTick] = useState(0);
  const submitHandsFree = useCallback(
    (text: string) =>
      new Promise<HandsFreeTurn>((resolve) => {
        handsFreeSubmitRef.current = { text, before: messagesRef.current.length, resolve };
        handsFreeLastSaidRef.current = text;
        updateInput(text, "dictated");
        setHandsFreeTick((n) => n + 1);
      }),
    [updateInput],
  );
  useEffect(() => {
    const pending = handsFreeSubmitRef.current;
    if (!pending) return;
    handsFreeSubmitRef.current = null;
    // Con un turno en curso no entra nada, como en el envío normal.
    if (generating || inputValueRef.current !== pending.text) {
      pending.resolve({ kind: "none" });
      return;
    }
    startAsking();
    sendTaskRef.current = send().finally(() => {
      sendTaskRef.current = null;
      handsFreeOutcomeRef.current = { before: pending.before, resolve: pending.resolve };
      setHandsFreeTick((n) => n + 1);
    });
  }, [handsFreeTick, send, generating, startAsking]);
  useEffect(() => {
    const waiting = handsFreeOutcomeRef.current;
    if (!waiting || generating) return;
    handsFreeOutcomeRef.current = null;
    waiting.resolve(turnOutcome(messages, waiting.before, staged != null));
  }, [handsFreeTick, messages, staged, generating]);
  // H-8: «Terminar» mientras NIDO piensa corta ese turno, como el botón de
  // parar: sin esto la respuesta seguía y, con la lectura automática
  // encendida, se leía en voz alta con el modo ya cerrado. Si lo dicho aún
  // no había entrado (el envío va en el siguiente pintado), ya no entra.
  const stopHandsFreeTurn = useCallback(() => {
    const pending = handsFreeSubmitRef.current;
    if (pending) {
      handsFreeSubmitRef.current = null;
      pending.resolve({ kind: "stopped" });
      return;
    }
    if (sendTaskRef.current) void stopGeneration();
  }, [stopGeneration]);
  const handsFree = useHandsFree({ submit: submitHandsFree, setDictating, notice: (key) => t(key), stopTurn: stopHandsFreeTurn });
  useEffect(() => {
    handsFreeStateRef.current = handsFree.state;
  }, [handsFree.state]);
  // Pasada como usuario (2026-12-16): lo dicho entra por el campo de texto
  // y pisaba lo que la persona tuviera a medio escribir. El borrador se
  // aparta al abrir la conversación y vuelve al cerrarla si el campo
  // quedó vacío, con su procedencia (escrito o dictado) intacta.
  const handsFreeDraftRef = useRef<{ text: string; segments: typeof segmentsRef.current; staged: typeof staged } | null>(null);
  useEffect(() => {
    if (handsFree.state !== "idle") {
      if (handsFreeDraftRef.current === null) {
        // V-16: el chip preparado también se aparta: updateInput lo
        // tira en cuanto entra lo dicho, y sin guardarlo no volvía
        // aunque el borrador sí.
        handsFreeDraftRef.current = { text: inputValueRef.current, segments: segmentsRef.current, staged: stagedRef.current };
      }
      return;
    }
    const saved = handsFreeDraftRef.current;
    handsFreeDraftRef.current = null;
    const said = handsFreeLastSaidRef.current;
    handsFreeLastSaidRef.current = null;
    const left = inputValueRef.current;
    // Solo si el campo quedó vacío o con lo último dicho (un turno que no entró).
    if (!saved || !saved.text || (left !== "" && left !== said)) return;
    segmentsRef.current = saved.segments;
    inputValueRef.current = saved.text;
    setInput(saved.text);
    // V-16: el chip vuelve con su borrador (al tocarlo, runStaged
    // vuelve a comprobar texto, idioma y modo, como siempre).
    if (saved.staged) setStaged(saved.staged);
  }, [handsFree.state]);

  // 0.1.38: el toque en el chip es el commit. Si el texto, el idioma o el
  // modo cambiaron desde que se preparó, el chip ya no vale (cae en silencio).
  const runStaged = useCallback(() => {
    const cur = staged;
    if (!cur) return;
    if (
      cur.text !== inputValueRef.current ||
      cur.lang !== (i18n.resolvedLanguage ?? i18n.language) ||
      cur.deep !== deepResearchModeRef.current
    ) {
      recordChipDrop("stale_on_tap");
      setStaged(null);
      return;
    }
    startAsking();
    sendTaskRef.current = send({ text: cur.runText, draft: cur.draft }).finally(() => {
      sendTaskRef.current = null;
    });
  }, [staged, send, startAsking, i18n]);

  // Cambio de idioma o de modo (Investigación): el chip preparado cae.
  // 0.1.43: el motivo registrado es el que cambió (si cambian los dos a
  // la vez, manda el idioma); al montar no cae nada porque no hay chip.
  const prevLangRef = useRef(i18n.language);
  const prevDeepRef = useRef(deepResearchEnabled);
  useEffect(() => {
    const langChanged = prevLangRef.current !== i18n.language;
    const modeChanged = prevDeepRef.current !== deepResearchEnabled;
    prevLangRef.current = i18n.language;
    prevDeepRef.current = deepResearchEnabled;
    if (langChanged) recordChipDrop("lang_changed");
    else if (modeChanged) recordChipDrop("mode_changed");
    setStaged(null);
  }, [i18n.language, deepResearchEnabled, recordChipDrop]);

  // FASE D6: Retry explícito para mensajes de error. Busca el último mensaje
  // del usuario y lo reenvía sin que el usuario tenga que reescribirlo.
  // Fija (useStable): depende de los mensajes y del texto escrito, y como
  // useCallback cambiaba con cada trozo de respuesta y con cada tecla. Va en
  // el contexto de todas las burbujas, así que las repintaba todas.
  const retryLastMessage = useStable(() => {
    const plan = planRetry(messages);
    if (plan && !generating) {
      // Auditoría 0.1.79: la pregunta fallida y su error salen de la
      // conversación (y la pregunta del historial guardado) antes de
      // reenviarla; antes quedaba dos veces.
      if (plan.removeIds.length > 0) {
        const gone = new Set(plan.removeIds);
        setMessages((prev) => prev.filter((m) => !gone.has(m.id)));
        for (const id of plan.deleteFromHistory) void deleteMessage(id).catch(() => {});
      }
      updateInput(plan.question, "typed");
      // Pequeño delay para que setInput se aplique antes de send()
      setTimeout(() => {
        startAsking();
        sendTaskRef.current = send().finally(() => {
          sendTaskRef.current = null;
        });
      }, 50);
    }
  });

  // Cerrar Ajustes: lo que antes hacía solo su botón LISTO, ahora
  // al cambiar de pestaña (voz, investigación profunda, modelo elegido).
  const closeSettings = async () => {
    setShowSettings(false);
    getVoiceInputEnabled().then(setVoiceInputEnabledState);
    // Deep Research is switched in Settings only.
    const drMode = await getDeepResearchMode();
    deepResearchModeRef.current = drMode;
    setDeepResearchEnabled(drMode);
    // Settings loads a newly chosen LLM itself; only re-run the full
    // init (with its loading screen) if what's loaded doesn't match.
    const llm = await resolveActiveModel("llm");
    if (ready && llamaEngine.getModelInfo()?.filename === llm.filename) {
      setActiveModel(llm);
    } else if (ready) {
      // Optimización 2026-11-08 (fase 1): con la pantalla lista, un
      // modelo distinto se trae bajo demanda (ModelSetupScreen ya lo
      // cargó al elegirlo, así que normalmente será un atajo); el
      // arranque completo solo corre si la pantalla aún no está lista.
      void ensureChatModel();
    } else {
      initModels();
    }
  };

  const effectiveTab: MainTab = showSettings ? "settings" : showNido ? "nido" : activeTab;

  // Pasada como usuario (2026-12-16): el modo conversación vive en el
  // chat. Al abrir otra pantalla (el mapa, la guía, Ajustes…) el chat y
  // su botón «Terminar» dejan de verse, pero la conversación seguía
  // escuchando y enviando por detrás. Ahora se cierra al salir del chat.
  const chatOnScreen =
    effectiveTab === "chat" &&
    !(showGuide || showExecutionTelemetry || showKnowledgeBase || showMap || showMemoryManager || showAbout || showMascot || showPaper || showTalk || showFamily || showHandoff);
  const endHandsFreeSession = handsFree.end;
  useEffect(() => {
    if (!chatOnScreen) endHandsFreeSession("unmount");
  }, [chatOnScreen, endHandsFreeSession]);
  // V-9 y VN-14: si se puede dictar, mirado otra vez cada vez que vuelve el chat.
  const voiceAvailable = useVoiceAvailable(chatOnScreen);
  const openVoiceSettings = useStable(() => {
    setSettingsSearch(t("modelSetupScreen.sections.voice"));
    selectTab("settings");
  });
  const startTalking = useStable(() => {
    // Con el dictado apagado en Ajustes, se escribe.
    if (!voiceInputEnabled) inputRef.current?.focus();
    // Se comprueba en el momento, siempre: voiceAvailable vale true al
    // montar, hasta que se mira, y en un teléfono sin dictado la voz se
    // abría un segundo y se cerraba callada, sin decir por qué (w7).
    else void canTalkOrSayWhy(t, openVoiceSettings).then((can) => can && handsFree.start());
  });
  useEffect(() => {
    if (!voiceWanted || !ready || !chatOnScreen) return;
    setVoiceWanted(false);
    startTalking();
  }, [voiceWanted, ready, chatOnScreen, startTalking]);

  const selectTab = (tab: MainTab) => {
    if (tab !== "settings") setSettingsSearch("");
    if (showSettings && tab !== "settings") void closeSettings();
    setShowNido(tab === "nido");
    setShowSettings(tab === "settings");
    setShowGuide(false);
    setShowKnowledgeBase(false);
    setOpenMap(null);
    setShowMemoryManager(false);
    setShowExecutionTelemetry(false);
    setShowAbout(false);
    setShowMascot(false);
    setShowPaper(false);
    setShowTalk(false);
    setShowFamily(false);
    setShowHandoff(false);
    setDrawerOpen(false);
    if (tab === "library" && activeTab !== "library") setLibrarySection("guides");
    setActiveTab(tab);
  };

  selectTabRef.current = selectTab;
  const openTab = useStable(selectTab);
  const openPointOnMap = useStable((at: Place) => setOpenMap({ at }));
  const openEmergency = useStable(() => selectTab("emergency"));
  const openDrawer = useStable(() => {
    void refreshSessions();
    setDrawerOpen(true);
  });
  // 0.1.46: el botón de pánico va en la cabecera principal y en la de NIDO
  // (que sustituye a esta pantalla mientras está abierta).
  const afterWipe = useStable(() => onRelaunchWizard?.());
  const panicNode = useMemo(
    () =>
      panicEnabled ? <PanicButton onWiped={afterWipe} onError={(msg) => setToast(`${t("panic.failedTitle")}: ${msg}`)} /> : null,
    [panicEnabled, afterWipe, setToast, t],
  );
  const closeDrawer = useStable(() => setDrawerOpen(false));
  const newChat = useStable(resetToNewChat);
  const openSession = useStable(selectSession);
  const askRemoveSession = useStable(removeSession);
  const composerActions = {
    runStaged: useStable(runStaged),
    handleSend: useStable(handleSend),
    stopGeneration: useStable(stopGeneration),
    cycleTone: useStable(cycleTone),
    toggleDeepResearch: useStable(toggleDeepResearch),
    pickPhoto: useStable(() => pickPhoto()),
    openPaper: useStable(() => setShowPaper(true)),
    handleEmergencySend: useStable(handleEmergencySend),
    startHandsFree: useStable(() => handsFree.start()),
    endHandsFree: useStable(() => handsFree.end()),
    showNotice: useStable((text: string) => setToast(text)),
    openTranslators: useStable(() => {
      setSettingsSearch(t("modelSetupScreen.translatorTitle"));
      selectTab("settings");
    }),
    openVoiceSettings,
  };
  // 0.1.55 (auditoría): «Atrás» de Android cierra lo que está abierto y luego
  // vuelve al Chat; antes salía de la app desde cualquier pantalla. Las
  // pantallas con su propio manejador (diálogos de clave) se registran después
  // y tienen prioridad.
  backActionRef.current = () => {
    if (drawerOpen) {
      setDrawerOpen(false);
      return true;
    }
    if (showGuide || showExecutionTelemetry || showKnowledgeBase || showMap || showMemoryManager || showAbout || showMascot || showPaper || showTalk || showFamily || showHandoff) {
      setShowGuide(false);
      setShowExecutionTelemetry(false);
      setShowKnowledgeBase(false);
      setOpenMap(null);
      setShowMemoryManager(false);
      setShowAbout(false);
      setShowMascot(false);
      setShowPaper(false);
      setShowTalk(false);
      setShowFamily(false);
      setShowHandoff(false);
      return true;
    }
    if (showSettings || showNido || activeTab !== "chat") {
      selectTab("chat");
      return true;
    }
    return false;
  };

  const withTabs = (node: React.ReactNode) => (
    <View style={styles.flex}>
      <View style={styles.flex}>{node}</View>
      {/* La conversación ya deja libre el alto del teclado: con la barra debajo, la caja flotaba un hueco por encima. */}
      {(keyboardHeight === 0 || effectiveTab !== "nido") && <BottomTabBar active={effectiveTab} onSelect={openTab} />}
    </View>
  );

  const drawerItems: DrawerItem[] = useMemo(() => [
    { key: "emergency", icon: "warning", label: t("tabs.emergency"), onPress: () => openTab("emergency") },
    { key: "guide", icon: "compass", label: t("guide.drawer"), onPress: () => setShowGuide(true) },
    { key: "paper", icon: "summary", label: t("chatScreen.drawerItems.paper"), onPress: () => setShowPaper(true) },
    { key: "talk", icon: "voice", label: t("chatScreen.drawerItems.talk"), onPress: () => setShowTalk(true) },
    { key: "family", icon: "nest", label: t("chatScreen.drawerItems.family"), onPress: () => setShowFamily(true) },
    { key: "map", icon: "map", label: t("chatScreen.drawerItems.map"), onPress: () => setOpenMap({ at: null }) },
    { key: "prompts", icon: "ideas", label: t("chatScreen.drawerItems.prompts"), onPress: () => setShowPromptIdeas(true) },
    { key: "knowledge", icon: "knowledge", label: t("chatScreen.drawerItems.myDocuments"), onPress: () => {
      openTab("library");
      // Después de openTab (que vuelve a «Guías» al entrar): el último set gana.
      setLibrarySection("documents");
    } },
    { key: "memory", icon: "memory", label: t("chatScreen.drawerItems.memory"), onPress: () => setShowMemoryManager(true) },
    { key: "settings", icon: "settings", label: t("chatScreen.drawerItems.settings"), onPress: () => openTab("settings") },
    { key: "telemetry", icon: "telemetry", label: t("chatScreen.drawerItems.telemetry"), onPress: () => setShowExecutionTelemetry(true) },
    { key: "nido", icon: "pairing", label: "NIDO", onPress: () => openTab("nido") },
    { key: "handoff", icon: "devices", label: t("chatScreen.drawerItems.handoff"), onPress: () => setShowHandoff(true) },
    { key: "about", icon: "info", label: t("chatScreen.drawerItems.about"), onPress: () => setShowAbout(true) },
  ], [t, openTab]);

  if (deviceEvalRequest) {
    return (
      <ReadingColumn>
        <EvaluationScreen deviceRequest={deviceEvalRequest} onClose={() => setDeviceEvalRequest(null)} />
      </ReadingColumn>
    );
  }

  if (showGuide) {
    return (
      <ReadingColumn>
        <UserGuideScreen onClose={() => setShowGuide(false)} onTryExample={tryGuideExample} />
      </ReadingColumn>
    );
  }

  if (showExecutionTelemetry) {
    return (
      <ReadingColumn>
        <ExecutionTelemetryScreen chatBusy={generating} onClose={() => setShowExecutionTelemetry(false)} />
      </ReadingColumn>
    );
  }

  if (showKnowledgeBase) {
    return (
      <ReadingColumn>
        <KnowledgeBaseScreen incoming={documentFiles?.map((f) => ({ uri: f.uri, name: f.name, mimeType: f.mime, lastModified: 0 }))} onClose={() => { setShowKnowledgeBase(false); setDocumentFiles(undefined); }} />
      </ReadingColumn>
    );
  }

  const map = openMap ? (
    <ReadingColumn>
      <MapScreen openAt={openMap.at} onClose={() => setOpenMap(null)} />
    </ReadingColumn>
  ) : null;
  if (map && !showNido) return map;

  if (showMemoryManager) {
    return (
      <ReadingColumn>
        <MemoryManagerScreen onClose={() => setShowMemoryManager(false)} />
      </ReadingColumn>
    );
  }

  if (showMascot) {
    return <MascotScreen onClose={() => setShowMascot(false)} />;
  }

  if (showPaper) {
    return (
      <ReadingColumn>
        <PaperScreen initialFiles={paperFiles} onClose={() => { setShowPaper(false); setPaperFiles(undefined); }} ensureModel={ensureChatModel} modelBusy={generating} />
      </ReadingColumn>
    );
  }

  if (showHandoff) {
    return (
      <ReadingColumn>
        <HandoffScreen onClose={() => setShowHandoff(false)} onReceived={() => { setShowHandoff(false); onFilesArrived?.(); }} />
      </ReadingColumn>
    );
  }

  if (showFamily) {
    return (
      <ReadingColumn>
        <FamilyScreen onClose={() => setShowFamily(false)} onOpenNido={() => openTab("nido")} />
      </ReadingColumn>
    );
  }

  if (showTalk) {
    return (
      <TalkScreen
        onClose={() => setShowTalk(false)}
        ensureModel={ensureChatModel}
        smallModel={activeModel !== null && activeModel.sizeBytes < SMALL_TRANSLATOR_BYTES}
        onOpenTranslators={() => {
          setShowTalk(false);
          composerActions.openTranslators();
        }}
        onOpenVoiceSettings={() => {
          setShowTalk(false);
          composerActions.openVoiceSettings();
        }}
      />
    );
  }

  if (showAbout) {
    return <AboutScreen onClose={() => setShowAbout(false)} />;
  }

  if (showSettings) {
    return withTabs(
      <ModelSetupScreen
        mode="optional"
        initialQuery={settingsSearch}
        onOpenGuide={() => {
          void closeSettings();
          setActiveTab("library");
          setShowGuide(true);
        }}
        onRelaunchWizard={onRelaunchWizard}
        onOpenLibrary={onOpenLibrary && (() => onOpenLibrary())}
        onOpenMemory={() => setShowMemoryManager(true)}
        onOpenTelemetry={() => setShowExecutionTelemetry(true)}
        onOpenAbout={() => setShowAbout(true)}
        onOpenMascot={() => setShowMascot(true)}
      />
    );
  }

  if (showNido) {
    // El punto de un mensaje se abre en el mapa sin desmontar la
    // conversación: al cerrarlo se vuelve a ella, tal como estaba.
    return (
      <View style={styles.flex}>
        <View style={map ? styles.hidden : styles.flex}>
          {withTabs(
            <NidoScreen
              onClose={() => {
                setShowNido(false);
                setActiveTab("chat");
              }}
              onOpenMap={openPointOnMap}
              panicSlot={panicNode}
            />
          )}
        </View>
        {map}
      </View>
    );
  }

  if (activeTab === "emergency") {
    return withTabs(
      <EmergencyScreen
        onAsk={(question, guideKey) => {
          selectTab("chat");
          askInEmergency(question, guideKey);
        }}
        // A descargar los números del país: antes abría el lector de guías,
        // donde no se descarga nada.
        onOpenLibrary={() => {
          selectTab("library");
          setLibrarySection("packs");
        }}
        onOpenFamily={() => setShowFamily(true)}
      />
    );
  }

  if (activeTab === "library") {
    return withTabs(
      <ReadingColumn>
        <LibraryScreen
          key={librarySection}
          initialSection={librarySection}
          onOpenLibrary={(target) => onOpenLibrary?.(target)}
          onOpenGuide={() => setShowGuide(true)}
          onOpenPromptIdeas={() => {
            selectTab("chat");
            setShowPromptIdeas(true);
          }}
        />
      </ReadingColumn>
    );
  }

  // Contextos de las piezas de render partidas (ui/chat/*): los mismos
  // valores que antes leían en línea, en el mismo render.
  const messageRowCtx = { processing, generating, shownReasoning, reuseMessage, styles, colors, toggleReasoning, t, dangerTextColor, setGuideReaderChunkId, warningTextColor, retryLastMessage, rateMessage, reportMessage, toggleListen, speakingId, handsFreeActive: handsFree.state !== "idle", copyMessage, copiedMessageId, showMapAt, openEmergency };
  const homeCtx = { styles, colors, t, updateInput, inputRef, setShowGuide, openMascot: () => setShowMascot(true), room: homeRoom };
  const composerCtx = { ...composerActions, styles, colors, gutter, lineRoom: (windowWidth - 2 * gutter) / fontScale, pendingPhoto, t, dropPhoto, staged, ready, generating, recordChipDrop, setStaged, personalityId, deepResearchEnabled, dictating, dictationPhase, voiceInputEnabled, voiceAvailable, setDictating, inputValueRef, updateInput, inputRef, input, stopping, i18n, handsFreeState: handsFree.state };

  return (
    <LinearGradient
      colors={[colors.bg.black, colors.bg.black]}
      style={styles.container}
    >
      {/* Rediseño 2026-10-10: sin halos de fondo. Eran colores fijos
          (cian/esmeralda de un diseño anterior) ajenos a la paleta del tema. */}

      <View style={[styles.flex, { paddingBottom: keyboardHeight }]} {...behindDrawer}>
        <ChatHeader
          activeModelLabel={activeModel?.label}
          onOpenDrawer={openDrawer}
          onNewChat={newChat}
          panicSlot={panicNode}
          onOpenEmergency={openEmergency}
        />

        {/* Solo mientras investiga: que está encendido ya lo dice la caja, junto a donde se escribe. */}
        {deepResearchActive && (
          <View style={styles.deepResearchBanner}>
            <View style={styles.deepBannerPill}>
              <NidoIcon name="deep-research" size={14} />
              <Text style={[styles.deepBannerText, { color: kc.accentText }]}>
                {t("chatScreen.deepResearchBanner")}
              </Text>
            </View>
          </View>
        )}

        {loadError && (
          <ModelLoadErrorCard
            error={loadError}
            onOpenSettings={() => setShowSettings(true)}
            onRelaunchWizard={onRelaunchWizard}
            onRetry={initModels}
          />
        )}

        {!ready && !loadError && (
          <View style={styles.loadingBanner}>
            <ActivityIndicator color={kc.accent} size="small" />
            <Text style={[styles.loadingBannerText, { color: kc.accentText }]}>{loadStatus}</Text>
          </View>
        )}

        {/* Optimización 2026-11-08 (fase 1): con la pantalla lista, la
            carga bajo demanda del modelo se anuncia con la misma
            franja — «Cargando modelo…» mientras el primer envío (o el
            primero tras una descarga por inactividad) lo trae. */}
        {ready && loadStatus !== null && !loadError && (
          <View style={styles.loadingBanner}>
            <ActivityIndicator color={kc.accent} size="small" />
            <Text style={[styles.loadingBannerText, { color: kc.accentText }]}>{loadStatus}</Text>
          </View>
        )}

        {/* 0.1.51: la protección por hardware se ofrece aquí, no solo en Ajustes. */}
        <RestoreHealthBanner />
        <VaultOfferBanner />

        {/* N-11: antes de que el tope quite nada, se dice. En su franja. */}
        {chatSpace?.nearlyFull && (
          <View style={styles.chatFull} accessibilityLiveRegion="polite" testID="chat-nearly-full">
            <Text style={[styles.chatFullText, { color: colors.text.secondary }]}>{t("chatScreen.nearlyFull")}</Text>
            <Pressable onPress={() => void resetToNewChat()} style={styles.loadEarlier} accessibilityRole="button">
              <Text style={[styles.loadEarlierText, { color: kc.accentText }]}>{t("chatScreen.nearlyFullNew")}</Text>
            </Pressable>
          </View>
        )}

        {/* 0.1.108: la lista vive en su propio flex para que el botón
            de ir al final flote sobre ella, abajo, en la columna de NIDO. */}
        <View style={styles.flex}>
        <FlatList
          key={listKey}
          style={styles.flex}
          data={messages}
          keyExtractor={(m) => m.id}
          // 0.1.117: con el chat vacío el inicio ocupa la altura y se centra.
          contentContainerStyle={
            messages.length === 0
              ? [styles.list, styles.listEmpty, { paddingHorizontal: gutter }]
              : [styles.list, { paddingHorizontal: gutter }]
          }
          // Al escribirse la respuesta se salta sin animar: cada trozo empezaba un
          // desplazamiento antes de que acabara el anterior, y la vista se quedaba atrás.
          {...listProps(!generating)}
          onLayout={(e) => {
            // También con mensajes: medido solo con el chat vacío, se quedaba con el hueco
            // de cuando el teclado estaba abierto y el chat nuevo salía sin NIDO.
            setHomeRoom(Math.floor(e.nativeEvent.layout.height));
            // Con el teclado abierto se está escribiendo: a la vista queda el final.
            chatScroll.resized(e.nativeEvent.layout.height, keyboardHeight > 0);
          }}
          renderItem={({ item }) => <ChatMessageRow item={item} ctx={messageRowCtx} />}
          ListEmptyComponent={messages.length === 0 ? <ChatHome ctx={homeCtx} /> : null}
          // Auditoría 0.1.146 (C-01): la página anterior, a petición.
          ListHeaderComponent={
            hasEarlier ? (
              <Pressable
                onPress={() => void loadEarlier()}
                disabled={loadingEarlier}
                style={styles.loadEarlier}
                accessibilityRole="button"
                accessibilityState={{ busy: loadingEarlier }}
                testID="chat-load-earlier"
              >
                <Text style={[styles.loadEarlierText, { color: kc.accentText }]}>
                  {loadingEarlier ? t("chatScreen.loadingEarlier") : t("chatScreen.loadEarlier")}
                </Text>
              </Pressable>
            ) : chatSpace && chatSpace.removed > 0 ? (
              <Text style={[styles.chatFullText, styles.chatTrimmed, { color: colors.text.secondary }]} testID="chat-trimmed">
                {t("chatScreen.trimmed", { count: chatSpace.removed })}
              </Text>
            ) : null
          }
          // Al poner la página anterior delante, lo que se estaba leyendo
          // no salta.
          maintainVisibleContentPosition={hasEarlier || loadingEarlier ? { minIndexForVisible: 0 } : undefined}
          // Auditoría 0.1.146 (C-04): ventana fija de filas montadas.
          initialNumToRender={12}
          maxToRenderPerBatch={8}
          windowSize={9}
        />
        <ScrollToBottomButton
          visible={awayFromBottom}
          left={toBottomLeft(gutter)}
          onPress={goToBottom}
          accessibilityLabel={t("chatScreen.scrollToBottom")}
        />
        </View>

        {/* Input Bar */}
        <ChatComposer ctx={composerCtx} />

        {showOnboarding && (
          <GuideOnboarding
            onDone={finishOnboarding}
            onTryExample={tryGuideExample}
            onOpenGuide={() => {
              finishOnboarding();
              setShowGuide(true);
            }}
          />
        )}

        <IncomingSheet
          incoming={incoming}
          onFiles={(choice, files) => void takeIncomingFiles(choice, files)}
          onText={(choice, text) => void takeIncomingText(choice, text)}
          onDismiss={dropIncoming}
        />
        {showPromptIdeas && (
          <PromptIdeas
            onDismiss={() => setShowPromptIdeas(false)}
            onUsePrompt={(prompt) => {
              updateInput(prompt, "example");
              setShowPromptIdeas(false);
              requestAnimationFrame(() => inputRef.current?.focus());
            }}
          />
        )}
      </View>

      {keyboardHeight === 0 && (
        <View {...behindDrawer}>
          <BottomTabBar active="chat" onSelect={openTab} />
        </View>
      )}
      <SourceReader chunkId={guideReaderChunkId} used={messages.some((m) => m.guideChunkId === guideReaderChunkId)} onClose={() => setGuideReaderChunkId(null)} />

      <Drawer
        open={drawerOpen}
        onClose={closeDrawer}
        items={drawerItems}
        sessions={sessions}
        activeSessionId={activeSessionId}
        onNewChat={newChat}
        onSelectSession={openSession}
        onDeleteSession={askRemoveSession}
      />

      {toast && <Toast message={toast.message} icon={toast.icon} onHide={() => setToast(null)} />}
    </LinearGradient>
  );
}
