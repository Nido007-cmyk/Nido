/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * El envío de un turno del chat (antes el cuerpo de send() en ChatScreen).
 *
 * send() sigue siendo el mismo useCallback con las mismas dependencias: arma
 * este contexto con los valores de su cierre en el momento de la llamada y
 * delega aquí. Cada valor es el mismo que el cuerpo leía antes en línea.
 */

import { isTranslatorFile } from "../../translate/translatorModel";
import { answerFromPackFacts, packCountryNames } from "../../rag/packs";
import { crisisWithoutLine, foldText, PLAIN_CRISIS } from "../../rag/packFacts";
import { petIsThePatient } from "../../routing/petPatient";
import { answerFromGuide, answerFromGuideKey, coherenceSubstitute, crisisFirstAid, guidesToOffer } from "../../rag/guideAnswerRun";
import { crisisNeedsHelpNow, withFirstAid } from "../../rag/saidGuide";
import { verifiedImportedPacks } from "../../services/packImporter";
import { listCustomCollections } from "../../rag/db";
import { notification, NotificationFeedbackType } from "../../services/haptics";
import { isBlankMessageText } from "./blankText";
import { llamaEngine } from "../../inference/LlamaEngine";
import { retrieve, assemblePrompt, RetrievedChunk, ConversationTurn } from "../../rag/retrieve";
import { fixPaySlip } from "../../lang/relay";
import { fixPersons, forModel } from "../../agent/told";
import { inOwnWords, OWN_WORDS_NOTE, takesOwnWordsNote } from "../../agent/told/ownWords";
import { personExamples } from "../../rag/personExamples";
import { noteTurnShape } from "../../rag/turnShape";
import { assembleChatMessages, chatPublicPrefix, contextualizeQuery, degradableGenTokens, judgeChunkList, turnLanguage, ANSWER_CONTEXT_CHUNKS } from "../../rag/pure";
import { classifyTask, isRetrievalIrrelevant, isCreativeRequest } from "../../routing/classify";
import { fallbackOutcome } from "./fallbackOutcome";
import { shouldReasonThisTurn } from "../../routing/calculationQuestion";
import { CRISIS, guidesBeside, guideToDoubt } from "../../routing/guideByMeaning";
import { semanticDanger, semanticMeaning } from "../../services/semanticDanger";
import { emergencyTurnOutcome, gatePreemptsDeepResearch, healthSafeProvenance, healthSafeText, isEmergencySituation, isHealthQuestion, noSourcesOutcome, shouldSubstituteSafeText } from "../../routing/emergencyGate";
import type { TaskType } from "../../routing/types";
import { MODEL_CATALOG } from "../../models/manifest";
import { getChosenEmergencyRegion, getPersonalityId, getCustomSystemPrompt, getMaxTokens, getReadAloudEnabled, getAdaptiveRoutingEnabled, getChatCreativity } from "../../models/settings";
import { answerSampling, DEFAULT_CREATIVITY } from "../../models/creativity";
import { runDeepResearch, ResearchProgress } from "../../services/orchestrator";
import { plannedChatModel, runAdaptiveChat } from "../../services/adaptiveChat";
import { speakAloud } from "../../voice/tts";
import { isHandsFreeActive } from "../../voice/handsFree";
import { tokensPerSecond } from "../../eval/evalHarness.pure";
import { showSecureAlert } from "nido-secure-dialog";
import { errorReason } from "../userFacingError";
import { classifyIntent } from "../../agent/loop/intent";
import { asksSomething, isCareQuestion, isGenericMemoryQuestionShape, memoryFullCoverageHit, memoryGateHit, memoryProbeWitness, onlyYouKnow } from "../../agent/loop/memoryQuery";
import { allergyWarning, careContextBlock, careContextFacts } from "../../agent/loop/careMemory";
import { beginUserTurn, choiceTurnKind, resetConversationState } from "../../agent/loop/toolRouter";
import { answersOpenQuestion, directTurn } from "../../agent/instant/turn";
import { withoutSentenceCount } from "../../agent/instant/lengthAsk";
import { planSend } from "../../agent/input/sendPlan";
import { gateActionClaims } from "../../agent/loop/actionClaims";
import { runAgentLoop, assertPromptBudget, estimatePromptTokens, agentExitNeedsGroundingNet } from "../../agent/loop/agentLoop";
import { buildToolHandlers, searchPhoneContacts } from "../../agent/tools/handlers";
import { matchSmallTalk, smallTalkSessionTitle } from "../../agent/loop/smallTalk";
import { leaveInBox } from "./leaveInBox";
import { emergencyTableTextForRegion, unknownCountryText, withCountryNumber, withEmergencyCall } from "../../agent/loop/safetyAnswers";
// IN-15: la tabla de seguridad, una vez por texto (la puerta de Investigar y el compositor la piden también).
import { matchSafetyAnswer } from "../../agent/loop/safetyAnswerOnce";
import { agentFallbackText, generationCutNote, toFallbackLang } from "../../agent/loop/fallbackText";
import { confirmVerb, describePolicyConfirmation } from "../../agent/policy/confirmText";
import { verifyGroundedAnswer, noSourcesAnswer, type GroundingStatus } from "../../rag/grounding";
import { buildJudgeSemanticContext } from "../../rag/semanticContext";
import { snapshot as loadMemorySnapshot } from "../../agent/memory/memoryStore";
import { type SentenceProvenance } from "../../rag/provenance";
import { guideAnswerProvenance } from "../../rag/guideAnswer";
import { DEFAULT_PERSONALITY_ID, getPersonality } from "../../constants/personalities";
import { createSession, addMessage as persistMessage, addAssistantDraft, finishAssistantMessage, deleteMessage, setSessionTitle, setSessionSummary, pruneSessions } from "../../services/chatHistory";
import { summarizeConversation } from "../../services/summarize";
import type { BackgroundSummary } from "./backgroundSummary";
import type { Prewarm } from "./prewarm";
import { titleFromQuestion } from "../../services/sessionTitle";
import { stripThinking } from "../../services/thinking";
import { buildEvidenceCard, servedSourceIndex, abstentionGuideChunkId } from "../../rag/evidenceCard";
import { findDateConflicts, findNumberConflicts } from "../../rag/sourceCheck";
import { getDisabledTools } from "../../agent/tools/toolPermissions";
import { composeGuideAnswer } from "../../guide/guideAnswer";
import { guideTopicFor } from "../../guide/guideHelp";
import { answerKnowledgeQueryWithCategory, toIdentityLocale, knowledgeSessionTitle } from "../../rag/selfKnowledge";
import { recordQueryStats, trackPeakRss, QueryStats } from "../../services/telemetry";
import { recordExecution } from "../../services/executionTelemetry";
import { recordRouterSample } from "../../services/routerStats";
import { looksLikeMissedCommand, recordMissedPhrase } from "../../services/missedPhrases";
import { trimRepetitionLoop } from "../../inference/repetitionGuard";
import { trimToCompleteSentences } from "../../inference/completeSentences";
import { getMemoryInfo } from "ram-monitor";
import { userFacingError } from "../userFacingError";
import { historyForModel, previousUserText } from "../chatRetry";
import { researchStageLabel, resolveActiveModel } from "./chatScreenModel";
import { verbatimStart, verbatimTurns } from "./verbatimWindow";
import type { Message } from "./chatScreenModel";
import type { IconName } from "../components/icons/iconRegistry";
import type { Dispatch, RefObject, SetStateAction } from "react";
import { CatalogModel } from "../../models/manifest";
import { type ChoiceStore } from "../../agent/loop/toolRouter";
import { type InputSource, type Segment } from "../../agent/input/provenance";
import { ProcessingStatus } from "../ProcessingIndicator";
import { SendGuard } from "../sendGuard";
import type { useTranslation } from "react-i18next";
import type { MemorySettings } from "../../models/settings";
import type { Place } from "../../maps/places";

type TFunction = ReturnType<typeof useTranslation>["t"];
type I18nInstance = ReturnType<typeof useTranslation>["i18n"];

export interface ChatSendContext {
  pendingPhotoRef: RefObject<{ uri: string; name: string; } | null>;
  input: string;
  t: TFunction;
  generating: boolean;
  ready: boolean;
  dictatingRef: RefObject<boolean>;
  sendGuardRef: RefObject<SendGuard>;
  lastChatActivityRef: RefObject<number>;
  ensureChatModel: (planned?: CatalogModel) => Promise<boolean>;
  lastModelLoadErrorRef: RefObject<unknown>;
  segmentsRef: RefObject<Segment[]>;
  setStaged: Dispatch<SetStateAction<{ text: string; lang: string; deep: boolean; label: string; runText: string; draft: string; } | null>>;
  inputValueRef: RefObject<string>;
  i18n: I18nInstance;
  deepResearchModeRef: RefObject<boolean>;
  pendingGuideKeyRef: RefObject<{ text: string; guideKey: string; } | null>;
  stagedRef: RefObject<{ text: string; lang: string; deep: boolean; label: string; runText: string; draft: string; } | null>;
  updateInput: (next: string, source?: InputSource | undefined) => void;
  setGeneratingNow: (value: boolean) => void;
  stopRequestedRef: RefObject<boolean>;
  activeSessionId: string | null;
  setActiveSessionId: Dispatch<SetStateAction<string | null>>;
  setMessages: Dispatch<SetStateAction<Message[]>>;
  setProcessing: Dispatch<SetStateAction<{ messageId: string; status: ProcessingStatus; label?: string | undefined; icon?: IconName | undefined; } | null>>;
  activeModelRef: RefObject<CatalogModel | null>;
  lastTurnLangRef: RefObject<string | null>;
  choiceStoreRef: RefObject<ChoiceStore>;
  dropPhoto: () => void;
  memorySettingsRef: RefObject<MemorySettings>;
  refreshSessions: () => Promise<void>;
  setStopping: Dispatch<SetStateAction<boolean>>;
  setPhoto: (p: { uri: string; name: string; } | null) => void;
  agentAbortRef: RefObject<AbortController | null>;
  messagesRef: RefObject<Message[]>;
  sessionSummaryRef: RefObject<string | null>;
  setDeepResearchActive: Dispatch<SetStateAction<boolean>>;
  setActiveModel: Dispatch<SetStateAction<CatalogModel | null>>;
  background: BackgroundSummary;
  prewarm: Prewarm;
  activeSessionIdRef: RefObject<string | null>;
  /** Abre el mapa, con un punto señalado o sin él. */
  openMap: (at: Place | null) => void;
}

/** ¿Hay documentos o paquetes de la persona donde buscar? Si no se puede saber, se supone que sí. */
async function hasOwnDocuments(): Promise<boolean> {
  try {
    if ((await listCustomCollections()).some((c) => c.active)) return true;
    return (await verifiedImportedPacks()).size > 0;
  } catch {
    return true;
  }
}

export async function runChatSend(override: { text: string; draft: string; segments?: Segment[] } | undefined, ctx: ChatSendContext) {
  const {
    pendingPhotoRef,
    input,
    t,
    generating,
    ready,
    dictatingRef,
    sendGuardRef,
    lastChatActivityRef,
    ensureChatModel,
    lastModelLoadErrorRef,
    segmentsRef,
    setStaged,
    inputValueRef,
    i18n,
    deepResearchModeRef,
    pendingGuideKeyRef,
    stagedRef,
    updateInput,
    setGeneratingNow,
    stopRequestedRef,
    activeSessionId,
    setActiveSessionId,
    setMessages,
    setProcessing,
    activeModelRef,
    lastTurnLangRef,
    choiceStoreRef,
    dropPhoto,
    memorySettingsRef,
    refreshSessions,
    setStopping,
    setPhoto,
    agentAbortRef,
    messagesRef,
    sessionSummaryRef,
    setDeepResearchActive,
    setActiveModel,
    background,
    prewarm,
    activeSessionIdRef,
    openMap,
  } = ctx;
    // 0.1.126: con una foto elegida y sin texto, la pregunta por defecto.
    const photoTurn = !override && pendingPhotoRef.current !== null;
    // I-14: un texto de solo invisibles cuenta como vacío, con la
    // misma decisión que el botón de enviar (blankText): antes el
    // trim() lo dejaba pasar y llegaba al modelo con la burbuja vacía.
    const trimmedInput = (override?.text ?? input).trim();
    const query = (isBlankMessageText(trimmedInput) ? "" : trimmedInput) || (photoTurn ? t("chatScreen.photo.defaultQuestion") : "");
    // I-05: las dos lecturas de la puerta sobre el texto del turno
    // se calculan UNA vez aquí. Abajo se llamaba a
    // isEmergencySituation / isHealthQuestion hasta nueve veces
    // sobre el mismo query en el mismo turno, cada una recorriendo
    // sus tablas léxicas enteras.
    const turnIsEmergency = isEmergencySituation(query);
    const turnIsHealth = isHealthQuestion(query);
    // 2026-12-23 (tablet): lo que le pasa a un perro o a un gato no es salud
    // de una persona: tampoco la capa por significado lo cambia por el texto
    // de salud para personas (petPatient.ts).
    const turnIsPet = petIsThePatient(foldText(query));
    // FIX 2026-10-09: no enviar antes de que los motores estén listos.
    // El carrusel de sugerencias llena el input programáticamente (evade
    // `editable={ready}`) y el teclado puede disparar onSubmitEditing
    // antes de que llamaEngine/embeddingEngine terminen de cargar,
    // lo que causaba cierre inmediato del app al enviar la sugerencia
    // de recordatorio recién abierto el chat.
    if (!query || generating || !ready) return;
    // H-1 (auditoría profunda): ninguna vía de envío (botón, teclado, chip,
    // ejemplos) entra mientras el dictado graba o transcribe.
    if (dictatingRef.current) return;
    // N3 (2026-09-28): synchronous in-flight guard. `setGeneratingNow(true)` is
    // batched, so two taps in the same tick both see stale `generating ===
    // false` through the closure. The ref is set synchronously here, before
    // any await, so the second tap observes the first and bails out. Release
    // happens in the outer finally: every exit path (early returns, errors)
    // passes through it, so the button can never be left permanently blocked.
    if (!sendGuardRef.current.tryAcquire()) return;
    try {
    // Auditoría 2026-12-23 (decisión del dueño): el mensaje de la persona
    // inmediatamente anterior en esta conversación, leído aquí, antes de
    // que el turno de ahora entre en la lista. Solo él llega a la decisión
    // de crisis (matchSafetyAnswer → crisisFollowUpFires), y solo su texto:
    // se vuelve a juzgar con las mismas funciones puras. Sin conversación
    // abierta no hay anterior.
    const priorUserText = activeSessionId ? previousUserText(messagesRef.current) : null;
    // Optimización 2026-11-08 (fase 1): el modelo es residente bajo
    // demanda. 2026-11-11 (carga cuando se necesita): «bajo demanda» es cuando el turno lo NECESITA,
    // no al pulsar enviar. Hasta la 0.1.93 el envío cargaba el modelo
    // antes de mirar el texto: una pregunta que responde la capa
    // determinista o una guía (y que por ley no llega al modelo)
    // esperaba igual la carga entera y ocupaba su memoria, y si el
    // modelo no cabía el envío se detenía ahí — sin número de
    // emergencia, sin texto fijo y sin guía. Ahora cada camino que
    // genera llama a requireChatModel justo antes de usar el motor
    // (bucle del agente, Investigar, ruta adaptativa y ruta fija); lo
    // que no genera no lo toca. Si el modelo no cabe, el error real
    // de la carga sube al catch del turno (burbuja con el motivo) y la
    // tarjeta de memoria queda puesta por ensureChatModel, como antes.
    lastChatActivityRef.current = Date.now();
    // Lo que se preparaba mientras escribía se deja, y no se espera: una guía no usa el modelo.
    prewarm.drop();
    /** Hasta que nadie más use el motor: ni la preparación ni el resumen de lo antiguo. */
    const freeEngine = async (): Promise<void> => {
      await prewarm.free();
      await background.free();
    };
    let turnModelLoadMs = 0;
    const requireChatModel = async (planned?: CatalogModel): Promise<void> => {
      await freeEngine();
      const resident = llamaEngine.getModelInfo()?.filename;
      if (llamaEngine.isLoaded && !isTranslatorFile(resident) && (!planned || resident === planned.filename)) return;
      const loadT0 = performance.now();
      const ok = await ensureChatModel(planned);
      turnModelLoadMs += performance.now() - loadT0;
      if (!ok) throw lastModelLoadErrorRef.current ?? new Error("NIDO: model not loaded");
    };
    // 0.1.38 (enrutado por tramo): lo pegado o compartido no llega al
    // router; si sobra texto alrededor de una orden, la orden se prepara
    // como chip y solo el toque la ejecuta. El toque llega aquí como
    // `override` (el plan ya se hizo).
    let inertRouting = false;
    if (!override) {
      const plan = planSend(query, segmentsRef.current);
      if (plan.kind === "stage") {
        setStaged({
          text: inputValueRef.current,
          lang: i18n.resolvedLanguage ?? i18n.language,
          deep: deepResearchModeRef.current,
          label: plan.label,
          runText: plan.runText,
          draft: plan.draft,
        });
        return;
      }
      inertRouting = plan.kind === "inert";
    }
    // Espejo §1, pieza A: la clave de guía del botón de Emergencia
    // se consume aquí, con el turno ya decidido: solo viaja si el
    // texto que sale es, palabra por palabra, la pregunta que la
    // trajo (ver pendingGuideKeyRef).
    const pendingGuide = pendingGuideKeyRef.current;
    pendingGuideKeyRef.current = null;
    const turnGuideKey = pendingGuide && pendingGuide.text === query ? pendingGuide.guideKey : undefined;
    // 0.1.37: los seguimientos («¿qué te recuerdo?», «Haz uno») valen solo
    // para el turno siguiente.
    beginUserTurn();

    // El resumen de lo antiguo se corta, y no se espera: una guía no usa el modelo.
    background.drop();

    // IN-9: lo que había en la caja, con su procedencia, por si el
    // guardado falla y tiene que volver tal cual (lo pegado, pegado).
    const boxBeforeSend = { draft: inputValueRef.current || input, segments: segmentsRef.current };
    // Tras el toque de un chip, lo demás vuelve a la caja como borrador.
    segmentsRef.current = [];
    inputValueRef.current = "";
    // 0.1.43: con override el chip se está EJECUTANDO (llegó por su toque),
    // no cayendo: se marca consumido para que updateInput no lo cuente
    // como caída. Sin override no se toca: si había un chip y se envió
    // otra cosa, su caída la registra updateInput (text_edited).
    if (override) stagedRef.current = null;
    leaveInBox(override, updateInput, segmentsRef);
    setStaged(null);
    setGeneratingNow(true);
    stopRequestedRef.current = false;

    let sessionId = activeSessionId;
    const isNewSession = !sessionId;
    // 0.1.126: el mensaje guardado dice que iba con una foto; la foto no se guarda.
    const shownQuery = photoTurn ? `${t("chatScreen.photo.marker")} ${query}` : query;
    const userMsg: Message = { id: `${Date.now()}-u`, role: "user", text: shownQuery };
    const assistantId = `${Date.now()}-a`;
    try {
      if (!sessionId) {
        const session = await createSession(t("chatHeader.newChatSession"));
        sessionId = session.id;
        setActiveSessionId(sessionId);
      }
      // Explicit id, matching the in-memory message id used for the FlatList
      // key/React state — so a thumbs-up/down tap on this exact message can
      // reference `item.id` directly as answer_feedback's foreign key later,
      // rather than needing a separate id-mapping step.
      await persistMessage(sessionId, "user", shownQuery, userMsg.id);
    } catch (e) {
      // I-09: la caja se vació ANTES de guardar (arriba), así que un
      // fallo al crear la sesión o al persistir (disco lleno) se
      // llevaba el texto de la persona sin dejar rastro: la burbuja
      // de error salía y el mensaje se había perdido. El borrador
      // vuelve a la caja tal como estaba y el error sigue su curso
      // de siempre. Con override no hay nada que devolver: el texto
      // venía de un chip y la caja ya guarda su borrador.
      // IN-9: vuelve con sus tramos. Como «escrito» perdía la cerca, y
      // lo pegado o compartido («borra todos mis recordatorios» dentro
      // de un mensaje reenviado) pasaba al reenviarlo como orden propia.
      if (!override && boxBeforeSend.draft) leaveInBox(boxBeforeSend, updateInput, segmentsRef);
      throw e;
    }
    // 2026-10-30: la fila de la respuesta nace ya, vacía y marcada como
    // interrumpida. La completa finishAssistantMessage al terminar la
    // generación, o la borra deleteMessage si no hubo respuesta; si el
    // proceso muere antes, la fila queda y al reabrir hay aviso en vez de
    // silencio. Un fallo de esta escritura no bloquea la respuesta:
    // finishAssistantMessage es un upsert y la guarda igual al final.
    await addAssistantDraft(sessionId, assistantId).catch(() => {});

    setMessages((prev) => [...prev, userMsg, { id: assistantId, role: "assistant", text: "" }]);
    setProcessing({ messageId: assistantId, status: "retrieving" });

    // The loaded model answers unless adaptive routing picks another (its telemetry overrides this).
    const baseModelId = activeModelRef.current?.id;
    let fixedTaskType: TaskType | undefined;
    const peakRss = trackPeakRss(() => {
      try {
        return getMemoryInfo().rssBytes;
      } catch {
        return 0;
      }
    });
    const startTime = performance.now();
    let ttftMs = 0;
    let tokensGenerated = 0;
    // 0.1.123: las cifras de «Última respuesta» son solo de este turno.
    llamaEngine.beginVisibleTurn();
    let assistantText = "";

    // --- Deterministic self-knowledge (2026-09-28) ---
    // Identity/capability/advantage/roadmap/usage questions are answered
    // from the bundled knowledge base — no agent loop, no retrieval, no
    // model. This is the fix for the live-evidence failures (chat "What's
    // Nido app" -> hallucinated academic app; Deep Research "Nido app" ->
    // Fate/Zero anime + "OFFLINE VERIFIED SOURCES"): the app can never
    // improvise about itself. Placed before the agent path AND both chat
    // branches, so it covers normal chat and Deep Research alike.
    const kbLocale = toIdentityLocale(i18n.resolvedLanguage ?? i18n.language);
    const kbQueryMeta = answerKnowledgeQueryWithCategory(query, kbLocale);
    // SMALLTALK 2026-10-11: charla básica ("bien y tú?", "gracias", "ok")
    // con respuesta determinista: sin RAG, sin letrero de "no sources", sin
    // generar. Antes cannedResponses solo corría dentro del agente y el chat
    // normal nunca lo consultaba. Anclado al mensaje completo: "hola,
    // recuérdame comprar pan" sigue su camino normal.
    const uiLang = toFallbackLang(i18n.resolvedLanguage ?? i18n.language);
    if (lastTurnLangRef.current !== null && lastTurnLangRef.current !== uiLang) {
      choiceStoreRef.current.current = null;
      resetConversationState();
    }
    lastTurnLangRef.current = uiLang;
    // 0.1.55: preguntas de seguridad con respuesta FIJA, sin modelo. Orden:
    // 1) monóxido de carbono (siempre primero: un error puede costar una vida);
    // 2) números de emergencia desde los datos verificados de los packs
    //    (23 países, con fuente y fecha); 3) la tabla fija de safetyAnswers
    //    (8 países, o «¿en qué país estás?») solo si ningún pack respondió.
    // Lo pegado o compartido (inertRouting) no cuenta como pregunta.
    const safetyHit = inertRouting ? null : matchSafetyAnswer(query, uiLang, priorUserText);
    let coHit = safetyHit !== null && safetyHit.kind !== "emergency-number" ? safetyHit : null;
    const smallTalkHit = safetyHit === null && kbQueryMeta === null ? matchSmallTalk(query, uiLang) : null;
    const packFactsHit =
      coHit === null && kbQueryMeta === null && smallTalkHit === null && !inertRouting
        ? await answerFromPackFacts(query, uiLang)
        : null;
    // X-02 (2026-12-21): alguien está en crisis y no hay línea comprobada
    // que dar (sin país nombrado ni elegido, o sin pack que lo cubra).
    // Se sirve el texto fijo con las líneas de apoyo; antes el turno
    // seguía a las guías o al modelo.
    // Auditoría 2026-12-23 (RN-3): también cuando la puerta declara una
    // emergencia viva. «Mi amiga se cortó las venas y está sangrando
    // mucho» perdía las líneas por ser urgencia; ahora recibe el texto de
    // crisis y, debajo, la guía de lo que hay que hacer.
    const crisisLineText =
      coHit === null && kbQueryMeta === null && packFactsHit === null && !inertRouting
        ? crisisWithoutLine(query, uiLang)
        : null;
    // RN-2, RN-3, RN-8: si alguien está en peligro físico ahora (la
    // sobredosis tomada, el ahorcado, los cortes, el veneno, la sangre),
    // el texto fijo de crisis lleva debajo la guía de primeros auxilios que
    // toca, tal cual, por su clave. El anuncio sin herida no la lleva.
    const packCrisisHit = packFactsHit !== null && packFactsHit.facts.some((f) => f.key.startsWith("crisis."));
    const firstAid =
      coHit?.kind === "self-harm" || crisisLineText !== null || packCrisisHit ? await crisisFirstAid(query, uiLang) : null;
    // Enmienda del dueño (2026-12-23): «una sobredosis es urgencia médica».
    // Si la puerta declara una emergencia viva (la toma masiva ya tomada,
    // el ahorcado, los cortes que sangran) y el turno recibe un texto fijo
    // de crisis, ese texto abre con la ayuda de urgencia: llamar ya y el
    // número del país nombrado o del elegido en Emergencia
    // (withEmergencyCall). El texto de crisis y la guía van debajo.
    const urgentCrisis = (turnIsEmergency || (!inertRouting && crisisNeedsHelpNow(query))) && (coHit?.kind === "self-harm" || packCrisisHit || crisisLineText !== null);
    const urgencyRegion = urgentCrisis ? await getChosenEmergencyRegion().catch(() => null) : null; // silencio-justificado: sin región legible la urgencia va con la frase de llamar sola
    const urgent = (text: string): string => (urgentCrisis ? withEmergencyCall(text, uiLang, query, urgencyRegion) : text);
    if (coHit?.kind === "self-harm") coHit = { ...coHit, text: urgent(firstAid ? withFirstAid(coHit.text, firstAid) : coHit.text) };
    const factsHit = packFactsHit && packCrisisHit ? { ...packFactsHit, text: urgent(withFirstAid(packFactsHit.text, firstAid)) } : packFactsHit;
    const crisisText = crisisLineText === null ? null : urgent(withFirstAid(crisisLineText, firstAid));
    // La guía que contesta (2026-12-21): «¿cómo hago un respaldo?» se
    // responde con la lección de la guía integrada, sin modelo. Va detrás
    // de todo lo que puede salvar una vida y nunca en una emergencia.
    const guideTopic =
      safetyHit === null && kbQueryMeta === null && smallTalkHit === null && factsHit === null && crisisText === null &&
      !inertRouting && !turnIsEmergency && !photoTurn
        ? guideTopicFor(query)
        : null;
    const guideHit = guideTopic
      ? composeGuideAnswer(guideTopic, { t: t as never, exists: (k) => i18n.exists(k) }, getDisabledTools())
      : null;
    // Al momento (2026-12-22): fechas, horas de otras ciudades, cuentas
    // dichas con palabras, el teléfono, el mapa y las listas se contestan
    // aquí, sin modelo ni espera. Va detrás de todo lo que puede salvar una
    // vida y de la guía, y cede si el mensaje contesta una pregunta abierta.
    const directHit =
      safetyHit === null && kbQueryMeta === null && smallTalkHit === null && factsHit === null && crisisText === null && guideHit === null &&
      !inertRouting && !turnIsEmergency && !photoTurn && !answersOpenQuestion(query, choiceStoreRef.current.current)
        ? await directTurn(query, uiLang).catch((e: unknown) => {
            console.warn(`[chat] respuesta al momento: ${e instanceof Error ? e.message : String(e)}`);
            return null;
          })
        : null;
    let numberHit = safetyHit !== null && safetyHit.kind === "emergency-number" && factsHit === null ? safetyHit : null;
    if (numberHit?.countryUnknown) {
      // Lote de la casa, L-4 (el fork §2.4 de PREP-AJ1): si la pregunta
      // no nombró país y la persona ya eligió el suyo en la pestaña de
      // Emergencia, y la tabla fija lo tiene, se sirve su entrada en
      // vez de preguntar el país que la app ya sabe. Los packs ya
      // tuvieron su turno arriba (factsHit): esto es solo la casa sin
      // pack que cubra el país elegido.
      // 0.1.130 (H-4): la elección es la GUARDADA
      // (getChosenEmergencyRegion). Hasta la 0.1.129 este bloque
      // leía getEmergencyRegion, que cae a la región del locale
      // del teléfono cuando nadie eligió: el número se servía
      // sin preguntar el país, con el comentario diciendo que
      // la persona ya lo había elegido.
      const chosen = numberHit.countryUnknown.asked ? null : await getChosenEmergencyRegion().catch(() => null);
      const tableHit = chosen ? emergencyTableTextForRegion(uiLang, chosen) : null;
      if (tableHit) {
        numberHit = tableHit;
      } else {
        // 0.1.57: list every country with checked numbers (all the packs' countries,
        // not only the built-in table's 8). Still a fixed text: no number guessed.
        const names = await packCountryNames(uiLang).catch(() => [] as string[]);
        if (names.length > 0) numberHit = { ...numberHit, text: unknownCountryText(uiLang, numberHit.countryUnknown.asked, names) };
      }
    }
    // Auditoría 2026-12-15 (paridad con PC, Ronda 11 H-2): la cara de
    // pánico sin país nombrado se compone con el número de la región
    // elegida en Emergencia, si la tabla fija lo tiene. Sin región
    // servible se sirve el texto solo: a un pánico no se le responde
    // «¿en qué país estás?». Igual con la fuga de gas y la descarga
    // eléctrica, que también mandan llamar.
    if (coHit?.countryUnknown) {
      const chosen = await getChosenEmergencyRegion().catch(() => null); // silencio-justificado: sin región legible se sirve el texto solo, que ya manda llamar
      coHit = withCountryNumber(coHit, uiLang, chosen);
    }
    // Lote de la casa, L-9 (#115): la precedencia del turno vive en la
    // función pura decidePhotoRoute (vision/photoQuestion), cobrada
    // con su batería; esta expresión es su transcripción exacta.
    // Con foto solo mandan las respuestas fijas de seguridad (0.1.126).
    const { decidePhotoRoute } = await import("../../vision/photoQuestion");
    const photoRoute = decidePhotoRoute({
      hasPhoto: photoTurn,
      isResend: override != null,
      inert: inertRouting,
      coText: coHit?.text ?? null,
      numberText: numberHit?.text ?? null,
      guideAnswer: kbQueryMeta?.answer ?? null,
      smallTalkText: smallTalkHit?.text ?? null,
      factsText: factsHit?.text ?? crisisText ?? guideHit?.text ?? directHit?.text ?? null,
      // RN-11: el texto de crisis también manda con una foto adjunta.
      crisisText: (packCrisisHit ? factsHit?.text : null) ?? crisisText,
    });
    const kbAnswer = photoRoute.route === "vision" ? null : photoRoute.text;
    if (kbAnswer !== null) {
      // 0.1.130 (H-5 de la auditoría sobre la 0.1.129): esta rama
      // cierra el turno con su retorno, antes del descarte de la
      // foto del camino del modelo: la foto pendiente se descarta
      // aquí (dropPhoto borra también su copia del disco). Hasta
      // la 0.1.129 la copia sobrevivía al turno y el siguiente
      // mensaje salía con esa foto adjunta.
      dropPhoto();
      assistantText = kbAnswer;
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? { ...m, text: kbAnswer, calls: kbQueryMeta === null && !smallTalkHit ? (factsHit?.calls ?? coHit?.calls) : undefined, map: directHit?.openMap ? undefined : directHit?.map, ...(firstAid?.chunks[0] ? { guideChunkId: firstAid.chunks[0].chunkId } : {}) }
            : m
        )
      );
      notification(NotificationFeedbackType.Success);

      const kbDurationMs = performance.now() - startTime;
      recordQueryStats({
        tokensGenerated,
        durationMs: kbDurationMs,
        ttftMs,
        tokPerSec: 0,
        peakRssBytes: peakRss.stop(),
        timestamp: Date.now(),
        totalLatencyMs: kbDurationMs,
        modelId: baseModelId,
        taskType: "chat",
        adaptiveRoutingUsed: false,
        retrievalUsed: false,
        outcome: "success",
      });
      recordExecution({
        modelId: baseModelId,
        taskType: "chat",
        adaptiveRoutingUsed: false,
        retrievalUsed: false,
        totalLatencyMs: kbDurationMs,
        tokensGenerated,
        outcome: "success",
      }).catch(() => {});

      if (kbAnswer.trim().length > 0) {
        await finishAssistantMessage(sessionId, assistantId, kbAnswer, null, firstAid?.chunks[0]?.chunkId ?? null);
      } else {
        await deleteMessage(assistantId);
      }

      const kbSettings = memorySettingsRef.current;
      // D/F3 (2026-09-28): the answer above is deterministic and model-free,
      // so its session title must be too. generateSessionTitle would invoke
      // llamaEngine.generate purely for bookkeeping — instead use the
      // deterministic title derived from the already-trusted category.
      // Synchronous and model-free: no background task, no retry path.
      if (isNewSession && kbSettings.autoGenerateTitles) {
        const sid = sessionId;
        const kbTitle = smallTalkHit
          ? smallTalkSessionTitle(smallTalkHit.lang)
          : factsHit
            ? factsHit.title
            : guideHit
              ? guideHit.title
              : directHit
                ? directHit.title
                : knowledgeSessionTitle(query, kbLocale);
        await setSessionTitle(sid, kbTitle);
        await refreshSessions();
      }
      await pruneSessions(kbSettings.maxSavedSessions);
      setGeneratingNow(false);
      setStopping(false);
      setProcessing(null);
      if (directHit?.openMap) openMap(directHit.map?.at ?? null);
      // Lectura en voz alta (Fase C): solo si el usuario la activó.
      if (kbAnswer.trim().length > 0) {
        getReadAloudEnabled()
          .then((enabled) => {
            // Modo conversación: la respuesta la lee el propio modo, en su turno.
            if (enabled && !isHandsFreeActive()) speakAloud(kbAnswer);
          })
          .catch(() => {});
      }
      return;
    }

    // --- NIDO agent path: recordar / actuar ---
    // (0.1.126: antes, la pregunta sobre una foto, que tiene su propio
    // modelo y no pasa ni por el agente ni por la recuperación.)
    // 0.1.126 (etapa 3): pregunta sobre una foto.
    // 0.1.130 (H-7): la foto se consume solo si decidePhotoRoute
    // dijo visión. Hasta la 0.1.129 la rama miraba photoTurn a
    // secas, y con el contenido pegado (ruta «normal») la visión
    // contestaba igual contra el veredicto de la función.
    // 0.1.131 (H-7 resto, re-auditoría sobre la 0.1.130): la ruta
    // que no es visión también DESCARTA la foto. La de la 0.1.130
    // la dejaba pendiente cuando la ruta «normal» no traía texto
    // fijo (el contenido pegado con foto: la función decide
    // { route: "normal", text: null } y contesta el modelo): la
    // copia no se borraba y el mensaje siguiente salía con esa
    // foto adjunta. Todo turno de foto cuya ruta no es visión la
    // consume descartándola, aquí, antes de cualquier camino que
    // siga (agente o chat); la rama de respuesta fija ya la
    // descartó a su entrada y dropPhoto es idempotente.
    if (photoRoute.route !== "vision" && photoTurn) dropPhoto();
    const photo = photoRoute.route === "vision" ? pendingPhotoRef.current : null;
    if (photo) {
      setPhoto(null);
      let photoText = "";
      let photoFailed = false;
      // F-2 (auditoría de la casa): la respuesta se atribuye al modelo que
      // contestó de verdad (LFM2-VL por la ruta de cambio), no al de chat.
      let photoModelId: string | undefined = baseModelId;
      try {
        const { askAboutPhoto } = await import("../../vision/photoQuestion");
        await freeEngine();
        const active = await resolveActiveModel("llm").catch(() => undefined);
        const answer = await askAboutPhoto({
          imageUri: photo.uri,
          question: query,
          lang: uiLang,
          activeLlm: active,
          engine: llamaEngine,
          // H-2 (auditoría profunda): parar durante la carga o el adjunto
          // corta antes de generar, como la ruta del agente.
          shouldStop: () => stopRequestedRef.current,
          onToken: (tok) => {
            if (ttftMs === null) ttftMs = performance.now() - startTime;
            tokensGenerated++;
            photoText += tok;
            const live = photoText;
            setMessages((prev) => prev.map((m) => (m.id === assistantId ? { ...m, text: live } : m)));
          },
        });
        photoText = answer.text;
        photoModelId = answer.model.id;
      } catch (e: any) {
        if (e?.code === "photo_stopped") {
          // Parado antes de escribir: lo asienta settlePhotoTurn como «cancelado».
          photoText = "";
        } else {
          photoFailed = true;
          photoText =
            e?.code === "no_photo_model"
              ? t("chatScreen.photo.noModel")
              : e?.code === "photo_engine_busy"
                ? t("chatScreen.photo.busy")
                : t("chatScreen.photo.failed", { reason: errorReason(t, e, i18n.language) });
        }
      }
      // F-1 (auditoría de la casa): la parada se honra como en las demás
      // rutas: el turno es «cancelado», el texto se cierra en su última
      // frase completa, la burbuja lleva la marca de parada y no hay título.
      const { settlePhotoTurn } = await import("../../vision/photoQuestion");
      const settled = settlePhotoTurn({
        text: photoText,
        stopped: stopRequestedRef.current,
        failed: photoFailed,
        emptyText: agentFallbackText("emptyAnswer", uiLang),
      });
      photoText = settled.text;
      const photoOutcome = settled.outcome;
      const photoStopped = settled.stopped;
      assistantText = photoText;
      setMessages((prev) =>
        prev.map((m) => (m.id === assistantId ? { ...m, text: photoText, stopped: photoStopped } : m)),
      );
      notification(
        photoOutcome === "success" ? NotificationFeedbackType.Success : NotificationFeedbackType.Warning,
      );
      const photoDurationMs = performance.now() - startTime;
      recordQueryStats({
        tokensGenerated,
        durationMs: photoDurationMs,
        ttftMs,
        // H-4 (auditoría profunda): sin tokens escritos en ESTE turno no hay
        // velocidad que contar, aunque el motor guarde la de otro.
        tokPerSec: tokensGenerated > 0 ? (llamaEngine.lastVisibleGeneration?.tokensPerSec ?? 0) : 0,
        peakRssBytes: peakRss.stop(),
        timestamp: Date.now(),
        totalLatencyMs: photoDurationMs,
        modelId: photoModelId,
        taskType: "photo",
        adaptiveRoutingUsed: false,
        retrievalUsed: false,
        outcome: photoOutcome,
      });
      recordExecution({
        modelId: photoModelId,
        taskType: "photo",
        adaptiveRoutingUsed: false,
        retrievalUsed: false,
        totalLatencyMs: photoDurationMs,
        tokensGenerated,
        outcome: photoOutcome,
      }).catch(() => {});
      if (photoText.trim().length > 0) await finishAssistantMessage(sessionId, assistantId, photoText);
      else await deleteMessage(assistantId);
      // Como las demás rutas: título sin modelo, y ninguno si se paró.
      if (isNewSession && memorySettingsRef.current.autoGenerateTitles && !photoStopped) {
        const title = titleFromQuestion(query);
        if (title) {
          await setSessionTitle(sessionId, title).catch(() => {});
          await refreshSessions();
        }
      }
      await pruneSessions(memorySettingsRef.current.maxSavedSessions);
      setGeneratingNow(false);
      setStopping(false);
      setProcessing(null);
      return;
    }

    // Ruta del agente (recordar / actuar):
    // Intenciones que implican herramientas locales (notas, recordatorios,
    // memoria, hora del dispositivo) se resuelven con el loop agéntico en
    // vez del pipeline RAG/adaptativo: 100% local, con memoria inyectada.
    // Si el modelo no usa herramientas, responde directo igual que el chat.
    // 0.1.33: coste real del pre-router en el dispositivo (Diagnóstico).
    const classifyT0 = performance.now();
    // 0.1.38: texto citado (pegado/compartido) sin orden propia: el router
    // no lo mira; es conversación.
    let agentIntent: ReturnType<typeof classifyIntent> = inertRouting ? "conversar" : classifyIntent(query);
    const classifyMs = performance.now() - classifyT0;
    // 0.1.23: sonda con hit de memoria para las preguntas genéricas en
    // primera persona («¿cuál es mi color favorito?», «¿dónde vivo?»,
    // «what car do I have?»). classifyIntent las deja en conversar a
    // propósito — la forma es ambigua con las preguntas sobre
    // documentos de la guía y con la charla — y quien decide es el
    // dato: si lo guardado tiene un hit fuerte (memoryGateHit), el
    // turno entra al loop y la rama genérica de answerMemoryQuery
    // cita el hecho. Sin hit, o si la snapshot falla, el turno sigue
    // exactamente el camino de hoy (fail-open). En Deep Research la
    // sonda se salta: una pregunta en modo investigación es para
    // investigar, no para atajarla con un hecho guardado.
    let probedMemory: Awaited<ReturnType<typeof loadMemorySnapshot>> | null = null;
    // ADV2-09: el testigo de la sonda (ver memoryProbeWitness). Vive
    // con la snapshot que lo probó y vale true por defecto: solo lo
    // estrecha una promoción de ESTA sonda cuyo hecho no contenga el
    // dato pedido. Los turnos que el clasificador ruta «recordar»
    // conservan el testigo de H-06 sin tocar.
    let probeWitness = true;
    // IN-12 (auditoría 2026-12-23): una pregunta de cuidado (gravedad,
    // dosis, cuándo ir, «¿puedo tomar…?») o una urgencia NO se contesta
    // con lo guardado («¿es grave la fiebre de mi hija?» → «Tu hija tiene
    // fiebre desde ayer.»): sigue el flujo normal, con sus guías y su
    // puerta de salud, y lo guardado entra como contexto del prompt. Si
    // hay una alergia guardada que la enciclopedia relaciona con lo que
    // se pregunta, la respuesta lo advierte (careMemory.ts).
    let careContext = "";
    let careWarning: Promise<string | null> = Promise.resolve(null);
    const careTurn = agentIntent === "conversar" && !inertRouting && asksSomething(query) && (turnIsEmergency || isCareQuestion(query));
    if (careTurn) {
      const snap = await loadMemorySnapshot().catch(() => null); // silencio-justificado: sin la memoria el turno de cuidado sigue sin contexto guardado ni advertencia
      careContext = careContextBlock(careContextFacts(query, snap), uiLang);
      careWarning = snap
        ? import("../../rag/essentialsLookup")
            .then(({ essentialByName }) => allergyWarning(query, snap, uiLang, essentialByName))
            .catch(() => null) // silencio-justificado: sin la guía de NIDO Esencial la respuesta sale sin advertencia
        : careWarning;
    } else if (
      agentIntent === "conversar" &&
      !inertRouting &&
      !deepResearchModeRef.current &&
      asksSomething(query)
    ) {
      const snap = await loadMemorySnapshot().catch(() => null);
      // 0.1.42: también una pregunta sin primera persona cuyos términos
      // están TODOS en un hecho guardado («¿dónde está la clave del wifi?»).
      if (snap && ((isGenericMemoryQuestionShape(query) && memoryGateHit(query, snap)) || memoryFullCoverageHit(query, snap))) {
        agentIntent = "recordar";
        // La snapshot de la sonda se reutiliza como loadMemory del
        // loop: no se paga dos veces en los turnos que entran.
        probedMemory = snap;
        probeWitness = memoryProbeWitness(query, snap);
      } else if (snap && onlyYouKnow(query) && !(await hasOwnDocuments())) {
        // «¿Cuál es mi color favorito?» sin habérselo contado: ni la
        // enciclopedia ni las guías lo saben, y el modelo recitaba el
        // artículo «Color». Con documentos propios puede estar en ellos y
        // el turno sigue su camino; sin ellos, el loop dice que no lo
        // encuentra en lo contado.
        agentIntent = "recordar";
        probedMemory = snap;
      }
    }
    // 0.1.25: si hay una elección pendiente («¿cuál nota?»), la
    // respuesta del usuario clasifica como conversar y nunca entraría
    // al loop: si la resuelve o es corta, el turno entra para
    // consumirla o repetir la pregunta; si es un mensaje nuevo y
    // largo, la elección caduca en silencio y el turno sigue normal.
    const pendingChoice = choiceStoreRef.current.current;
    if (pendingChoice && agentIntent === "conversar" && !inertRouting) {
      if (choiceTurnKind(query, pendingChoice) !== "none") {
        agentIntent = "actuar";
      } else {
        choiceStoreRef.current.current = null;
      }
    }
    if (agentIntent !== "recordar" && agentIntent !== "actuar") {
      recordRouterSample(classifyMs, "chat");
      // 0.1.41: una orden que NIDO tomó por conversación también es un
      // fallo del router (opcional, con el registro de frases encendido).
      if (!inertRouting && looksLikeMissedCommand(query)) {
        void recordMissedPhrase(query, { route: "chat", modelTools: [], retry: null, fallback: null }).catch(() => {});
      }
    }
    // R-06 P2: si la red a la salida del agente desvía el turno, la rama
    // no retorna: el turno cae al pipeline de chat de abajo, que es
    // quien lo persiste, lo mide y lo cierra (sin duplicar efectos).
    let divertedToChatNet = false;
    // T-17 (0.1.99, m-94): la parada del turno de agente, capturada
    // al salir del loop (como el wasStopped de la rama directa). Vive
    // en el ámbito de la rama porque la lectura en voz alta se decide
    // tras el finally del try, fuera de su alcance.
    let agentWasStopped = false;
    if (agentIntent === "recordar" || agentIntent === "actuar") {
      setProcessing({ messageId: assistantId, status: "thinking" });
      // 0.1.33: ¿respondió el modelo o el código? Solo se cuenta, el
      // motor es el mismo.
      let modelUsed = false;
      try {
        const agentMaxTokens = await getMaxTokens();
        // NIDO: las acciones sensibles (calendario, mensajes NIDO) piden
        // confirmación explícita con un diálogo nativo antes de ejecutarse.
        // R3: diálogo con FLAG_SECURE en la propia ventana del Dialog
        // (el flag de MainActivity no cubre Dialog windows).
        const requestConfirm = (req: { tool?: string; title: string; message: string }) => {
          const verb = confirmVerb(req.tool, uiLang);
          return showSecureAlert({
            title: req.title,
            message: req.message,
            cancelLabel: t("common.cancel"),
            confirmLabel: verb.label,
            danger: verb.danger,
          });
        };
        // FASE D7: Wire Policy Engine ASK → UI. Si el Policy Engine decide
        // que una acción requiere confirmación humana, mostrar diálogo real.
        // Sin esto, las acciones ASK se bloqueaban silenciosamente (fail-closed
        // correcto, pero sin surface para el usuario).
        // TOOLS-AUDIT 2026-10-11: el diálogo dice QUÉ se va a hacer (número,
        // texto exacto del SMS, lo que se va a guardar) en el idioma del
        // usuario, no "Tool 'place_call' is irreversible…".
        const onConfirmTool = async (
          decision: { reason: string; risk: string },
          action?: { tool: string; args: Record<string, unknown> }
        ): Promise<boolean> => {
          const dialog = describePolicyConfirmation(
            decision as { reason: string; risk: "low" | "medium" | "high" | "critical" },
            action,
            uiLang
          );
          const verb = confirmVerb(action?.tool, uiLang);
          return showSecureAlert({
            title: dialog.title,
            message: dialog.message,
            cancelLabel: t("common.cancel"),
            confirmLabel: verb.label,
            danger: verb.danger,
          });
        };
        // T-10 (0.1.99, M-20): un AbortController por turno del
        // agente; el gesto de parada lo aborta (stopGeneration y
        // stopAndAwaitGeneration) y el bucle cierra con lo último
        // limpio en vez de seguir generando.
        const agentAbort = new AbortController();
        agentAbortRef.current = agentAbort;
        const agentResult = await runAgentLoop(query, {
          engine: {
            generate: (args) => {
              modelUsed = true;
              return llamaEngine.generate(args);
            },
          },
          handlers: buildToolHandlers({ requestConfirm }),
          onConfirmTool,
          loadMemory: () =>
            probedMemory !== null
              ? Promise.resolve(probedMemory)
              : loadMemorySnapshot().catch(() => null),
          maxSteps: 3,
          nPredict: agentMaxTokens,
          // FIX 2026-10-09: idioma vigente para el system prompt.
          // TOOLS-AUDIT 2026-10-11: también pt (respuestas deterministas).
          lang: uiLang,
          // TOOLS-AUDIT 2026-10-11: contactos/llamadas/SMS por la vía
          // determinista (no depende de que el 0.5B escriba el JSON).
          contactSearch: searchPhoneContacts,
          // 0.1.25: elección pendiente («¿cuál nota?») compartida entre turnos.
          choiceStore: choiceStoreRef.current,
          // 0.1.8: "lee la nota X" se resuelve por título, no por id.
          listNoteTitles: async () => {
            const { listNotes } = await import("../../agent/memory/memoryStore");
            return (await listNotes(50)).map((n) => ({ id: n.id, title: n.title }));
          },
          // 0.1.20 (P3-10): buscar dentro de las notas necesita el cuerpo.
          listNotesFull: async () => {
            const { listNotes } = await import("../../agent/memory/memoryStore");
            return (await listNotes(50)).map((n) => ({ id: n.id, title: n.title, body: n.body }));
          },
          // «olvida …»: hechos y personas con su id (el borrado se confirma).
          // T-11 (0.1.99, m-14): SOLO hechos del dueño. getFacts incluía
          // los hechos escritos por pares (source 'peer', aislados de la
          // memoria del dueño por R1) y esta lista alimenta la selección
          // de borrado del flujo de olvido: un hecho de un par podía ser
          // elegido y borrado desde una frase del dueño. getOwnerFacts
          // es la misma lectura que usa el snapshot del sistema.
          listMemories: async () => {
            const { getOwnerFacts, getPeople } = await import("../../agent/memory/memoryStore");
            const [facts, people] = await Promise.all([getOwnerFacts(500), getPeople()]);
            return [
              ...facts.map((f) => ({ id: f.id, kind: "fact" as const, label: f.content })),
              ...people.map((p) => ({ id: p.id, kind: "person" as const, label: p.relationship ? `${p.name} (${p.relationship})` : p.name })),
            ];
          },
          // 0.1.14: "qué recordatorios tengo".
          listReminders: async () => {
            const { listReminders } = await import("../../agent/memory/memoryStore");
            return (await listReminders(50)).map((r) => ({ id: r.id, text: r.text, dueAt: r.due_at, repeat: r.repeat ?? null }));
          },
          // Presupuesto de prompt contra el n_ctx real del modelo cargado
          // (T-contexto-2026-10-06).
          nCtx: llamaEngine.getModelInfo()?.nCtx,
          // 2026-11-11 (carga cuando se necesita): las vías deterministas del bucle (hora, notas,
          // recordatorios, memoria) responden sin cargar el modelo; si
          // el turno llega a generar, el bucle lo pide aquí y presupuesta
          // contra el n_ctx de lo que de verdad quedó cargado.
          prepareEngine: async () => {
            await requireChatModel();
            return llamaEngine.getModelInfo()?.nCtx;
          },
          // T-10 (0.1.99, M-20): la señal del turno (ver agentAbortRef);
          // el adaptador de arriba la reenvía al motor tal cual.
          signal: agentAbort.signal,
        });
        assistantText = agentResult.response;
        // T-17 (m-94): si la persona detuvo el turno, el cierre lo
        // dice — aviso de parada, telemetría «cancelled», sin título
        // automático y sin lectura en voz alta — como en la directa.
        agentWasStopped = stopRequestedRef.current;
        // 0.1.39: el loop dice por dónde salió el turno (routing). Antes
        // se adivinaba comparando el texto con dos respaldos y se escapaba
        // el tercero («memoryFailed»), que contaba como respuesta del modelo.
        const routing = agentResult.routing;
        const routedOutcome =
          routing?.fallback ||
          (["notUnderstood", "actionFailed", "memoryFailed"] as const).some(
            (k) => agentResult.response.trim() === agentFallbackText(k, uiLang),
          )
            ? "notUnderstood"
            : modelUsed || routing?.route === "model"
              ? "model"
              : "router";
        recordRouterSample(classifyMs, routedOutcome, routing);
        if (routing && routedOutcome !== "router") {
          // Opcional y apagado por defecto: guardar la frase que el router
          // no reconoció, para revisarla uno mismo (Diagnóstico).
          void recordMissedPhrase(query, routing).catch(() => {});
        }
        // R-06 P2 (ronda física 0.1.68): la red a la salida del agente.
        // Si el loop salió por el modelo sin ejecutar ninguna
        // herramienta ante una pregunta (agentExitNeedsGroundingNet),
        // su texto NO se persiste: dentro del loop el documento del
        // usuario es invisible y ninguna puerta de fundado juzga la
        // salida — así nació la cita inventada de la ronda. El turno
        // cae al pipeline de chat de abajo, que recupera con la
        // conversación a la vista (R-03), responde por la vía fundada
        // con fuentes o sirve el «no lo sé» determinista si la pregunta
        // es de hechos y no hay fuentes, y cierra el turno con su
        // propia persistencia, telemetría y lectura en voz alta: aquí
        // no se duplica ningún efecto. Lo que el router dejó registrado
        // arriba (la muestra y la frase perdida) queda: el desvío del
        // clasificador ocurrió y la telemetría lo sigue contando.
        // Si el usuario detuvo esta generación, la red no se aplica:
        // no nace una generación nueva a su espalda.
        // Adversaria H-06 (2026-11-01): el testigo de turno de memoria
        // es ESTA decisión de ruta (agentIntent === "recordar": el
        // clasificador lo dijo, o la sonda de arriba lo subió con hit
        // y probedMemory guarda la snapshot que lo probó). Con él, la
        // prosa que el modelo sirvió desde la memoria inyectada en su
        // prompt no se descarta: el pipeline de chat no ve la memoria
        // y la re-respondería a ciegas. La elección pendiente sube a
        // «actuar», nunca a «recordar»: su red queda como estaba.
        // Adversaria-2 ADV2-09 (2026-11-01): cuando la promoción vino
        // de la sonda, el testigo se estrecha — el hecho que promovió
        // debe contener el dato pedido (probeWitness, calculado con
        // la snapshot en la sonda); sin ese dato, la prosa vuelve a
        // pasar por la red como cualquier turno sin suelo.
        if (!stopRequestedRef.current && agentExitNeedsGroundingNet(agentResult, query, agentIntent === "recordar" && probeWitness)) {
          divertedToChatNet = true;
          assistantText = "";
        }
        if (!divertedToChatNet) {
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, text: assistantText } : m))
          );
          notification(agentWasStopped ? NotificationFeedbackType.Warning : NotificationFeedbackType.Success);

          const agentDurationMs = performance.now() - startTime;
          recordQueryStats({
            tokensGenerated,
            durationMs: agentDurationMs,
            ttftMs,
            tokPerSec: 0,
            peakRssBytes: peakRss.stop(),
            timestamp: Date.now(),
            totalLatencyMs: agentDurationMs,
            modelId: baseModelId,
            taskType: "chat",
            adaptiveRoutingUsed: false,
            retrievalUsed: false,
            ...(turnModelLoadMs > 0 ? { modelLoadMs: Math.round(turnModelLoadMs) } : {}),
            outcome: agentWasStopped ? "cancelled" : "success",
          });
          recordExecution({
            modelId: baseModelId,
            taskType: "chat",
            adaptiveRoutingUsed: false,
            retrievalUsed: false,
            totalLatencyMs: agentDurationMs,
            ...(turnModelLoadMs > 0 ? { modelLoadMs: Math.round(turnModelLoadMs) } : {}),
            tokensGenerated,
            outcome: agentWasStopped ? "cancelled" : "success",
          }).catch(() => {});

          if (assistantText.trim().length > 0) {
            await finishAssistantMessage(sessionId, assistantId, assistantText);
          } else {
            await deleteMessage(assistantId);
          }

          const agentSettings = memorySettingsRef.current;
          if (isNewSession && agentSettings.autoGenerateTitles && !agentWasStopped) {
            // 0.1.61: título sin modelo (sessionTitle.ts): no gasta batería ni
            // borra de la caché el prefijo que reutiliza la siguiente pregunta.
            const title = titleFromQuestion(query);
            if (title) {
              await setSessionTitle(sessionId, title).catch(() => {});
              await refreshSessions();
            }
          }
          await pruneSessions(agentSettings.maxSavedSessions);
        }
      } catch (e: any) {
        peakRss.stop();
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId ? { ...m, text: userFacingError(t, e, i18n.language), failed: true } : m
          )
        );
        // El error se enseña en pantalla pero no se persiste (como hasta
        // ahora): la fila borrador de esta respuesta desaparece.
        void deleteMessage(assistantId).catch(() => {});
        recordExecution({
          adaptiveRoutingUsed: false,
          modelId: baseModelId,
          taskType: "chat",
          totalLatencyMs: performance.now() - startTime,
          tokensGenerated,
          outcome: "failure",
          errorMessage: e?.message ?? String(e),
        }).catch(() => {});
      } finally {
        // La rama agéntica retorna antes del finally general: limpia su
        // propio estado para no dejar el botón de enviar bloqueado.
        // R-06 P2: si la red desvió el turno, el estado NO se limpia
        // aquí: el pipeline de chat sigue con el turno vivo y su propio
        // finally es quien lo cierra.
        if (!divertedToChatNet) {
          setGeneratingNow(false);
          setStopping(false);
          setProcessing(null);
        }
      }
      // Lectura en voz alta (Fase C): solo si el usuario la activó.
      // (Con la red, assistantText va vacío y esto no se dispara: la
      // lectura del pipeline de chat lee la respuesta final.)
      // T-17 (m-94): y nunca sobre un turno que la persona detuvo —
      // leer en voz alta el texto parcial de un turno parado es
      // exactamente lo que la parada existe para evitar.
      if (assistantText.trim().length > 0 && !agentWasStopped) {
        getReadAloudEnabled()
          .then((enabled) => {
            if (enabled && !isHandsFreeActive()) speakAloud(assistantText);
          })
          .catch(() => {});
      }
      if (!divertedToChatNet) return;
    }

    try {
      const [maxTokens, activePersonalityId, customPrompt] = await Promise.all([
        getMaxTokens(),
        getPersonalityId(),
        getCustomSystemPrompt(),
      ]);
      const personality = getPersonality(activePersonalityId);
      const baseSystemPrompt = activePersonalityId === "custom" ? customPrompt : personality.systemPrompt;
      // IN-12: lo guardado que importa a una pregunta de cuidado, como datos.
      const systemPrompt = careContext ? `${baseSystemPrompt}\n\n${careContext}` : baseSystemPrompt;
      const styleReminder = activePersonalityId === "custom" ? undefined : personality.styleReminder;
      // El estilo de fábrica es texto de la app; el escrito por la persona no se guarda en disco.
      const publicPrefix = activePersonalityId === "custom" ? undefined : chatPublicPrefix(baseSystemPrompt);

      const priorMessages = historyForModel(messagesRef.current, [userMsg.id, assistantId]);
      const history = { summary: sessionSummaryRef.current, turns: verbatimTurns(priorMessages) };
      // R-03 (ronda física 0.1.68): la consulta de recuperación se
      // construye UNA vez con la conversación a la vista — un
      // seguimiento fino («¿En qué sala?») hereda los términos de la
      // pregunta anterior. La pregunta original sigue siendo la que se
      // enseña y la que responde el modelo; solo cambia la búsqueda.
      // Sin el «en dos frases»: buscarlo traía la guía del asma («hablar
      // frases enteras») a quien preguntaba por el cielo.
      const topic = withoutSentenceCount(query);
      const retrievalQuery = contextualizeQuery(topic, history);

      let firstToken = true;
      let firstTokenTime = 0;
      const onToken = (piece: string) => {
        tokensGenerated += 1;
        assistantText += piece;
        // FIX 2026-10-09 (5.1): buffer tokens, flush a React cada ~100ms.
        // Antes cada token hacía setMessages → re-render de toda la lista.
        // 2026-12-21: y aquí no se toca ningún otro estado. Se actualizaba
        // una velocidad en vivo que ya no enseñaba nadie, y con eso cada
        // token volvía a pintar el chat entero.
        tokenBuffer += piece;
        const now = performance.now();
        if (firstToken) {
          firstToken = false;
          firstTokenTime = now;
          // 2026-11-11 (carga cuando se necesita): la carga del modelo ahora ocurre dentro del turno;
          // se resta para que el primer token siga midiendo lo mismo
          // que hasta la 0.1.93 (la carga va en modelLoadMs).
          ttftMs = Math.max(0, firstTokenTime - startTime - turnModelLoadMs);
          setProcessing({ messageId: assistantId, status: "generating" });
          // Primer token sí va inmediato (TTFT).
          flushTokenBuffer();
        } else {
          if (now - lastFlushTime >= 100) {
            flushTokenBuffer();
          }
        }
      };
      // Buffer de tokens para 5.1.
      let tokenBuffer = "";
      let lastFlushTime = 0;
      const flushTokenBuffer = () => {
        if (!tokenBuffer) return;
        const chunk = tokenBuffer;
        tokenBuffer = "";
        lastFlushTime = performance.now();
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantId ? { ...m, text: m.text + chunk } : m))
        );
      };

      let chunks: RetrievedChunk[] = [];
      // Adversaria H-12: la ruta fija generó con el suelo degradado por
      // falta de espacio (la respuesta salió acortada y lleva su nota).
      let fixedGenSpaceCut = false;
      let fixedGenWasCut = false;
      // 0.1.59: answered word for word from a NIDO Essentials guide (no model).
      let guideAnswered = false;
      // La guía de la que sale la respuesta, para guardarla con ella (el botón «Abrir la guía completa» al reabrir).
      let answeredGuideChunkId: string | null = null;
      // Tanda de precedencia (pieza 2): la puerta sirvió el turno
      // con el texto seguro tras el intento de guía, sin modelo.
      let gateSafeServed = false;
      // Honest no-result flag for THIS reply (2026-09-28): true only when
      // retrieval was actually attempted and returned zero chunks — never
      // for greetings/other retrieval-irrelevant tasks where no retrieval
      // was tried. Rendered deterministically under the bubble.
      let noSourcesFound = false;
      // 0.1.102 (turno desfondado): las fuentes que la recuperación SÍ
      // trajo, antes del ajuste de presupuesto. Si el ajuste las
      // desaloja todas, el juez mira esta lista (judgeChunkList), no la
      // vacía: sin esto el turno se servía sin que nadie lo juzgara.
      let retrievedChunks: RetrievedChunk[] = [];
      // Adaptive-routing-specific telemetry, merged into the regular
      // recordQueryStats() call below — stays null (contributing nothing)
      // for Deep Research and for the plain fixed-active-model path, so
      // existing QueryStats consumers see no shape change for those.
      let adaptiveTelemetry: Partial<QueryStats> | null = null;
      // 2026-12-24 (pasada en la tablet): cuando la ruta adaptativa no dio respuesta y contestó el
      // modelo fijo de respaldo, Mediciones marcaba el turno «Falló» aunque la persona tuviera su
      // respuesta. El resultado es el del turno; el tropiezo queda en los códigos (fallback:…).
      let adaptiveFellBack = false;

      // R-07 (ronda física de la 0.1.68): la puerta de emergencia/salud
      // manda también sobre Investigar. Hasta aquí, un turno con el modo
      // profundo activo entraba en runDeepResearch ANTES de que ninguna
      // puerta mirara el texto, y una emergencia dictada que el detector
      // sí reconocía salía como tema de investigación. Si la puerta
      // dispara, el turno sigue la ruta protegida normal (guía literal →
      // ruta fija/adaptativa con sus puertas y post-chequeos) y el modo
      // queda activo para el siguiente turno no emergente: la decisión
      // es por turno (deepTurn), sin tocar el conmutador del usuario.
      // La vía de «emergencia primero» (handleEmergencySend) desemboca
      // en este mismo send(), así que aterriza protegida por la misma
      // decisión.
      // IN-15: la puerta solo decide si Investigar está puesto; sin él no
      // cambia nada y era una pasada más de todas las tablas sobre el texto.
      const gateHit = deepResearchModeRef.current && gatePreemptsDeepResearch(query, uiLang);
      let deepTurn = deepResearchModeRef.current && !gateHit;
      let deepServed = false;
      if (deepTurn) {
        // Deep Research Mode is completely separate from adaptive routing
        // and untouched by it — orchestrator.ts's own sequential pipeline,
        // same as before this integration.
        setDeepResearchActive(true);
        await requireChatModel();
        const result = await runDeepResearch(
          query,
          systemPrompt,
          history,
          maxTokens,
          (p: ResearchProgress) => {
            setProcessing({ messageId: assistantId, status: "thinking", label: researchStageLabel(p, t), icon: "deep-research" });
          },
          onToken,
          () => stopRequestedRef.current,
          uiLang
        );
        if (result.emergencyIntercepted) {
          // Segunda red (orchestrator.ts): la descomposición destapó la
          // emergencia que la puerta no vio en la pregunta tal cual. La
          // investigación se abandona y el turno cae a la ruta protegida
          // de abajo, con deepTurn ya en false para que los post-chequeos
          // de la puerta juzguen también este turno.
          deepTurn = false;
        } else {
          chunks = result.citations;
          retrievedChunks = result.citations;
          // Deep Research always runs a retrieval pass per sub-question, so
          // "all passes returned nothing" is the honest signal here.
          noSourcesFound = result.noSourcesFound ?? result.citations.length === 0;
          // FIX 2026-10-09 (H-1): flush del buffer de tokens en Deep Research.
          flushTokenBuffer();
          if (result.timedOut) {
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, timedOut: true } : m))
            );
          }
          deepServed = true;
        }
      }
      if (!deepServed) {
        // classifyTask/isRetrievalIrrelevant are the same deterministic,
        // tested rule router.ts uses (src/routing/classify.ts) — reused
        // directly by the fixed-model path below regardless of whether
        // adaptive routing is enabled, so a pure greeting like "wake up!"
        // never retrieves unrelated knowledge-base chunks either way.
        // 0.1.59: first aid in the guide's own words. When a NIDO Essentials
        // guide is the clear best match, its text is shown verbatim and no
        // model runs (a small model dropped a «no» in the aspirin rule and
        // mangled the choking steps on a real tablet). Retrieval runs once;
        // the fixed path below reuses it when no guide answers.
        let preRetrieved: RetrievedChunk[] | null = null;
        // La guía que puede no ser la buena: la que salió por parecido, o la general.
        let likeGuide: string | null = null;
        if (!isRetrievalIrrelevant(classifyTask(query))) {
          setProcessing({ messageId: assistantId, status: "retrieving" });
          // Espejo §1, pieza A (H-LOOP-1/3): si el turno trae la
          // clave del botón de Emergencia, su guía se sirve por su
          // clave, sin pasar por la elección — la guía de la
          // pregunta es la servida por construcción, también
          // cuando la elección no puede elegir. Si la clave no
          // resuelve, la elección de siempre corre igual que hoy.
          const forcedGuide = turnGuideKey ? await answerFromGuideKey(turnGuideKey, uiLang) : null;
          // Servida por su clave no usa ni el buscador ni el modelo. De aquí en adelante, sí.
          if (!forcedGuide) await freeEngine();
          const g = forcedGuide
            ? { answer: forcedGuide, retrieved: null }
            : await answerFromGuide(topic, uiLang, retrievalQuery);
          preRetrieved = g.retrieved;
          if (g.answer) {
            guideAnswered = true;
            assistantText = g.answer.text;
            const guideText = g.answer.text;
            const guideChunkId = g.answer.chunks[0]?.chunkId;
            answeredGuideChunkId = guideChunkId ?? null;
            likeGuide = guideToDoubt(g.answer.chunks[0]?.guideKey, forcedGuide ? "button" : g.retrieved ? "likeness" : "rule");
            setMessages((prev) => prev.map((m) => (m.id === assistantId ? { ...m, text: guideText, guideChunkId } : m)));
            chunks = g.answer.chunks;
          }
        }
        // Ninguna guía contestó, o salió una por parecido, y las listas no dicen de
        // qué se habla: se mira el significado (routing/guideByMeaning.ts). Suma:
        // ofrece hasta tres guías debajo de lo que el turno diga, y no le quita nada.
        const meaning =
          (!guideAnswered || likeGuide !== null) && !inertRouting && !turnIsPet && !photoTurn && !isCreativeRequest(query) && !isRetrievalIrrelevant(classifyTask(query)) ? await semanticMeaning(query) : null;
        let crisisByMeaning: string | null = null;
        if (meaning?.danger) {
          if (meaning.guides[0] === CRISIS && !guideAnswered) {
            // Lo que más se parece es alguien que no quiere seguir: el texto fijo de crisis, con las líneas de su país.
            const facts = await answerFromPackFacts(PLAIN_CRISIS[uiLang], uiLang);
            crisisByMeaning = facts?.text ?? crisisWithoutLine(PLAIN_CRISIS[uiLang], uiLang);
            const calls = facts?.calls;
            if (calls) setMessages((prev) => prev.map((m) => (m.id === assistantId ? { ...m, calls } : m)));
          } else {
            const near = guideAnswered ? guidesBeside(likeGuide, meaning.guides) : meaning.guides;
            const offeredGuides = await guidesToOffer(near.filter((k) => k !== CRISIS), uiLang);
            const offerCrisisHelp = near.includes(CRISIS);
            if (offeredGuides.length > 0) setMessages((prev) => prev.map((m) => (m.id === assistantId ? { ...m, offeredGuides, offerCrisisHelp } : m)));
          }
        }
        retrievedChunks = preRetrieved ?? [];
        // Tanda de precedencia de la guía (pieza 2, 2026-11-25): la
        // guía literal ya tuvo su intento (con la pieza 1, eligiendo
        // por identidad bajo una emergencia declarada). Si la puerta
        // declara la situación y ninguna guía la sirve, manda la
        // puerta ANTES de despachar a la ruta fija o a la adaptativa:
        // se sirve el texto seguro, como la capa fija sirve el suyo
        // al frente de send(). La foto que la ordena: «Se acaba de
        // caer mi abuela y no se puede levantar» cayó al modelo en la
        // 0.1.114 y la 0.1.115 con la recuperación llena. La decisión
        // pura vive en emergencyTurnOutcome (emergencyGate.ts).
        gateSafeServed =
          emergencyTurnOutcome({
            isEmergency: turnIsEmergency,
            guideAnswered,
          }) === "safe-text" || crisisByMeaning !== null;
        if (gateSafeServed) {
          const safe = crisisByMeaning ?? healthSafeText(uiLang);
          assistantText = safe;
          setMessages((prev) => prev.map((m) => (m.id === assistantId ? { ...m, text: safe } : m)));
          chunks = retrievedChunks;
        }
        const runFixedModelChat = async (): Promise<{ chunks: RetrievedChunk[]; retrieved: RetrievedChunk[]; noSourcesFound: boolean; genSpaceCut: boolean; genWasCut: boolean }> => {
          let c: RetrievedChunk[];
          fixedTaskType = classifyTask(query);
          // Honest no-result (2026-09-28): retrievalAttempted is true only
          // when retrieve() actually ran — never for retrieval-irrelevant
          // task types (greetings, calculations, ...), where no retrieval
          // was tried at all.
          let retrievalAttempted = false;
          if (isRetrievalIrrelevant(fixedTaskType)) {
            c = [];
          } else {
            retrievalAttempted = true;
            if (preRetrieved) {
              c = preRetrieved;
            } else {
              setProcessing({ messageId: assistantId, status: "retrieving" });
              c = await retrieve(retrievalQuery, ANSWER_CONTEXT_CHUNKS);
            }
          }
          const noSources = retrievalAttempted && c.length === 0;
          // Programa bounty, tanda 2 (puerta léxica de salud, patrón de
          // LabRat): pregunta de salud + ninguna fuente → el texto
          // seguro fijo, sin generar. Para salud el texto seguro es el
          // específico (llama si es urgencia; la guía está en el pack
          // Esencial), no el genérico.
          // Cierre de evaluaciones 2026-10-31 (F-B1): la emergencia
          // viva contada (isEmergencySituation) entra por la misma
          // puerta — sin guía que la cubra, tampoco cae al modelo.
          // 0.1.90 (familia 4): la decisión vive en noSourcesOutcome
          // (emergencyGate.ts). Sin fuentes y SIN peligro ya no hay
          // puerta: el turno sigue a generar con el modelo activo (la
          // ley del dueño, 2026-11-09). La rama «pregunta de hechos →
          // no lo sé determinista, sin generar» de RAG-GROUNDING
          // 2026-10-11 (Fase 3) murió en esta tanda: dejaba sin generar
          // preguntas generales inofensivas (la llanta de la foto del
          // dueño, 15:43 MST) habiendo modelo cargado.
          // 0.1.93: la lista de palabras solo reconoce lo que ya tiene
          // escrito; la capa por significado (semanticDanger) suma lo
          // que se dice de otra forma. Solo se consulta aquí, sin
          // fuentes, y si la lista no cerró ya.
          const lexicalDanger = turnIsHealth || turnIsEmergency;
          const semanticHit = noSources && !lexicalDanger && !turnIsPet ? await semanticDanger(query) : false;
          if (
            noSources &&
            noSourcesOutcome({
              isHealth: turnIsHealth || semanticHit,
              isEmergency: turnIsEmergency,
            }) === "safe-text"
          ) {
            const safe = healthSafeText(uiLang);
            assistantText = safe;
            setMessages((prev) => prev.map((m) => (m.id === assistantId ? { ...m, text: safe } : m)));
            return { chunks: c, retrieved: c, noSourcesFound: noSources, genSpaceCut: false, genWasCut: false };
          }
          setProcessing({ messageId: assistantId, status: "thinking" });
          // 2026-11-11 (carga cuando se necesita): aquí, y no antes, el turno necesita el modelo: ya
          // pasó la guía literal, la recuperación y la puerta de salud.
          await requireChatModel();
          // Detener durante «Cargando modelo…» cierra el turno sin
          // generar (mismo estado que detener antes del primer token).
          if (stopRequestedRef.current) {
            return { chunks: c, retrieved: c, noSourcesFound: noSources, genSpaceCut: false, genWasCut: false };
          }
          // Use the model's own chat template when its file ships one; the
          // plain prompt is only a fallback. Off-template, models ramble,
          // echo instructions, and reasoning models never open <think>.
          // C2-2026-10-06: verificar el presupuesto de contexto ANTES de
          // generar (la ruta del agent loop ya lo hace; esta ruta directa no).
          const useChatTemplate = llamaEngine.hasEmbeddedChatTemplate();
          // RAG-GROUNDING 2026-10-11: con fuentes, muestreo factual (0.3)
          // en vez del 0.7 de charla.
          // 0.1.34: sin fuentes, el preset de charla (con penalización de
          // repetición). Antes no se pasaba ninguno y el 0.5B corría sin
          // penalización: bucle «las aluminosas, las aluminosas…».
          // El nombre que la biblioteca no trae pide lo mismo que una fuente: no inventar.
          const absent = noSources && (await (await import("../../rag/essentialsLookup")).noSourcesNote(query, uiLang));
          // BOAR #169: la creatividad de Ajustes solo entra en la charla sin fuentes.
          let creativity = DEFAULT_CREATIVITY;
          try {
            creativity = await getChatCreativity();
          } catch {
            // silencio-justificado: sin ajustes legibles, la creatividad de fábrica
          }
          const sampling = answerSampling(c.length > 0 || typeof absent === "string" ? "factual" : "chat", creativity);
          // R-01 (ronda física 0.1.68): el presupuesto se calcula ANTES de
          // ensamblar y llega a las dos vías. Antes esta ruta llamaba sin
          // `budget` y el único control era la aserción final: con una
          // guía larga en el historial + un documento importado, el
          // prompt desbordaba la ventana (3565 estimados + 512 > 3072) y
          // el usuario veía el error crudo «prompt excede el contexto».
          // Ahora los ensambladores recortan historial y, si ni así
          // cabe, las fuentes (fitChunksToBudget en src/rag/pure.ts).
          const nCtx = llamaEngine.getModelInfo()?.nCtx ?? 4096;
          // Estudio de modelos (2026-10-12): piso de generación del
          // modelo cargado — un modelo que razona (LFM2.5) con el
          // presupuesto normal puede gastar todos los tokens pensando
          // y no responder nunca.
          const loadedEntry = MODEL_CATALOG.find((m) => m.filename === llamaEngine.getModelInfo()?.filename);
          const genFloor = loadedEntry?.capabilities?.minGenerationTokens ?? 0;
          const desiredGen = Math.max(maxTokens, genFloor);
          const budget = { nCtx, reserveGeneration: desiredGen };
          // Adversaria H-07: si el presupuesto ajusta las fuentes, la
          // lista que vuelve de esta ruta es LA QUE ENTRÓ en el prompt
          // (con sus marcas de truncado) — el verificador, la tarjeta de
          // evidencia y las citas juzgan y enseñan esa, no la original
          // de la recuperación, que el modelo quizá nunca vio entera.
          let fittedChunks: RetrievedChunk[] | undefined;
          const onFitted = (fitted: RetrievedChunk[]): void => {
            fittedChunks = fitted;
          };
          // Los modelos pequeños confunden a «mi casero» con «tu casero»: dos
          // ejemplos delante, solo si la frase los pide (personExamples.ts).
          // Van como los turnos más viejos, que son los primeros que se
          // recortan si no caben.
          const examples = c.length === 0 && useChatTemplate ? personExamples(query, loadedEntry?.id) : [];
          const withExamples = examples.length > 0 ? { ...history, turns: [...examples, ...(history.turns ?? [])] } : history;
          // Lo que la persona cuenta de sí misma va ya dicho a ella: es lo que
          // más confundían (src/agent/told). Con fuentes, la frase no se toca.
          const asked = c.length === 0 ? forModel(query) : query;
          // Si la respuesta ya está en su mensaje, sobra «no encontré fuentes, di
          // que no lo sabes»: hacía contestar «no tengo acceso a tus datos»
          // (ownWords.ts). El estilo que la persona eligió se respeta.
          const own = takesOwnWordsNote(loadedEntry?.id) && c.length === 0 && absent === true && !turnIsHealth && !careContext && inOwnWords(query, uiLang) !== null;
          const style = own && activePersonalityId === DEFAULT_PERSONALITY_ID ? OWN_WORDS_NOTE : styleReminder;
          const directMessages = useChatTemplate
            ? assembleChatMessages(asked, c, systemPrompt, withExamples, style, own ? false : absent, budget, onFitted)
            : undefined;
          const directPrompt = useChatTemplate
            ? undefined
            : assemblePrompt(asked, c, systemPrompt, history, styleReminder, absent, budget, onFitted);
          if (directMessages) noteTurnShape(c.length > 0 ? "sources" : absent && !own ? "none" : "plain", directMessages);
          const promptText = useChatTemplate ? directMessages!.map((m) => m.content).join("\n") : directPrompt!;
          // R-01: suelo de generación degradable — si tras el recorte el
          // prompt no deja 512 tokens, el suelo baja por peldaños
          // (512 → 256 → 128 → 64) y se genera con lo que cabe, en vez de
          // forzar 512 y morir en la aserción de abajo (que se queda como
          // guarda final para el caso irreducible). La cuenta vive en
          // degradableGenTokens (pura, fixturada); H-12: si el espacio
          // obligó al recorte, la respuesta servida lleva su nota.
          const availableGen = nCtx - estimatePromptTokens(promptText) - 64;
          const { genTokens, spaceCut } = degradableGenTokens(desiredGen, availableGen);
          // 0.1.92 (familia 7): el turno de cuentas razona, en el modelo
          // donde se midió que compensa (calculationQuestion.ts). El
          // resto de turnos y de modelos, byte a byte como antes.
          const reasonThisTurn = shouldReasonThisTurn({
            modelId: loadedEntry?.id,
            usesChatTemplate: useChatTemplate,
            sourceCount: c.length,
            genTokens,
            query,
          });
          const genInput = useChatTemplate
            ? { messages: directMessages!, ...(publicPrefix ? { publicPrefix } : {}), nPredict: genTokens, onToken, ...sampling, ...(reasonThisTurn ? { enableThinking: true } : {}) }
            : { prompt: directPrompt!, nPredict: genTokens, onToken, ...sampling };
          assertPromptBudget([{ role: "user", content: promptText }], nCtx, genTokens, "chat-directo");
          await llamaEngine.generate(genInput);
          // 0.1.92: si el turno razonó y se quedó sin respuesta (el
          // razonamiento se comió el presupuesto: medido, 3-4 de cada
          // 60), se responde directo como hasta la 0.1.91 en vez de
          // dejar «No pude generar una respuesta». Solo una vez.
          if (reasonThisTurn && !stopRequestedRef.current && stripThinking(assistantText).trim().length === 0) {
            flushTokenBuffer();
            assistantText = "";
            tokenBuffer = "";
            setMessages((prev) => prev.map((m) => (m.id === assistantId ? { ...m, text: "" } : m)));
            await llamaEngine.generate({ messages: directMessages!, nPredict: genTokens, onToken, ...sampling });
          }
          // 0.1.90 (familia 5): si la generación consumió todo su
          // presupuesto, el motor lo deja registrado (lastCut); se lee
          // ahora, con las generaciones en serie, y es de ESTE turno.
          const genWasCut = llamaEngine.lastGenerationWasCut;
          // 5.1: flush final del buffer de tokens.
          flushTokenBuffer();
          return { chunks: fittedChunks ?? c, retrieved: c, noSourcesFound: noSources, genSpaceCut: spaceCut, genWasCut };
        };

        const adaptiveRoutingEnabled = await getAdaptiveRoutingEnabled();

        if (guideAnswered) {
          noSourcesFound = false;
        } else if (gateSafeServed) {
          // Tanda de precedencia (pieza 2): la puerta ya sirvió el
          // turno con el texto seguro; no se despacha a ninguna ruta
          // de modelo.
          noSourcesFound = false;
        } else if (adaptiveRoutingEnabled) {
          try {
            await requireChatModel(await plannedChatModel(query));
            const result = await runAdaptiveChat(
              { query, systemPrompt, publicPrefix, styleReminder, history, uiLang, retrieved: preRetrieved },
              maxTokens,
              {
                onToken,
                shouldStop: () => stopRequestedRef.current,
                onStepStart: (step) => {
                  setProcessing({
                    messageId: assistantId,
                    status: step.type === "retrieve" ? "retrieving" : "thinking",
                  });
                },
              }
            );

            // executeRoutingPlan doesn't throw when a required step's model
            // can't be resolved — it resolves normally with an empty answer
            // and a warning instead. And when NOTHING is available at all
            // (no model resolves to any role), planRoute never even builds
            // a generate step, so executor-level `warnings` stays empty too
            // — checking for that would miss this case entirely. The
            // simple, comprehensive signal is just "no answer text and the
            // user didn't stop it themselves" — a try/catch alone wouldn't
            // see either of these as a failure, but the user would still be
            // left with a blank response, so it's checked explicitly and
            // falls back the same way a thrown error does.
            if (result.answer.trim().length === 0 && !stopRequestedRef.current) {
              console.warn("[ChatScreen] adaptive routing produced no answer, falling back:", result.warnings, result.plan.reasonCodes);
              adaptiveTelemetry = { adaptiveRoutingUsed: true, outcome: "failure", reasonCodes: [...result.plan.reasonCodes, "fallback:adaptive-empty"] };
              adaptiveFellBack = true;
              const fixed = await runFixedModelChat();
              chunks = fixed.chunks;
              retrievedChunks = fixed.retrieved;
              noSourcesFound = fixed.noSourcesFound;
              fixedGenSpaceCut = fixed.genSpaceCut;
              fixedGenWasCut = fixed.genWasCut;
            } else {
              chunks = result.citations;
              retrievedChunks = result.citations;
              // Executor reports retrievalAttempted; paired with zero
              // citations that's the honest no-result signal.
              noSourcesFound = result.retrievalAttempted && result.citations.length === 0;
              if (result.timedOut) {
                setMessages((prev) =>
                  prev.map((m) => (m.id === assistantId ? { ...m, timedOut: true } : m))
                );
              }
              if (result.modelUsed) setActiveModel(result.modelUsed);
              adaptiveTelemetry = {
                adaptiveRoutingUsed: true,
                modelId: result.plan.steps.find((s) => s.type === "generate")?.modelId,
                taskType: result.taskType,
                reasonCodes: result.plan.reasonCodes,
                modelSwitches: result.modelSwitches,
                crossMessageModelSwitch: result.crossMessageModelSwitch,
                modelResidency: result.modelResidency,
                modelLoadMs: result.modelLoadMs,
                retrievalUsed: chunks.length > 0,
                generationLatencyMs: result.generationLatencyMs,
                outcome: stopRequestedRef.current ? "cancelled" : "success",
              };
              // Override the generic ttftMs/tokPerSec the base
              // recordQueryStats() call below already computes (measured
              // from message-send start, which for this path includes
              // model load time) with executor.ts's precisely-scoped
              // value — model load time is measured separately
              // (modelLoadMs) and deliberately excluded from ttftMs here,
              // the whole point of this fix. Only assigned when actually
              // available (no generate step ran at all, e.g. no model
              // resolvable, leaves it unset) — QueryStats.ttftMs is a
              // required field, so setting it to undefined here would
              // overwrite the base object's generic fallback instead of
              // preserving it.
              if (result.ttftMs !== undefined) {
                adaptiveTelemetry.ttftMs = result.ttftMs;
                if (result.generationLatencyMs && result.generationLatencyMs > 0) {
                  adaptiveTelemetry.tokPerSec = tokensPerSecond(tokensGenerated, result.generationLatencyMs) ?? 0;
                }
              }
            }
          } catch (e: any) {
            // A routing failure must never leave the user without a
            // response — same fixed-active-model path as adaptive routing
            // being off, just reached via a caught exception instead.
            console.warn("[ChatScreen] adaptive routing threw, falling back to active model:", e?.message ?? String(e));
            adaptiveTelemetry = { adaptiveRoutingUsed: true, outcome: "failure", reasonCodes: ["fallback:adaptive-threw"] };
            adaptiveFellBack = true;
            const fixedFallback = await runFixedModelChat();
            chunks = fixedFallback.chunks;
            retrievedChunks = fixedFallback.retrieved;
            noSourcesFound = fixedFallback.noSourcesFound;
            fixedGenSpaceCut = fixedFallback.genSpaceCut;
            fixedGenWasCut = fixedFallback.genWasCut;
          }
        } else {
          const fixedPlain = await runFixedModelChat();
          chunks = fixedPlain.chunks;
          retrievedChunks = fixedPlain.retrieved;
          noSourcesFound = fixedPlain.noSourcesFound;
          fixedGenSpaceCut = fixedPlain.genSpaceCut;
          fixedGenWasCut = fixedPlain.genWasCut;
        }
      }
      // FIX 2026-10-09 (C2): flush del buffer de tokens en el path adaptivo.
      // runFixedModelChat ya lo hace, pero runAdaptiveChat no.
      flushTokenBuffer();

      const wasStopped = stopRequestedRef.current;

      // RAG-GROUNDING 2026-10-11: punto ÚNICO de decisión tras generar
      // (fijo y adaptativo; un turno servido por Deep Research — deepTurn —
      // tiene su propia síntesis y solo recibe la red de "nunca vacío").
      // R-07: las cercas miran deepTurn, no el conmutador: un turno que la
      // puerta desvió a la ruta protegida SÍ pasa por estos post-chequeos
      // aunque el modo Investigar siga activo para el siguiente turno.
      // Aquí se sabe a la vez qué dijo el
      // modelo y qué dicen las fuentes:
      //  - con fuentes → se quitan frases sin respaldo; si no queda nada,
      //    "no lo sé" + extracto literal de la fuente (grounding.ts);
      //  - sin fuentes + pregunta de hechos → "no lo sé" honesto;
      //  - NEVER-SILENT: respuesta vacía → texto honesto, nunca burbuja vacía.
      let grounding: GroundingStatus | undefined;
      let provenance: SentenceProvenance[] | undefined;
      // 0.1.87 (giro del gas): los packs que la puerta firmada
      // verificó, leídos frescos para la red de evidencia de salud
      // de abajo — un fragmento suyo cuenta como evidencia, no solo
      // los integrados de la lista cerrada. Un registro ilegible
      // degrada a la lista de siempre, nunca a abrir la red.
      const verifiedImported = !wasStopped
        ? await verifiedImportedPacks().catch(() => null)
        : null;
      const verifiedImportedIds = verifiedImported ? new Set(verifiedImported.keys()) : undefined;
      // 0.1.102 (turno desfondado): la lista que el juez, la puerta de
      // salud y la tarjeta de evidencia miran. H-07 manda la ajustada;
      // si el ajuste la vació habiendo fuentes recuperadas, manda la
      // recuperada (pure.ts, judgeChunkList) — sin esto, el turno de la
      // foto del dueño se sirvió sin que el juez viera la guía.
      const judgeChunks = judgeChunkList(chunks, retrievedChunks);
      // Espejo §1, pieza B: las fuentes que la tarjeta y las citas
      // enseñan. Son las del juez, salvo que la puerta de
      // coherencia sustituya la respuesta por la guía ganadora:
      // entonces son los fragmentos de esa guía, como en la ruta
      // literal.
      let cardChunks = judgeChunks;
      if (!wasStopped) {
        // 0.1.34: si el modelo entró en bucle, queda solo la primera vez.
        // Bounty tanda 8: una generación cortada (el usuario detuvo o
        // se agotó el presupuesto) no enseña una frase a medias.
        let finalText = guideAnswered || gateSafeServed
          ? assistantText
          : trimToCompleteSentences(
              // m-78 (F2-m7): el recorte de bucle sobre lo transmitido
              // solo si la guarda marcó bucle en ESTA generación (el
              // motor lo deja en lastGenerationLoopCut) — la misma
              // regla que el motor aplica a su texto asentado. Sin la
              // marca, lo transmitido es la respuesta íntegra aunque
              // su cola se repita.
              llamaEngine.lastGenerationLoopCut ? trimRepetitionLoop(assistantText) : assistantText,
              wasStopped || llamaEngine.lastGenerationWasCut,
            );
        if (guideAnswered) {
          // Verbatim guide text: nothing to verify or trim. Every sentence is the guide's (R1).
          provenance = guideAnswerProvenance(finalText);
        } else if (gateSafeServed) {
          // Tanda de precedencia (pieza 2): el texto servido es el
          // texto seguro fijo de la casa, servido por la puerta
          // antes de generar: no hay nada que recortar ni que
          // juzgar, y su procedencia es la del texto seguro, la
          // misma que la puerta de sin-fuentes asienta.
          provenance = healthSafeProvenance(finalText);
        } else if (!deepTurn && judgeChunks.length > 0 && isCreativeRequest(query)) {
          // 2026-10-30 (prueba física del dueño): petición creativa
          // («Cuéntame un cuento largo sobre un zorro que vive en un
          // faro») con documentos que casan solo por palabras sueltas —
          // el acta importada por el propio usuario traía zorro y faro y
          // salía al 85 %. El verificador juzgaba el cuento como una
          // respuesta de hechos sin apoyo y lo sustituía entero por el
          // «no lo sé» con extracto literal: la foto del dueño enseñó el
          // extracto del acta en lugar del cuento. Una creación no se
          // ancla a fuentes: el texto queda tal cual. Las preguntas de
          // hechos con fuentes se verifican igual que antes —
          // isCreativeRequest exige el objeto creado, así que «cuéntame
          // el número de emergencias de Chile» no entra por esta rama.
        } else if (!deepTurn && judgeChunks.length > 0) {
          // 0.1.41 (prueba física, «¿qué es la inflación?»): se verificaba
          // el texto SIN recortar y el bucle volvía a la pantalla.
          // C-07: la fecha del turno — la marca temporal que el mensaje
          // del usuario lleva en su propio id (Date.now() al crearse);
          // si no parsea, el instante de finalización. Las relativas
          // se juzgan contra el día del mensaje, que es lo que el
          // humano quiso decir (una conversación que cruza medianoche
          // no mueve el «ayer» del usuario).
          // T-20 (0.1.99, núcleo del juez): el contexto semántico del
          // turno se precomputa aquí, en el mismo bloque (ya
          // asíncrono), porque el juez es síncrono y puro. Si el
          // constructor devuelve null (sin motor residente, perfil no
          // multilingüe) o algo lanza, la llamada va sin contexto:
          // nunca un turno caído por el contexto. En T-20 el juez lo
          // valida y ninguna puerta lo lee todavía (eso es T-21).
          const semanticContext = await buildJudgeSemanticContext({
            answer: finalText,
            chunks: judgeChunks,
            query,
          }).catch(() => null);
          const verified = verifyGroundedAnswer(
            finalText,
            judgeChunks,
            uiLang,
            query,
            new Date(Number(userMsg.id.split("-")[0]) || Date.now()),
            semanticContext ?? undefined,
          );
          grounding = verified.status;
          if (verified.status !== "skipped") finalText = verified.text;
          provenance = verified.sentences;
        } else if (!deepTurn && noSourcesFound) {
          // Programa bounty, tanda 2: la puerta de salud manda — una
          // pregunta de salud sin fuentes (la ruta adaptativa no tiene
          // la puerta previa de la ruta fija) cae al texto seguro,
          // nunca a lo que el modelo haya escrito.
          // F-B1: la emergencia viva contada manda igual que la pregunta.
          // 0.1.90 (familia 4): la decisión vive en noSourcesOutcome
          // (emergencyGate.ts) y ya SOLO cubre salud/emergencia. La
          // rama gemela «pregunta de hechos → sustituir por el no lo
          // sé determinista» murió con la puerta previa de la ruta
          // fija: sin peligro, lo que el modelo generó queda en pie.
          // 0.1.93: la misma capa por significado que la puerta previa
          // (en la ruta fija ya está calculada para esta pregunta).
          const postSemanticHit =
            turnIsHealth || turnIsEmergency || turnIsPet ? false : await semanticDanger(query);
          if (
            noSourcesOutcome({
              isHealth: turnIsHealth || postSemanticHit,
              isEmergency: turnIsEmergency,
            }) === "safe-text" &&
            finalText !== healthSafeText(uiLang)
          ) {
            finalText = healthSafeText(uiLang);
            provenance = healthSafeProvenance(finalText);
          }
        }
        // Espejo §1, pieza B (H-LOOP-1/3): la puerta de coherencia
        // de guía, tras el juez y junto a la sustitución de texto
        // seguro de abajo (las dos nunca coinciden: esta solo
        // gobierna lo que el juez dejó «grounded» o «partial», y
        // aquella solo toca lo no verificado o abstenido). El juez
        // dejó pasar una composición hecha entera de OTRA guía
        // literal — cada frase con respaldo verdadero, pero en la
        // vecina (la aspirina del dolor de pecho para la pregunta
        // de RCP; la nariz para la del sangrado) — y la sustitución
        // de texto seguro no se arma porque el respaldo es
        // evidencia de salud de verdad. Si la pregunta tiene guía
        // ganadora por su identidad y ninguna frase citada
        // descansa en ella, se sirve la ganadora tal cual, con sus
        // fragmentos como fuentes y la tarjeta rehecha sobre ellos.
        if (!deepTurn && (grounding === "grounded" || grounding === "partial") && provenance) {
          const coherence = await coherenceSubstitute({
            query,
            lang: uiLang,
            sources: judgeChunks,
            sentences: provenance,
            status: grounding,
          }).catch(() => null);
          if (coherence) {
            finalText = coherence.text;
            provenance = guideAnswerProvenance(finalText);
            cardChunks = coherence.chunks;
          }
        }
        // Programa bounty, tanda 2 (puerta de salud, segunda salida):
        // con fuentes que NO son de salud, las salidas que dejan texto
        // del modelo en pie («unverified»: la lengua no dejó juzgarlo)
        // o que enseñan el extracto de esa fuente como respuesta
        // («abstained») caen también al texto seguro si la pregunta es
        // de salud y ningún chunk es de un pack de salud. Lo
        // «grounded»/«partial» no se toca: está verificado frase a
        // frase contra sus fuentes, no es memoria del modelo.
        // 0.1.88 (dirimen del gas): la decisión vive en
        // shouldSubstituteSafeText (emergencyGate.ts), probada con
        // los valores del campo. La vara ya no es que haya evidencia
        // entre las fuentes, sino que la respuesta se apoye en ella:
        // en el turno de la foto la guía verificada estaba entre las
        // fuentes y el texto sin verificar del modelo quedó en
        // pantalla igual, porque la condición vieja miraba la lista
        // de fuentes y no el apoyo de las frases. El !deepTurn queda
        // también escrito aquí, como en las demás salidas de la
        // puerta, y la función lo vuelve a exigir por su cuenta.
        if (
          !deepTurn &&
          shouldSubstituteSafeText({
            deepTurn,
            sources: judgeChunks,
            grounding,
            isHealth: turnIsHealth,
            isEmergency: turnIsEmergency,
            provenance,
            verifiedImportedPackIds: verifiedImportedIds,
          })
        ) {
          finalText = healthSafeText(uiLang);
          provenance = healthSafeProvenance(finalText);
          grounding = "abstained";
        }
        // X-05 (2026-12-21): si ninguna vía reconoció la orden y el modelo
        // contesta «Listo, ya lo guardé», aquí no se ejecutó nada: se dice
        // la verdad en vez de servir la promesa.
        if (!guideAnswered && !gateSafeServed && !deepTurn) {
          finalText = gateActionClaims(finalText, query, false, uiLang);
          // «Tu casero quiere que te pagues»: lo escribió el modelo, no una guía.
          finalText = fixPersons(fixPaySlip(finalText), query, turnLanguage(query) ?? uiLang);
        }
        if (stripThinking(finalText).trim().length === 0) {
          finalText = agentFallbackText("emptyAnswer", uiLang);
        }
        if (finalText !== assistantText) {
          assistantText = finalText;
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, text: finalText } : m))
          );
        }
      }

      // Adversaria H-12: si la ruta fija generó con el suelo degradado
      // por falta de espacio, la respuesta servida lo dice con la nota
      // de la casa. Va DESPUÉS de la verificación (la nota es texto de
      // la casa, no se juzga contra las fuentes) y solo si el texto
      // servido sigue siendo el del modelo: ni texto seguro, ni el «no
      // lo sé» determinista, ni la abstención con extracto (en esos
      // casos la respuesta del modelo no es la que se sirve y la nota
      // mentiría sobre ella), ni un turno detenido por el usuario.
      // 0.1.90 (familia 5): la misma honestidad cuando no faltó
      // espacio sino que la generación consumió todo su presupuesto
      // (fixedGenWasCut): la nota es la hermana «answerCut» — llegó el
      // límite de un turno, no faltó espacio — y ofrece continuar. Si
      // el espacio SÍ obligó a degradar, manda la de espacio.
      // 0.1.91 (familia 6): la nota se ata al HECHO, no a la
      // asignación. Con solo `fixedGenSpaceCut` la nota salía en
      // todos los turnos de la ventana estrecha (la asignación casi
      // siempre degrada contra el deseo de 1024), también bajo
      // respuestas cortas con fin natural: la decisión vive en
      // generationCutNote — sin consumo total no hay nota.
      const cutNote = generationCutNote(fixedGenSpaceCut, fixedGenWasCut);
      if (
        cutNote !== null &&
        !wasStopped &&
        grounding !== "abstained" &&
        assistantText.trim().length > 0 &&
        assistantText !== healthSafeText(uiLang) &&
        assistantText !== noSourcesAnswer(uiLang)
      ) {
        assistantText = `${assistantText}\n\n${agentFallbackText(cutNote, uiLang)}`;
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantId ? { ...m, text: assistantText } : m))
        );
      }

      // Programa bounty, tanda 1: la tarjeta de evidencia se calcula
      // aquí, al cerrar la respuesta, con la pregunta y las fuentes en
      // la mano — es el único punto donde las dos cosas conviven.
      // 0.1.104 (pasada del dueño en su Tab A9+): la tarjeta enseña la
      // fuente en la que la respuesta SERVIDA se basa (servedSourceIndex
      // sobre la procedencia del turno), no la de mayor rango de la
      // recuperación: la respuesta del atragantamiento salió citada a
      // la [2] y la tarjeta enseñaba la [1] (la crecida), y «Leer la
      // guía entera» abría la guía equivocada en plena emergencia.
      const evidenceFirst =
        cardChunks.length > 0
          ? buildEvidenceCard(cardChunks, query, servedSourceIndex(provenance, cardChunks), {
              // 0.1.106 (Defecto B): lo servido es el texto seguro de
              // salud, un texto fijo de la casa: no tiene fuente
              // principal, y la tarjeta no corona sobre él la guía de
              // mayor rango de la recuperación (en la foto, la crecida
              // sobre el texto seguro del atragantamiento).
              servedFixedText: assistantText === healthSafeText(uiLang),
              servedText: assistantText,
            })
          : null;

      // 0.1.106 (Defecto A): la respuesta de abstención con extracto
      // ofrece «Abrir la guía completa» de la guía del extracto, como
      // la fundamentada: el guideChunkId sale de la procedencia del
      // turno (la frase sustituida marca la fuente del extracto) y
      // persiste con el mensaje, también al reabrir la sesión.
      const abstentionGuideId = grounding === "abstained" ? abstentionGuideChunkId(provenance, judgeChunks) : null;

      // Programa bounty, tanda 8: la caja de comprobación de fuentes
      // (sourceCheck.ts) — solo en la ruta sin verificación, donde
      // ninguna otra puerta ha juzgado las cifras contra las fuentes.
      // C-07: la caja también avisa de fechas (findDateConflicts), en
      // la misma costura y con el tope total intacto (2 notas; las
      // cifras van primero y ganan el empate — decisión declarada).
      const numberConflicts =
        grounding === "unverified" && judgeChunks.length > 0
          ? [
              ...findNumberConflicts(assistantText, judgeChunks),
              ...findDateConflicts(
                assistantText,
                judgeChunks,
                new Date(Number(userMsg.id.split("-")[0]) || Date.now()),
              ),
            ].slice(0, 2)
          : [];

      // IN-12: la advertencia de alergia va al final, como texto de la
      // casa, tras el juez, la tarjeta y la caja de cifras (no se juzga
      // contra las fuentes ni cambia la procedencia de lo de arriba).
      const careNote = await careWarning;
      const careNoted = !!careNote && !wasStopped && assistantText.trim().length > 0;
      if (careNoted) assistantText = `${assistantText}\n\n${careNote}`;

      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? {
                ...m,
                ...(careNoted ? { text: assistantText } : {}),
                citations: cardChunks,
                stopped: wasStopped,
                noSourcesFound,
                grounding,
                provenance,
                ...(abstentionGuideId ? { guideChunkId: abstentionGuideId } : {}),
                evidenceFirst: evidenceFirst ?? undefined,
                numberConflicts: numberConflicts.length > 0 ? numberConflicts : undefined,
              }
            : m
        )
      );
      notification(wasStopped ? NotificationFeedbackType.Warning : NotificationFeedbackType.Success);

      const durationMs = performance.now() - startTime;
      const visibleGen = llamaEngine.lastVisibleGeneration;
      const finalStats: QueryStats = {
        tokensGenerated,
        durationMs,
        ttftMs,
        // 0.1.118: misma cuenta que la telemetría (tokensPerSecond):
        // tras el primer token salen tokensGenerated − 1.
        // 0.1.123 (auditoría E-2 y sospecha del hueco global): la tasa de
        // la ÚLTIMA generación que se vio escribirse en ESTE turno, en la
        // vara sellada (la misma que guarda la telemetría); la cuenta de
        // la pantalla queda de respaldo.
        tokPerSec:
          (tokensGenerated > 0 && visibleGen ? visibleGen.tokensPerSec : null) ??
          tokensPerSecond(tokensGenerated, durationMs - ttftMs - turnModelLoadMs) ??
          0,
        ...(tokensGenerated > 0 && visibleGen?.timings
          ? {
              promptPerSec: visibleGen.timings.promptPerSec,
              promptTokens: visibleGen.timings.promptN,
              cachedPromptTokens: visibleGen.timings.cacheN,
            }
          : {}),
        ...(tokensGenerated > 0 && visibleGen?.draft
          ? { draftProposed: visibleGen.draft.proposed, draftAccepted: visibleGen.draft.accepted }
          : {}),
        peakRssBytes: peakRss.stop(),
        timestamp: Date.now(),
        totalLatencyMs: durationMs,
        modelId: baseModelId,
        ...(turnModelLoadMs > 0 ? { modelLoadMs: Math.round(turnModelLoadMs) } : {}),
        ...(fixedTaskType ? { taskType: fixedTaskType, retrievalUsed: chunks.length > 0 } : {}),
        ...(adaptiveTelemetry ?? {}),
        ...(adaptiveFellBack ? { outcome: fallbackOutcome(wasStopped, assistantText) } : {}),
      };
      recordQueryStats(finalStats);
      // Persisted (SQLite), survives reload/restart — telemetry.ts's
      // recordQueryStats above stays the separate, unmodified in-memory
      // compatibility layer for the existing live Usage Stats display; this
      // is the new Phase 7 source of truth. Fire-and-forget: telemetry
      // must never block or fail the chat response the user already has.
      recordExecution({
        modelId: finalStats.modelId,
        taskType: finalStats.taskType,
        adaptiveRoutingUsed: finalStats.adaptiveRoutingUsed ?? false,
        reasonCodes: finalStats.reasonCodes,
        retrievalUsed: finalStats.retrievalUsed,
        modelSwitches: finalStats.modelSwitches,
        crossMessageModelSwitch: finalStats.crossMessageModelSwitch,
        modelResidency: finalStats.modelResidency,
        modelLoadMs: finalStats.modelLoadMs,
        ttftMs: finalStats.ttftMs,
        generationLatencyMs: finalStats.generationLatencyMs,
        totalLatencyMs: finalStats.totalLatencyMs,
        tokensGenerated: finalStats.tokensGenerated,
        tokPerSec: finalStats.tokPerSec,
        peakRssBytes: finalStats.peakRssBytes,
        outcome: finalStats.outcome ?? (wasStopped ? "cancelled" : "success"),
      }).catch(() => {});

      if (assistantText.trim().length > 0) {
        await finishAssistantMessage(sessionId, assistantId, assistantText, provenance, abstentionGuideId ?? answeredGuideChunkId);
      } else {
        await deleteMessage(assistantId);
      }

      const settings = memorySettingsRef.current;
      const allMessages = [...priorMessages, userMsg, { ...userMsg, id: assistantId, role: "assistant" as const, text: assistantText }];

      if (isNewSession && settings.autoGenerateTitles && !wasStopped) {
        // 0.1.61: título sin modelo (ver arriba).
        const title = titleFromQuestion(query);
        if (title) {
          await setSessionTitle(sessionId, title).catch(() => {});
          await refreshSessions();
        }
      } else if (settings.autoSummarize && !wasStopped && llamaEngine.isLoaded) {
        // 2026-11-11 (carga cuando se necesita): un turno servido sin modelo (guía, capa determinista)
        // no lo carga solo para resumir; el resumen se pone al día en
        // el siguiente turno que sí genere.
        const totalTurns = Math.floor(allMessages.length / 2);
        if (totalTurns > settings.historyTurnThreshold) {
          const sid = sessionId;
          const older = background.pending(sid, allMessages.slice(0, verbatimStart(allMessages.length)));
          if (older.length > 0) {
            const turnsToSummarize: ConversationTurn[] = older.map((m) => ({
              role: m.role,
              text: m.role === "assistant" ? stripThinking(m.text) : m.text,
            }));
            // Núcleo 3 · N-09: el resumen se calcula en segundo plano
            // tras la respuesta, así que el turno SIGUIENTE usa este
            // resumen y el de ESTE turno es el de la ronda anterior —
            // retraso de una ronda declarado en summarize.ts, diseño
            // y no defecto. El idioma de la instrucción es el de la
            // conversación (uiLang), no siempre inglés.
            // Lote de la casa, L-10 (#116): el resumen re-comprueba su
            // vida tras la espera — si la persona cambió de conversación
            // o preguntó otra cosa mientras se generaba, se descarta y no se
            // escribe (la escritura en memoria es la de la conversación viva).
            // Lo que ya terminó de resumir queda guardado (onStep).
            const isCurrent = (alive: () => boolean) => alive() && activeSessionIdRef.current === sid;
            background.start(async (alive) => {
              // El resumen usa el mismo modelo: lo que hubiera leído por adelantado se pierde.
              prewarm.forget();
              try {
                const summary = await summarizeConversation(turnsToSummarize, sessionSummaryRef.current, uiLang, {
                  isCurrent: () => isCurrent(alive),
                  onStep: async (soFar, turns) => {
                    sessionSummaryRef.current = soFar;
                    background.keep(sid, older[turns - 1].id);
                    await setSessionSummary(sid, soFar);
                  },
                });
                if (summary !== null) return;
                // Auditoría 0.1.146 (C-05): el descarte ya no pasa sin rastro:
                // queda una fila local en la telemetría de ejecución (sin texto
                // de la conversación). El resumen se pone al día en el
                // siguiente turno de esa conversación.
                void recordExecution({
                  taskType: "summary",
                  adaptiveRoutingUsed: false,
                  outcome: "cancelled",
                  reasonCodes: [alive() ? "session_switch" : "new_turn"],
                }).catch(() => {});
              } catch (e: unknown) {
                // C-05: un fallo del resumen tampoco se traga en silencio.
                console.warn("[chat] resumen en segundo plano:", e);
                void recordExecution({
                  taskType: "summary",
                  adaptiveRoutingUsed: false,
                  outcome: "failure",
                  errorMessage: e instanceof Error ? e.message.slice(0, 200) : String(e).slice(0, 200),
                }).catch(() => {});
              }
            });
          }
        }
      }

      await pruneSessions(settings.maxSavedSessions);

      // Lectura en voz alta (Fase C): solo si el usuario la activó.
      if (assistantText.trim().length > 0 && !wasStopped) {
        getReadAloudEnabled()
          .then((enabled) => {
            if (enabled && !isHandsFreeActive()) speakAloud(assistantText);
          })
          .catch(() => {});
      }
    } catch (e: any) {
      peakRss.stop();
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId ? { ...m, text: userFacingError(t, e, i18n.language), failed: true } : m
        )
      );
      // El error se enseña en pantalla pero no se persiste (como hasta
      // ahora): la fila borrador de esta respuesta desaparece.
      void deleteMessage(assistantId).catch(() => {});
      // Minimal failure record — adaptiveTelemetry is scoped inside the
      // inner try block above, not accessible here, so this can't say
      // whether adaptive routing was involved; still worth capturing that
      // a request failed at all, with what timing we do have.
      recordExecution({
        adaptiveRoutingUsed: false,
        modelId: baseModelId,
        totalLatencyMs: performance.now() - startTime,
        tokensGenerated,
        outcome: "failure",
        errorMessage: e?.message ?? String(e),
      }).catch(() => {});
    } finally {
      setGeneratingNow(false);
      setStopping(false);
      setProcessing(null);
      setDeepResearchActive(false);
    }
    } catch (e: any) {
      // Auditoría 2026-12-15 (MF2): un fallo FUERA del try interno (crear
      // la sesión, guardar el mensaje de la persona, cerrar una vía
      // determinista) salía de aquí sin aviso y dejaba el chat «generando»
      // para siempre. Ahora se dice en una burbuja de error.
      console.warn("[chat] envío fallido:", e?.message ?? e);
      const errorText = userFacingError(t, e, i18n.language);
      setMessages((prev) => {
        const last = prev[prev.length - 1];
        // Si ya había burbuja de respuesta vacía, el error va en ella.
        if (last && last.role === "assistant" && last.text === "") {
          return [...prev.slice(0, -1), { ...last, text: errorText, failed: true }];
        }
        return [...prev, { id: `${Date.now()}-e`, role: "assistant", text: errorText, failed: true }];
      });
    } finally {
      // Auditoría 2026-12-15 (MF2): el estado del turno vuelve a reposo en
      // todas las salidas, también en las que no pasan por el finally de
      // la generación. Repetirlo tras una salida normal no cambia nada.
      setGeneratingNow(false);
      setStopping(false);
      setProcessing(null);
      // N3: always released — normal completion, early returns (self-knowledge
      // and agentic branches return above), and thrown errors all flow through
      // here, so error/retry keeps working and the send button is never wedged.
      sendGuardRef.current.release();
    }
}
