/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  FlatList,
  Modal,
  AppState,
} from "react-native";
import { Pressable } from "./components/Pressable";
import { PrivateTextInput as TextInput } from "./components/PrivateTextInput";
import { showSecureAlert } from "nido-secure-dialog";
import { copyPrivate } from "../utils/secretClipboard";
import { useTranslation } from "react-i18next";
import { displayLang } from "../utils/safeFormat";
import { applyMessagesServiceTexts } from "../p2p/serviceTexts";
import { useTheme } from "./theme";
import { NidoIcon } from "./components/icons/NidoIcon";
import { StatusPill } from "./kit/Chip";
// F-3 (2026-09-28): N3-style synchronous in-flight guard, now applied to
// NidoScreen's send AND retry gesture paths (state-based `sending` let a
// second tap through before the re-render).
import { SendGuard } from "./sendGuard";
import { NegotiationsTab } from "./NegotiationsTab";
import { NidoTabBar } from "./NidoTabBar";
import { reconnectManager } from "../p2p/reconnectManager";
import { PacksTab } from "./PacksTab";
import { RemoteTasksCard } from "./RemoteTasksCard";
import { relayFlags } from "../p2p/relay/relayService";
import { dismissBatteryHint, openBatterySettings, shouldShowBatteryHint } from "../p2p/batteryHint";
import { openAndExpectReturn } from "../utils/systemDialogs";

import { impact, ImpactFeedbackStyle } from "../services/haptics";
import { getSharedNidoMessenger } from "../services/nidoMessenger";
import {
  listContacts,
  findContactRowAny,
  getConversation,
  deleteMessage,
  hasPeerReport,
  P2PIdentityKeyLossError,
  type P2PContact,
  type P2PStoredMessage,
} from "../p2p/store";
import { getP2pTermsAccepted, setP2pTermsAccepted } from "../models/settings";
import { DEDUP_RETENTION_DAYS, type NidoMessenger } from "../p2p/messenger";
import {
  runPairingCeremony,
  type PairingCollisionCandidate,
  type PairingDisambiguationChoice,
} from "../p2p/pairingCeremony";
import {
  buildP2PIdentityRecoveryViewModel,
  routeIdentityBootstrapError,
} from "./p2pIdentityRecovery";
/** BUG-6-2026-10-07: extraer MAC de alias "nombre (MAC)" para deduplicar. */
import { extractLanAddress, extractMac, loadNidoP2PBindings } from "../p2p/nativeTransport";
import { describeP2PError, describeP2PInfo } from "../p2p/p2pErrorText";
import { meetingPointIn } from "../p2p/meetingPoint";
import { formatDecimal } from "../maps/coords";
import type { Place } from "../maps/places";
import { useSecureScreen } from "./useSecureScreen";
import { useKeyboardHeight } from "./useKeyboardHeight";
import { useReadingGutter } from "./useReadingGutter";
import { fmtTime, LISTENER_WAIT_MS, LISTENER_MAX_WAIT_MS, LAN_DISCOVERY_WAIT_MS, OUT_STATUS_ICON, withNearby } from "./nido/nidoScreenModel";
import type { NidoNotice, NoticeSetter, OutStatus, Tab } from "./nido/nidoScreenModel";
import { kitColors } from "./kit/colors";
import { getStyles } from "./NidoScreen.styles";
import { renderIdentityKeyLoss } from "./nido/IdentityKeyLossView";
import { renderConversation } from "./nido/ConversationView";
import { TranslateMessage, usualLang } from "./nido/TranslateMessage";
import { renderChatsTab } from "./nido/ChatsTab";
import { renderContactsTab } from "./nido/ContactsTab";
import { renderLinkTab } from "./nido/LinkTab";




export function NidoScreen({
  onClose,
  onOpenMap,
  panicSlot,
}: {
  onClose: () => void;
  /** Un mensaje trae un punto del mapa: abrirlo ahí. */
  onOpenMap?: (place: Place) => void;
  /** 0.1.46: botón de pánico (solo si el usuario lo activó). */
  panicSlot?: React.ReactNode;
}) {
  const { colors, typography } = useTheme();
  const styles = useMemo(() => getStyles(colors, typography), [colors, typography]);
  const { t, i18n } = useTranslation();
  // Columna de lectura en tablet (useReadingGutter); 0 en teléfono.
  const readingGutter = useReadingGutter();
  // Final audit (0.1.17): P2P errors in plain words and in the app language
  // (they used to show the transport's technical Spanish as is).
  // Auditoría 2026-12-15 (MA8): los avisos del enlace llegan por
  // callbacks registrados una sola vez; con la ref traducen siempre al
  // idioma actual aunque se haya cambiado después.
  const tRef = useRef(t);
  tRef.current = t;
  const p2pErr = (e: unknown): string => {
    const d = describeP2PError(e);
    return tRef.current(d.key, d.vars ?? {});
  };
  const p2pInfo = (e: unknown): string => {
    const d = describeP2PInfo(e);
    return tRef.current(d.key, d.vars ?? {});
  };
  // Errores que ESTA pantalla ya construyó con t(): se muestran tal cual,
  // sin pasar por el mapeo (que los envolvería en el genérico con el
  // texto localizado como «detalle»). Auditoría 2026-10-12.
  const localizedP2PError = (msg: string): Error => {
    const err = new Error(msg) as Error & { nidoLocalized?: boolean };
    err.nidoLocalized = true;
    return err;
  };
  const mRef = useRef(getSharedNidoMessenger());
  const [tab, setTab] = useState<Tab>("chats");
  const [myCode, setMyCode] = useState("");
  // 0.1.79: el código para emparejar nunca sale en una captura, aunque
  // estén permitidas en Ajustes.
  useSecureScreen(tab === "contactos" && myCode !== "");
  const [fingerprint, setFingerprint] = useState("");
  // H4-2026-10-06: error visible si la identidad falla por algo que no sea
  // pérdida de claves (antes: spinner eterno con myCode === "").
  const [identityError, setIdentityError] = useState<string | null>(null);
  const [contacts, setContacts] = useState<P2PContact[]>([]);
  // Cierre Play (tanda 2): puerta de términos del relevo (null = leyendo;
  // sin aceptación no se enseña ninguna función del relevo) y marcas de
  // denuncia por contacto (solo locales, p2p_reports).
  const [termsAccepted, setTermsAcceptedState] = useState<boolean | null>(null);
  const [reportedPks, setReportedPks] = useState<Set<string>>(new Set());
  useEffect(() => {
    let cancelled = false;
    getP2pTermsAccepted()
      .then((ok) => {
        if (!cancelled) setTermsAcceptedState(ok);
      })
      .catch(() => {
        // Fail-closed: si no se puede leer, se pide la aceptación.
        if (!cancelled) setTermsAcceptedState(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  // 0.1.15: aviso de batería (Android congela NIDO en segundo plano).
  const [batteryHint, setBatteryHint] = useState(false);
  const contactCount = contacts.length;
  useEffect(() => {
    let cancelled = false;
    const check = () => {
      shouldShowBatteryHint(contactCount)
        .then((show) => {
          if (!cancelled) setBatteryHint(show);
        })
        .catch(() => {});
    };
    check();
    // Al volver de los ajustes del sistema, el aviso desaparece si ya se permitió.
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") check();
    });
    return () => {
      cancelled = true;
      sub.remove();
    };
  }, [contactCount]);
  /** PKs revocados (para filtrar de la lista de contactos). */
  const [revokedPks, setRevokedPks] = useState<Set<string>>(new Set());
  // 0.1.55 (P-04): contactos que admiten el saludo privado (los demás llevan aviso).
  const [v4Pks, setV4Pks] = useState<Set<string> | null>(null);
  /**
   * FIX 2026-10-09 (SEC-REVOCATION-FAILCLOSED): salud del almacenamiento
   * de revocaciones. Si es false, el banner de recuperación se muestra
   * y P2P permanece bloqueado hasta recuperación explícita.
   */
  const [revocationStoreHealthy, setRevocationStoreHealthy] = useState<boolean>(true);
  const [revocationRecovering, setRevocationRecovering] = useState<boolean>(false);
  /** Ref a contactos vigentes (para onPeerLost sin dependencia circular). */
  const contactsRef = useRef<P2PContact[]>([]);
  useEffect(() => {
    contactsRef.current = contacts;
  }, [contacts]);
  const [online, setOnline] = useState<Set<string>>(new Set());
  const [nearby, setNearby] = useState<string[]>([]);
  // WIFI-UX-2026-10-11: lectura viva de "nearby" dentro de bucles async
  // (el estado capturado por el callback queda congelado).
  const nearbyRef = useRef<string[]>([]);
  useEffect(() => {
    nearbyRef.current = nearby;
  }, [nearby]);
  const [linking, setLinking] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [connecting, setConnecting] = useState<string | null>(null);
  // DIAG-2026-10-07: estado del servidor RFCOMM nativo (¿el accept loop está
  // vivo?). Se sondea mientras la pantalla está abierta; es una llamada
  // nativa síncrona barata.
  const [serverStatus, setServerStatus] = useState<{
    alive: boolean;
    acceptedCount: number;
    lastAcceptAt: number;
  } | null>(null);
  const [peer, setPeer] = useState<P2PContact | null>(null);
  // 0.1.46: temporizador de mensajes temporales del chat abierto, selector
  // y si la sesión con este contacto va en v5.
  const [disappearSec, setDisappearSec] = useState(0);
  const [showTimerPicker, setShowTimerPicker] = useState(false);
  const [sessionV5, setSessionV5] = useState(false);
  const [v5Warning, setV5Warning] = useState(false);
  /** La última conexión no reconoció la clave guardada de la anterior. */
  const [chainAlert, setChainAlert] = useState(false);
  const [pqStatus, setPqStatus] = useState<ReturnType<NidoMessenger["pqStatus"]>>("none");
  const [messages, setMessages] = useState<P2PStoredMessage[]>([]);
  /** ESC-M2: página ya asentada por loadConversation (guarda del sondeo de 4 s). */
  const settledConvRef = useRef<{ pkHex: string; ids: string[] } | null>(null);
  /** Mensajes que llegaron o salieron de amigo en amigo (etiqueta «vía amigos»). */
  const [viaFriends, setViaFriends] = useState<Record<string, "in" | "out">>({});
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  /**
   * AUTO-RECONNECT 2026-10-08 (Option A): retry state machine moved to
   * src/p2p/reconnectManager.ts (module singleton). It survives screen
   * navigation and screen-off; no unmount cleanup here on purpose.
   * Cancel on manual connect success or via reconnectManager.cancelAll().
   */
  const [pairText, setPairText] = useState("");
  const [pairBusy, setPairBusy] = useState(false);
  const [pairError, setPairError] = useState<string | null>(null);
  const [notice, setNoticeState] = useState<NidoNotice | null>(null);
  const setNotice = useCallback<NoticeSetter>(
    (text, icon) => setNoticeState(text === null ? null : { text, icon }),
    [],
  );
  const keyboardHeight = useKeyboardHeight();
  // UNIT B (R2): modal de desambiguación de emparejamiento (Replace /
  // Different person / Cancel). Dismiss = cancel. El rename para
  // "different_person" debe ser único entre los contactos vivos antes de
  // permitir confirmar.
  const [disamb, setDisamb] = useState<{
    collision: PairingCollisionCandidate[];
    newFingerprint: string;
    newName: string;
    liveNames: string[];
  } | null>(null);
  const [disambName, setDisambName] = useState("");
  const disambResolveRef = useRef<((c: PairingDisambiguationChoice) => void) | null>(null);
  // F-2: pérdida de claves de identidad P2P. Falla cerrado: la pantalla de
  // recovery honesto bloquea la UI hasta que el usuario confirma el
  // recovery o cierra. Nunca se regenera la identidad en silencio.
  const [identityKeyLoss, setIdentityKeyLoss] = useState<P2PIdentityKeyLossError | null>(null);
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  // F-2: tras un recovery exitoso hay que reactivar el enlace (el efecto
  // del enlace ya falló una vez con P2PIdentityKeyLossError).
  const [linkAttempt, setLinkAttempt] = useState(0);
  const peerRef = useRef<P2PContact | null>(null);
  peerRef.current = peer;
  const listRef = useRef<FlatList<P2PStoredMessage>>(null);
  // F-3: synchronous gesture guards — separate refs for send and retry so a
  // send and a retry can interleave, but a double-tap on either collapses
  // to a single logical send/new message_id.
  const sendGuardRef = useRef<SendGuard>(new SendGuard());
  const retryGuardRef = useRef<SendGuard>(new SendGuard());

  const loadContacts = useCallback(async () => {    try {
      const list = await listContacts();
      setContacts(list);
      try {
        const { listV4CapablePks } = await import("../p2p/store");
        setV4Pks(await listV4CapablePks());
      } catch {
        setV4Pks(null); // sin dato: no se avisa (mejor callar que avisar mal)
      }
      // FIX 2026-10-09: filtrar revocados de la vista.
      const revoked = new Set<string>();
      for (const c of list) {
        try {
          if (await mRef.current.isRevoked(c.pkHex)) {
            revoked.add(c.pkHex.toLowerCase());
          }
        } catch {
          /* noop */
        }
      }
      setRevokedPks(revoked);
      // Cierre Play (tanda 2): marcas de denuncia ya hechas en este teléfono.
      const reported = new Set<string>();
      for (const c of list) {
        try {
          if (await hasPeerReport(c.pkHex)) {
            reported.add(c.pkHex.toLowerCase());
          }
        } catch {
          /* noop */
        }
      }
      setReportedPks(reported);
      // FIX 2026-10-09 (SEC-REVOCATION-FAILCLOSED): verificar salud del
      // almacenamiento de revocaciones para mostrar banner si está corrupto.
      try {
        const status = await mRef.current.getRevocationStoreStatus();
        setRevocationStoreHealthy(status.healthy);
      } catch {
        // Si no se puede verificar, asumir sano (el transporte hace fail-closed
        // por su cuenta en establishRoute).
      }
    } catch {
      /* noop */
    }
  }, []);

  /**
   * T-13 (M-23): el cotejo de huella, compartido entre la pestaña de
   * contactos y el aviso de la conversación. Antes el flujo vivía solo
   * inline en la lista de contactos; la conversación lo necesita para
   * que el aviso «aún no comparados» lleve al paso exacto que falta.
   */
  const handleVerifyContact = useCallback(
    async (c: P2PContact) => {
      let theirs = "";
      try {
        theirs = mRef.current.contactFingerprint(c);
      } catch {
        setNotice(t("nido.verifyFailed"));
        return;
      }
      const ok = await showSecureAlert({
        title: t("nido.verifyTitle", { name: c.name }),
        message: t("nido.verifyBody", { name: c.name, theirs, mine: fingerprint }),
        cancelLabel: t("common.cancel"),
        confirmLabel: t("nido.verifyConfirm"),
        cancelable: true,
      });
      if (!ok) return;
      try {
        await mRef.current.setContactVerified(c.pkHex, true);
        await loadContacts();
        setNotice(t("nido.verifiedNotice", { name: c.name }), "check");
      } catch (e) {
        setNotice(e instanceof Error ? p2pErr(e) : t("nido.verifyFailed"));
      }
    },
    [fingerprint, loadContacts, t],
  );

  const loadConversation = useCallback(async (pkHex: string) => {
    try {
      // 0.1.46: mostrar la conversación arranca la cuenta atrás de los
      // mensajes temporales recibidos (como Signal: al verlos). Solo con la
      // app en primer plano: el refresco periódico sigue en segundo plano y
      // ahí nadie está mirando.
      let conv = await getConversation(pkHex);
      // 0.1.47: solo se escribe en la base si hay algún temporal recibido
      // cuya cuenta atrás aún no empezó (antes: una escritura cada 4 s).
      const needsStart = conv.some((m) => m.dir === "in" && (m.ttlSec ?? 0) > 0 && m.expiresAt == null);
      if (needsStart && AppState.currentState === "active") {
        const started = await mRef.current.markConversationSeen(pkHex).catch(() => 0);
        if (started > 0) conv = await getConversation(pkHex);
      }
      // ESC-M2 (segundo tiempo, porte de PC): el sondeo de 4 s
      // re-asentaba el estado entero en cada vuelta — array nuevo a
      // setMessages y relayFlags reparseando las banderas — aunque
      // la página no hubiera cambiado: la conversación se repintaba
      // sin parar. Si lo leído es lo de la página asentada
      // (mismo peer, mismos mensajes, estados y orden), no hay nada que
      // pintar y se sale sin tocar el estado; si difieren, se
      // asienta la ref y se sigue el camino de siempre.
      const settled = settledConvRef.current;
      // El estado va en la huella: solo con el id, «enviado» no pasaba a
      // «entregado» (ni «en cola» a «fallido») con la conversación abierta.
      const pageIds = conv.map((m) => `${m.id}|${m.status}|${m.expiresAt ?? ""}`);
      if (
        settled !== null &&
        settled.pkHex === pkHex &&
        settled.ids.length === pageIds.length &&
        settled.ids.every((id, i) => id === pageIds[i])
      ) {
        return;
      }
      settledConvRef.current = { pkHex, ids: pageIds };
      setMessages(conv);
      setViaFriends(await relayFlags(conv.map((m) => m.id)).catch(() => ({})));
      // Temporizador (puede haberlo adoptado de un mensaje del contacto) y
      // si la sesión va en v5 (clave por mensaje + ML-KEM).
      setDisappearSec(await mRef.current.getDisappearingTimer(pkHex).catch(() => 0));
      setSessionV5(mRef.current.sessionUsesV5(pkHex));
      setV5Warning(await mRef.current.sessionV5Warning(pkHex).catch(() => false));
      setChainAlert(await mRef.current.chainAlert(pkHex));
      setPqStatus(mRef.current.pqStatus(pkHex));
    } catch (e) {
      // FIX 2026-10-09 (UI-AUDIT/F4): error visible en vez de silencio.
      // Auditoría 2026-10-12: por el mapeo localizado, no el mensaje crudo.
      setNotice(`${t("nido.errorLabel")}: ${p2pErr(e)}`);
    }
  }, [t]);

  /**
   * FIX 2026-10-09 (SEC-REVOCATION-FAILCLOSED): recuperación explícita del
   * almacenamiento de revocaciones corrupto. Requiere confirmación explícita
   * del propietario con advertencia clara de que se perderán las
   * revocaciones anteriores. No restablece confianza automáticamente.
   */
  const handleRevocationStoreRecovery = useCallback(async () => {
    const ok = await showSecureAlert({
      title: t("nido.revocationRecoveryTitle"),
      message: t("nido.revocationRecoveryMessage"),
      cancelLabel: t("common.cancel"),
      confirmLabel: t("nido.revocationRecoveryConfirm"),
      danger: true,
      cancelable: true,
    });
    if (!ok) return;
    setRevocationRecovering(true);
    try {
      const recovered = await mRef.current.resetRevocationStore();
      if (recovered) {
        setRevocationStoreHealthy(true);
        setNotice(t("nido.revocationRecoveryDone"));
        // Recargar contactos para reflejar el estado limpio.
        await loadContacts();
      } else {
        setNotice(t("nido.revocationRecoveryFailed"));
      }
    } catch (e) {
      setNotice(`${t("nido.errorLabel")}: ${p2pErr(e)}`);
    } finally {
      setRevocationRecovering(false);
    }
  }, [loadContacts, t]);

  // Identidad + código de emparejamiento (una vez).
  // H4: extraído a función para permitir reintento desde la UI.
  const bootstrapIdentity = useCallback(async () => {
    setIdentityError(null);
    try {
      const m = mRef.current;
      const id = await m.ensureIdentity();
      setFingerprint(id.fingerprint);
      setMyCode(await m.myPairingCode());
      await loadContacts();
      // Wire negotiationService send function to the shared messenger.
      // This enables Accept/Decline/Counter to send signed responses to peers.
      const { negotiationService } = await import("../p2p/negotiationService");
      negotiationService.setLocalIdentity(id.pkHex);
      // TESTFIX-2026-10-08: isOutgoing() compara proposerPkHex (clave de
      // firma Ed25519) — sin esto las propuestas propias se veían como
      // entrantes en ambas tablets (evidencia física). Fail-open seguro:
      // si la clave de firma no carga, isOutgoing usa fallback y las
      // propuestas propias se ven como entrantes (comportamiento actual),
      // nunca se acepta nada automáticamente.
      try {
        const { getSigningKeypair } = await import("../p2p/store");
        const { toHex } = await import("../p2p/crypto");
        const skp = await getSigningKeypair();
        negotiationService.setLocalSigningPk(toHex(skp.publicKey));
      } catch {
        /* noop: isOutgoing degradado, sin cambio de seguridad */
      }
      // TESTFIX-2026-10-08 (Fix 7): wiring de tareas delegadas.
      // Todo gateado por el flag (default OFF): con el flag apagado,
      // delegationService rechaza envíos y descarta mensajes entrantes.
      try {
        const { delegationService } = await import("../agent/delegation/delegationService");
        const { loadFeatureFlags } = await import("../config/featureFlags");
        await loadFeatureFlags();
        delegationService.setSendFunction((peerPkHex, taskType, body) =>
          m.sendDelegationMessage(peerPkHex, taskType, body as unknown as Record<string, unknown>)
        );
        // P7: los tokens de tareas quedan atados a la sesión viva con el peer.
        delegationService.setSessionTagLookup((peerPkHex) => m.getSessionTag(peerPkHex));
        // R5: liveness re-check — la negociación debe seguir ACCEPTED al aprobar.
        delegationService.setNegotiationStateLookup(
          (negotiationId) =>
            negotiationService
              .listSessions()
              .find((s) => s.negotiationId === negotiationId)?.state
        );
        const { llamaEngine } = await import("../inference/LlamaEngine");
        delegationService.setModelInvoke((prompt: string) =>
          llamaEngine.generate({
            prompt,
            nPredict: 256,
            samplingPreset: "factual",
            telemetryContext: { taskType: "delegation" },
          })
        );
      } catch {
        /* noop: delegación no disponible, el resto del P2P no se afecta */
      }
      negotiationService.setSendFunction(
        (peerPkHex, action, negotiationId, signed) =>
          m.sendNegotiationResponse(peerPkHex, action, negotiationId, signed)
      );
      // 0.1.55: compartir packs del catálogo NIDO↔NIDO (antes el servicio
      // existía pero nadie le daba envío, bytes ni importador).
      try {
        const { wirePackShare } = await import("../p2p/packShareApp");
        await wirePackShare(m, id.pkHex);
      } catch {
        /* noop: la pestaña Packs dice que compartir no está disponible */
      }
    } catch (e) {
      // F-2: pérdida de claves de identidad → recovery honesto, no
      // first-run falso ni regeneración silenciosa.
      if (routeIdentityBootstrapError(e) === "p2p-identity-loss") {
        setIdentityKeyLoss(e as P2PIdentityKeyLossError);
      } else {
        // H4-2026-10-06: cualquier otro error → estado visible con reintento,
        // no spinner eterno.
        setIdentityError(p2pErr(e));
      }
    }
  }, [loadContacts]);

  useEffect(() => {
    void bootstrapIdentity();
  }, [bootstrapIdentity]);

  // Enlace P2P activo mientras la pantalla está abierta, y solo con los
  // términos del relevo aceptados (auditoría de Claude, cierre Play tanda
  // 2: antes el enlace arrancaba al abrir la pantalla aunque la tarjeta
  // de términos tapara el resto; el mensajero exige ahora la aceptación).
  useEffect(() => {
    if (termsAccepted !== true) return;
    let cancelled = false;
    const m = mRef.current;
    (async () => {
      try {
        // FIX 2026-10-09: restaurar el estado "en línea" desde las rutas
        // vivas del transporte ANTES de arrancar discovery. Sin esto, al
        // volver a la pantalla tras navegar, `online` (useState) arranca
        // vacío y la UI muestra "desconectado" aunque el socket siga vivo,
        // lo que provoca intentos de reconexión manual que chocan con la
        // conexión existente (handshake timeout).
        try {
          const live = m.connectedPeers();
          if (!cancelled && live.length > 0) {
            setOnline(new Set(live.map((pk) => pk.toLowerCase())));
          }
        } catch {
          /* best-effort: si falla, el discovery lo repoblará */
        }
        // El aviso persistente del servicio, en el idioma de la app
        // (auditoría de la 0.1.143: decía «NIDO P2P activo» fijo en español).
        applyMessagesServiceTexts(loadNidoP2PBindings(), (k) => tRef.current(k as never) as string);
        await m.startLink({
          onPeerFound: (p) => {
            if (cancelled) return;
            if (p.pkHex) {
              setOnline((prev) => new Set(prev).add(p.pkHex.toLowerCase()));
              // FIX 2026-10-09 (I1): limpiar el flag de "perdido" al reconectar.
              // Si no, un redescubrimiento posterior dispara un barrido
              // redundante estando ya conectado.
              reconnectManager.notifyPeerFound(p.pkHex, p.alias ?? "");
              // Refresca el alias si el dispositivo anuncia otro nombre.
              setContacts((prev) =>
                prev.map((c) =>
                  c.pkHex.toLowerCase() === p.pkHex.toLowerCase() && p.alias !== c.name
                    ? { ...c, name: p.alias }
                    : c,
                ),
              );
              // REDISCOVERY 2026-10-08: si el peer redescubierto es un
              // contacto emparejado que se había perdido, reiniciar su ciclo
              // de reintentos (el presupuesto se agota mientras su pantalla
              // está apagada; sin esto nada lo reactiva al volver).
              // notifyPeerFound ignora descubrimientos frescos y ciclos
              // activos: nunca auto-conecta por proximidad ni duplica.
              const contact = contactsRef.current.find(
                (c) => c.pkHex.toLowerCase() === p.pkHex.toLowerCase(),
              );
              if (contact) {
                reconnectManager.notifyPeerFound(p.pkHex, contact.name);
              }
            } else {
              setNearby((prev) => withNearby(prev, p.alias));
            }
          },
          onPeerLost: (pkHex) => {
            if (cancelled) return;
            setOnline((prev) => {
              const next = new Set(prev);
              next.delete(pkHex.toLowerCase());
              return next;
            });
            setNearby((prev) => prev.filter((a) => a !== pkHex));
            // AUTO-RECONNECT 2026-10-07: si el peer perdido es un contacto
            // emparejado, programar reconexión automática con backoff.
            // (El nombre se busca en contactos; si no está, no se reintenta.)
            // REDISCOVERY 2026-10-08: marcarlo como perdido para que un
            // redescubrimiento posterior pueda reiniciar el ciclo.
            // FIX 2026-10-09 (B1): NO programar aquí. El transporte ya tiene
            // su propio ReconnectManager dirigido por estado
            // (onNativeDisconnected → scheduleReconnect). Dos loops causaban
            // tormentas de HELLO duplicados y contención de radio.
            const contact = contactsRef.current.find(
              (c) => c.pkHex.toLowerCase() === pkHex.toLowerCase(),
            );
            if (contact) {
              reconnectManager.notifyPeerLost(pkHex);
              // reconnectManager.schedule() ELIMINADO — el transporte lo maneja.
            }
          },
          // Auditoría 2026-12-15 (MA3): el transporte habla en español
          // técnico; aquí se traduce al idioma del usuario.
          onError: (msg) => {
            if (!cancelled) setLinkError(p2pErr(msg));
          },
          // WIFI-UX-2026-10-11: "Bluetooth apagado, se usa Wi-Fi" es un aviso,
          // no un error: se muestra como nota, no en rojo.
          onInfo: (msg) => {
            if (!cancelled) setNotice(p2pInfo(msg));
          },
        });
        if (!cancelled) {
          setLinking(true);
          setLinkError(null);
        }
        // RECONNECT-AFTER-CRASH 2026-10-10: tras un cierre/reinicio de la app
        // el estado de reconexión (en memoria) se pierde. En el primer
        // arranque del enlace de cada proceso, re-marcar a los contactos ya
        // emparejados con los que hubo handshake (MAC persistida). Una vez
        // por proceso, respetando el rol de dial y en segundo plano.
        void (async () => {
          const { getKnownMacs } = await import("../p2p/store");
          const { reconnectKnownContactsOnce } = await import("../p2p/startupReconnect");
          await reconnectKnownContactsOnce({
            getKnownMacs,
            connectedPeers: () => m.connectedPeers(),
            shouldDialPeer: (pk) => m.shouldDialPeer(pk),
            connectPeer: (alias, opts) => m.connectPeer(alias, opts),
            disconnectPeer: (pk) => m.disconnectPeer(pk),
            onReconnected: (pk) => {
              reconnectManager.cancel(pk);
              if (!cancelled) setOnline((prev) => new Set(prev).add(pk));
            },
          });
        })().catch(() => {});
      } catch (e) {
        if (!cancelled) {
          // F-2: la pérdida de identidad se routea a la pantalla de
          // recovery honesto, no a un error genérico del enlace.
          if (routeIdentityBootstrapError(e) === "p2p-identity-loss") {
            setIdentityKeyLoss(e as P2PIdentityKeyLossError);
          } else {
            setLinkError(p2pErr(e));
          }
        }
      }
    })();
    return () => {
      cancelled = true;
      // REDISCOVERY 2026-10-08: NO llamar a reconnectManager.cancelAll()
      // aquí. El manager es un singleton deliberadamente independiente del
      // ciclo de vida de la pantalla (su cabecera lo documenta) y los
      // reintentos están acotados (5 intentos, fail-closed): matar los
      // timers al desmontar la pantalla rompía el auto-reconnect en
      // segundo plano y contradice la arquitectura P2P-ALWAYS-ON
      // (el servidor nativo y su foreground service siguen vivos como
      // Briar aunque esta pantalla se cierre). cancelAll() queda reservado
      // para apagado terminal explícito (logout / Clear All Data).
      // stopLink() solo detiene el discovery; los reintentos pendientes
      // marcan por MAC conocida/bondeada sin necesitar discovery.
      void m.stopLink().catch(() => {});
    };
  }, [linkAttempt, termsAccepted]);

  // Si el idioma cambia con Mensajes NIDO en marcha, el aviso persistente
  // del servicio lo sigue (auditoría de la 0.1.143). El nativo solo repinta
  // si el servicio ya corre; si no, guarda los textos para cuando arranque.
  useEffect(() => {
    if (termsAccepted !== true) return;
    applyMessagesServiceTexts(loadNidoP2PBindings(), (k) => t(k as never) as string);
  }, [i18n.language, termsAccepted, t]);

  // DIAG-2026-10-07: sondeo del estado del servidor RFCOMM nativo mientras
  // la pantalla está abierta. Responde la pregunta decisiva del diagnóstico
  // P2P: ¿el accept loop está vivo? (La notificación del foreground service
  // NO lo garantiza.)
  useEffect(() => {
    const m = mRef.current;
    const poll = () => {
      try {
        setServerStatus(m.serverStatus());
      } catch {
        setServerStatus(null);
      }
    };
    poll();
    const id = setInterval(poll, 3000);
    return () => clearInterval(id);
  }, []);

  // Refresco de la conversación abierta: polling local barato. El messenger
  // guarda los frames entrantes al recibirlos; el polling los pinta.
  useEffect(() => {
    if (!peer) return;
    void loadConversation(peer.pkHex);
    const id = setInterval(() => void loadConversation(peer.pkHex), 4000);
    return () => clearInterval(id);
  }, [peer, loadConversation]);

  // Los frames entrantes refrescan la conversación vía polling (ver efecto
  // de arriba): el messenger persiste cada frame al recibirlo.

  // «Enviado · esperando confirmación» y «en cola» dejan de ser verdad en
  // cuanto el último mensaje llega: el aviso se retira solo.
  const lastOutDelivered = [...messages].reverse().find((m) => m.dir === "out")?.status === "delivered";
  useEffect(() => {
    if (lastOutDelivered) setNoticeState((n) => (n?.icon === "clock" ? null : n));
  }, [lastOutDelivered, notice]);

  const handleSend = useCallback(async () => {
    const text = draft.trim();
    if (!text || !peer) return;
    // F-3: synchronous in-flight guard, N3 protocol verbatim. The old
    // closure-captured `sending` state was batched, so two taps in the same
    // tick both saw `sending === false` and both persisted a message. The
    // ref is set synchronously here, before any await, so the second tap
    // observes the first and bails out. Release in the outer finally: every
    // exit path (early returns, errors) passes through it.
    if (!sendGuardRef.current.tryAcquire()) return;
    setSending(true);
    try {
      const res = await mRef.current.sendChat(peer.name, text);
      setDraft("");
      await loadConversation(peer.pkHex);
      setNotice(res.queued ? t("nido.queuedNotice") : t("nido.sentNotice"), "clock");
    } catch (e) {
      setNotice(p2pErr(e));
    } finally {
      setSending(false);
      sendGuardRef.current.release();
    }
  }, [draft, peer, loadConversation, t]);

  /**
   * N6 §10 + UNIT B (§7): reintento explícito desde 'failed'.
   * retryOutboundMessage decide de forma autoritativa (gate SQL):
   * - éxito dentro del horizonte: mismo message_id; más allá: id fresco;
   * - peer_superseded → rechazado: se ofrece reenviar como mensaje NUEVO
   *   a la identidad viva (resendToSupersedingIdentity), con confirmación
   *   explícita; la fila vieja jamás se muta;
   * - orphaned_destination → rechazado honesto (R3);
   * - user_cancelled → rechazado: solo una confirmación explícita NUEVA
   *   lo reenvía, siempre con message_id fresco (R4).
   */
  const handleRetry = useCallback(
    async (item: P2PStoredMessage) => {
      if (!peer) return;
      // F-3: same N3 protocol on the retry gesture. Two rapid taps on
      // "Retry"/"Send again" must not issue two concurrent
      // retryOutboundMessage() calls (beyond horizon that would mint two
      // fresh ids; within horizon it is benign but still one gesture).
      if (!retryGuardRef.current.tryAcquire()) return;
      impact(ImpactFeedbackStyle.Light);
      try {
        const res = await mRef.current.retryOutboundMessage(item.id);
        if (!res) {
          setNotice(`${t("nido.errorLabel")}: ${item.id}`);
        } else if ("refused" in res) {
          // UNIT B (§7): rechazo tipado con la causa — mensaje honesto y,
          // donde aplica, el gesto explícito que sí está permitido.
          if (res.refused === "peer_superseded") {
            const successorName = res.supersededBy
              ? ((await mRef.current.contacts()).find(
                  (c) => c.pkHex.toLowerCase() === res.supersededBy!.toLowerCase(),
                )?.name ?? null)
              : null;
            if (res.supersededBy && successorName) {
              // Gesto explícito nuevo: reenviar como mensaje NUEVO a la
              // identidad viva (la fila vieja queda failed para siempre).
              const ok = await showSecureAlert({
                title: t("nido.resendToSuccessorTitle"),
                message: t("nido.resendToSuccessorMessage", { name: successorName }),
                cancelLabel: t("common.cancel"),
                confirmLabel: t("nido.sendAgainAction"),
                cancelable: true,
              });
              if (ok) {
                const r2 = await mRef.current.resendToSupersedingIdentity(item.id);
                setNotice(
                  "id" in r2
                    ? t("nido.resentToSuccessorNotice")
                    : `${t("nido.errorLabel")}: ${item.id}`,
                );
              } else {
                setNotice(t("nido.retryRefusedSuperseded"));
              }
            } else {
              setNotice(t("nido.retryRefusedSuperseded"));
            }
          } else if (res.refused === "orphaned_destination") {
            setNotice(t("nido.retryRefusedOrphaned"));
          } else {
            // user_cancelled: la cancelación es terminal para la intención;
            // solo una confirmación explícita NUEVA reenvía (R4: siempre
            // con message_id fresco).
            const ok = await showSecureAlert({
              title: t("nido.resendCancelledTitle"),
              message: t("nido.resendCancelledMessage"),
              cancelLabel: t("common.cancel"),
              confirmLabel: t("nido.sendAgainAction"),
              cancelable: true,
            });
            if (ok) {
              const r2 = await mRef.current.retryOutboundMessage(item.id, {
                explicitGesture: true,
              });
              setNotice(
                r2 && !("refused" in r2)
                  ? t("nido.sendAgainNotice")
                  : `${t("nido.errorLabel")}: ${item.id}`,
              );
            } else {
              setNotice(t("nido.retryRefusedUserCancelled"));
            }
          }
        } else {
          setNotice(t(res.freshId ? "nido.sendAgainNotice" : "nido.retryNotice"));
        }
        await loadConversation(peer.pkHex);
      } catch (e) {
        setNotice(p2pErr(e));
      } finally {
        retryGuardRef.current.release();
      }
    },
    [peer, loadConversation, t],
  );

  /**
   * DELETE-MSG 2026-10-07: borra un mensaje del chat P2P (solo local).
   * Se invoca con long-press sobre la burbuja; pide confirmación.
   */
  const handleDeleteMessage = useCallback(
    async (item: P2PStoredMessage) => {
      if (!peer) return;
      const ok = await showSecureAlert({
        title: t("nido.deleteMessageTitle"),
        message: t("nido.deleteMessageConfirm"),
        cancelLabel: t("common.cancel"),
        confirmLabel: t("common.delete"),
        danger: true,
        cancelable: true,
      });
      if (!ok) return;
      try {
        await deleteMessage(item.id);
        setMessages((prev) => prev.filter((m) => m.id !== item.id));
      } catch (e) {
        setNotice(`${t("nido.errorLabel")}: ${p2pErr(e)}`);
      }
    },
    [peer, t],
  );

  const handlePair = useCallback(async () => {
    const text = pairText.trim();
    if (!text || pairBusy) return;
    setPairBusy(true);
    setPairError(null);
    try {
      // B/F3 + UNIT B (R2): ceremonia de emparejamiento — la misma política
      // que el path del agente: decodificar+validar primero, mostrar huella
      // y advertencias de ligadura, exigir confirmación explícita, y solo
      // entonces emparejar. Sin confirmación no se escribe nada.
      // UNIT B: si el QR colisiona en nombre con otra identidad viva, se
      // presenta la desambiguación (Replace / Different person / Cancel)
      // en un modal propio; dismiss = cancel.
      const m = mRef.current;
      const outcome = await runPairingCeremony(text, {
        t: (key, opts) => t(key, opts ?? {}),
        listContacts: () => m.contacts(),
        // UNIT B (§10 Q10): nota "la identidad volvió" si la pk escaneada
        // fue retirada antes.
        findContactAny: async (pkHex) => {
          const row = await findContactRowAny(pkHex);
          return row ? { name: row.name, supersededBy: row.supersededBy } : null;
        },
        selfPkHex: async () => (await m.ensureIdentity()).pkHex,
        // R3: ceremonia de emparejamiento con diálogo FLAG_SECURE en la
        // propia ventana del Dialog (el flag de MainActivity no cubre
        // Dialog windows). Fallo del diálogo → fail closed: no emparejar.
        requestConfirm: (title, message) =>
          showSecureAlert({
            title,
            message,
            cancelLabel: t("common.cancel"),
            confirmLabel: t("nido.pairButton"),
            cancelable: true,
          }),
        chooseDisambiguation: (collision, newFingerprint, newName) =>
          new Promise<PairingDisambiguationChoice>((resolve) => {
            disambResolveRef.current = (c) => {
              setDisamb(null);
              setDisambName("");
              resolve(c);
            };
            setDisambName("");
            // Nombres vivos para validar el rename único en el modal.
            void m.contacts().then(
              (live) => {
                setDisamb({
                  collision,
                  newFingerprint,
                  newName,
                  liveNames: live.map((c) => c.name),
                });
              },
              () => {
                setDisamb({ collision, newFingerprint, newName, liveNames: [] });
              },
            );
          }),
        pairNow: (choice) =>
          m.pairWith(
            text,
            choice
              ? {
                  disambiguation: choice.choice,
                  newName: choice.newName,
                  replaceTargets: choice.replaceTargets,
                }
              : undefined,
          ),
      });
      if (outcome.status === "paired") {
        setPairText("");
        setNotice(t("nido.pairedNotice", { name: outcome.name }), "check");
        await loadContacts();
      } else {
        // "cancelled": el usuario decidió no emparejar — nada se escribió.
        setNotice(t("nido.pairCancelledNotice"));
      }
    } catch (e) {
      // CRYPTO-AUDIT-2026-10-11: clave de firma cambiada → aviso fuerte y
      // localizado (nada se guardó).
      const code = (e as { code?: unknown } | null)?.code;
      if (code === "NIDO_PAIR_KEY_CHANGED") {
        setPairError(t("nido.pairKeyChanged", { name: (e as { contactName?: string }).contactName ?? "" }));
      } else {
        setPairError(p2pErr(e));
      }
    } finally {
      setPairBusy(false);
    }
  }, [pairText, pairBusy, loadContacts, t]);

  const handleConnect = useCallback(
    async (alias: string) => {
      if (connecting) return;
      setConnecting(alias);
      setLinkError(null);
      try {
        const info = await mRef.current.connectPeer(alias);
        setNotice(t("nido.connectedNotice", { alias }), "check");
        setNearby((prev) => prev.filter((a) => a !== alias));
        await loadContacts();
      } catch (e) {
        setLinkError(p2pErr(e));
      } finally {
        setConnecting(null);
      }
    },
    [connecting, loadContacts, t],
  );

  /**
   * BUG-5-2026-10-06: conectar a un contacto paired probando las MACs
   * descubiertas. El pairing QR intercambia pk pero el discovery BT solo
   * da MACs; sin esto el usuario no sabe qué MAC tocar entre ~20.
   * Prueba cada nearby hasta que el handshake devuelva el pk esperado.
   */
  const handleConnectPaired = useCallback(
    async (pkHex: string, name: string): Promise<boolean> => {
      if (connecting) return false;
      const target = pkHex.toLowerCase();
      setConnecting(`paired:${target}`);
      setLinkError(null);
      try {
        // BRIAR-2026-10-06: rol de dial determinístico. Solo el lado con el
        // pkHex menor inicia la conexión; el otro solo escucha. Esto elimina
        // la colisión de dial simultáneo en la fuente (ambas tablets tocando
        // Connect al mismo tiempo creaba carreras de sockets RFCOMM).
        const shouldDial = await mRef.current.shouldDialPeer(target);
        if (!shouldDial) {
          // Soy el listener: primero espero a que el otro llame (evita el
          // choque de dos llamadas a la vez). DIAL-ROLE-2026-10-11: antes
          // aquí se terminaba y, si el otro no llamaba, tocar Conectar en
          // esta tablet no hacía nada. Ahora, si en unos segundos no llegó
          // su llamada, llamo yo (el desempate de llamadas simultáneas del
          // transporte cubre el caso de que ambos llamen a la vez).
          setNotice(t("nido.waitingForPeer", { name }));
          // Si mientras tanto hay un handshake a medias (el otro ya nos está
          // llamando), se sigue esperando hasta LISTENER_MAX_WAIT_MS: llamar
          // en ese momento provocaría el choque de dos llamadas por Bluetooth.
          const start = Date.now();
          let deadline = start + LISTENER_WAIT_MS;
          while (Date.now() < deadline) {
            await new Promise((r) => setTimeout(r, 500));
            let busy = false;
            try {
              busy = mRef.current.handshakeInProgress();
            } catch {
              busy = false;
            }
            if (busy) deadline = Math.max(deadline, Math.min(Date.now() + 2000, start + LISTENER_MAX_WAIT_MS));
            const live = mRef.current.connectedPeers().map((p) => p.toLowerCase());
            if (live.includes(target)) {
              reconnectManager.cancel(target);
              setNotice(t("nido.connectedNotice", { alias: name }), "check");
              await loadContacts();
              return true;
            }
          }
          setNotice(t("nido.dialingInstead", { name }));
        }
        const candidates = await (async () => {
          // BUG-6-2026-10-07: el barrido solo probaba MACs descubiertas, pero
          // la app nunca pide visibilidad Bluetooth, así que la tablet peer
          // jamás aparecía en "nearby" y el barrido probaba ~20 aparatos
          // ajenos sin llegar nunca a la receptora (silencio total en ella).
          // Las tablets sí están emparejadas a nivel OS, así que las MACs
          // emparejadas van PRIMERO (no requieren discovery) y las nearby
          // después, deduplicadas por MAC.
          //
          // BUG-6 Plan B (2026-10-07): las MACs conocidas de handshakes previos
          // van ANTES que las bonded. Si getBondedDevices() sale vacía/stale,
          // el barrido aún encuentra al peer por su MAC guardada.
          const knownFirst: string[] = [];
          try {
            const { getKnownMacs } = await import("../p2p/store");
            const known = await getKnownMacs();
            for (const mac of known.values()) knownFirst.push(mac);
          } catch {
            /* best-effort */
          }
          const bonded: string[] = [];
          try {
            const bondedMacs = await mRef.current.getBondedMacs();
            for (const m of bondedMacs) bonded.push(m);
          } catch {
            /* best-effort: seguir solo con nearby */
          }
          const seen = new Set<string>();
          // Wi-Fi local PRIMERO: si otro NIDO se anuncia en esta red, probarlo
          // cuesta segundos (TCP), frente al barrido Bluetooth. El handshake
          // verifica la identidad igual; si no es el contacto buscado, se
          // desconecta y se sigue con Bluetooth.
          const out: string[] = nearby.filter((a) => extractLanAddress(a) !== null);
          for (const m of knownFirst) {
            const up = m.toUpperCase();
            if (!seen.has(up)) { seen.add(up); out.push(up); }
          }
          for (const m of bonded) {
            const up = m.toUpperCase();
            if (!seen.has(up)) { seen.add(up); out.push(m); }
          }
          for (const alias of nearby) {
            if (extractLanAddress(alias) !== null) continue; // ya incluido arriba
            const mac = extractMac(alias)?.toUpperCase();
            if (mac && !seen.has(mac)) {
              seen.add(mac);
              out.push(alias);
            } else if (!mac) {
              out.push(alias);
            }
          }
          return out;
        })();
        // P2P-2026-10-06: jitter aleatorio 0-2s antes del barrido para evitar
        // choque simultáneo si ambas tablets tocan Connect al mismo tiempo.
        // El research mostró que el dial simultáneo crea condiciones de carrera
        // en los sockets que rompen el handshake.
        await new Promise((r) => setTimeout(r, Math.random() * 2000));
        let lastError: string = "";
        const attempt = async (alias: string): Promise<boolean> => {
          try {
            // P2P v4: decir a quién buscamos permite el saludo privado.
            const info = await mRef.current.connectPeer(alias, { targetPkHex: target });
            if (info.pkHex.toLowerCase() === target) {
              // AUTO-RECONNECT 2026-10-07: conexión exitosa, cancelar reintentos.
              reconnectManager.cancel(target);
              setNotice(t("nido.connectedNotice", { alias: name }), "check");
              setNearby((prev) => prev.filter((a) => a !== alias));
              await loadContacts();
              return true;
            }
            // Handshake OK pero es otro peer: desconectar y seguir con el siguiente.
            // BUG-5-2026-10-06: antes no se desconectaba, dejando conexiones basura abiertas.
            await mRef.current.disconnectPeer(info.pkHex).catch(() => {});
          } catch (e) {
            lastError = p2pErr(e);
            // Seguir con la siguiente MAC.
          }
          return false;
        };
        for (let i = 0; i < candidates.length; i++) {
          // P2P-2026-10-06: pausa entre intentos. El research mostró que el
          // socket anterior necesita ~500ms para cerrarse del todo antes de
          // intentar el siguiente, o el connect falla con "read failed".
          if (i > 0) {
            await new Promise((r) => setTimeout(r, 750));
          }
          if (await attempt(candidates[i])) return true;
        }
        // WIFI-UX-2026-10-11: el anuncio Wi-Fi del otro NIDO tarda unos
        // segundos en aparecer al abrir la pantalla. Antes, si el primer
        // toque llegaba antes (p. ej. con Bluetooth apagado), fallaba y había
        // que tocar Conectar otra vez. Ahora se espera un poco a que aparezca.
        const tried = new Set(candidates.map((c) => c.toUpperCase()));
        const lanDeadline = Date.now() + LAN_DISCOVERY_WAIT_MS;
        while (Date.now() < lanDeadline) {
          const fresh = nearbyRef.current.filter(
            (a) => extractLanAddress(a) !== null && !tried.has(a.toUpperCase()),
          );
          if (fresh.length === 0) {
            await new Promise((r) => setTimeout(r, 500));
            continue;
          }
          for (const alias of fresh) {
            tried.add(alias.toUpperCase());
            if (await attempt(alias)) return true;
          }
        }
        if (tried.size === 0) throw localizedP2PError(t("nido.noNearbyForPaired"));
        throw lastError
          ? new Error(lastError)
          : localizedP2PError(t("nido.pairedNotFound", { name }));
      } catch (e) {
        setLinkError(
          e instanceof Error && (e as { nidoLocalized?: boolean }).nidoLocalized
            ? e.message
            : p2pErr(e)
        );
        // FIX 2026-10-07: devolver false en vez de tragar el error.
        // El auto-reconnect necesita saber si falló para reintentar.
        return false;
      } finally {
        setConnecting(null);
      }
    },
    [connecting, loadContacts, nearby, t],
  );
  // Un contacto al alcance desmiente el aviso de antes: falló el Bluetooth y
  // entró por la Wi-Fi, y «No se pudo conectar» se quedaba con los dos conectados.
  useEffect(() => {
    if (online.size > 0) setLinkError(null);
  }, [online]);

  // AUTO-RECONNECT 2026-10-08: registrar el conector vigente en el manager.
  // Sin cleanup al desmontar: los reintentos sobreviven a la navegación.
  useEffect(() => {
    reconnectManager.setConnector(handleConnectPaired);
  }, [handleConnectPaired]);

  const copy = useCallback(
    async (value: string, label: string) => {
      // Blindaje 0.1.44: el código lleva tu nombre y tus claves públicas;
      // se copia marcado como sensible (fuera del historial del teclado).
      await copyPrivate(value);
      setNotice(t("nido.copiedNotice", { label }), "check");
    },
    [t],
  );

  const openChat = useCallback(
    (c: P2PContact) => {
      impact(ImpactFeedbackStyle.Light);
      setPeer(c);
      setNotice(null);
      setShowTimerPicker(false);
      setDisappearSec(0);
      // 0.1.47: el aviso de mensaje nuevo ya cumplió su función.
      import("../notify/notifications")
        .then(({ dismissIncomingP2P }) => dismissIncomingP2P())
        .catch(() => {});
      void mRef.current
        .getDisappearingTimer(c.pkHex)
        .then(setDisappearSec)
        .catch(() => {});
      void loadConversation(c.pkHex);
    },
    [loadConversation],
  );

  // 0.1.46: mensajes temporales e indicador v5. El refresco de la
  // conversación (cada 4 s, más abajo) también relee los dos.

  const timerLabel = useCallback(
    (sec: number) => (sec === 0 ? t("nido.disappearOff") : t(`nido.disappear_${sec}`)),
    [t],
  );

  const chooseTimer = useCallback(
    async (sec: number) => {
      if (!peer) return;
      try {
        await mRef.current.setDisappearingTimer(peer.pkHex, sec);
        setDisappearSec(sec);
        setShowTimerPicker(false);
        setNotice(t("nido.disappearSet", { value: timerLabel(sec) }));
      } catch (e) {
        setNotice(`${t("nido.errorLabel")}: ${p2pErr(e)}`);
      }
    },
    [peer, t, timerLabel],
  );

  /**
   * N6 §10: estados visibles por mensaje saliente. Exactamente cuatro,
   * cada uno con su palabra y su icono (OUT_STATUS_ICON). 'sent' usa un
   * icono NEUTRO (reloj) y NUNCA el check: significa "salió al stack
   * local, confirmación del otro NIDO pendiente". El PRIMER y ÚNICO check
   * inequívoco de éxito pertenece a 'delivered'.
   */
  const outStatusSuffix = useCallback(
    (item: P2PStoredMessage): string => {
      switch (item.status) {
        case "queued":
          return t("nido.queuedSuffix");
        case "sent":
          return t("nido.sentSuffix");
        case "delivered":
          return t("nido.deliveredSuffix");
        case "failed":
          return t("nido.failedSuffix");
        default:
          return "";
      }
    },
    [t],
  );

  const theirLang = useMemo(() => usualLang(messages.filter((m) => m.dir === "in").map((m) => m.text)), [messages]);
  const renderMessage = useCallback(({ item }: { item: P2PStoredMessage }) => {
    const out = item.dir === "out";
    // N6 §10: 'failed' lleva acción explícita de reintento. La etiqueta
    // distingue el caso dentro del horizonte ("Retry": mismo mensaje) del
    // caso más allá del horizonte ("Send again": envío nuevo con id fresco,
    // §7). La decisión autoritativa la toma retryOutboundMessage al pulsar.
    const showRetry = out && item.status === "failed";
    const beyondHorizon = showRetry && Date.now() - item.ts > DEDUP_RETENTION_DAYS * 86_400_000;
    // N6 §10: icono del estado saliente junto a su palabra (solo
    // 'delivered' lleva el check).
    const statusIcon = out && item.status in OUT_STATUS_ICON ? OUT_STATUS_ICON[item.status as OutStatus] : null;
    // Un punto de encuentro (meetingPoint.ts): la frase y un botón, en vez del enlace.
    const point = meetingPointIn(item.text);
    // DELETE-MSG 2026-10-07: long-press sobre la burbuja para borrar (solo local).
    return (
      <Pressable accessibilityRole="button"
        // Auditoría 2026-12-15 (MA6): la acción de borrar, con nombre, para
        // el lector de pantalla (antes era un botón sin acción al tocarlo).
        accessibilityActions={[{ name: "longpress", label: t("nido.deleteMessageTitle") }]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === "longpress") void handleDeleteMessage(item);
        }}
        accessibilityHint={t("nido.deleteMessageHint")}
        onLongPress={() => void handleDeleteMessage(item)}
        delayLongPress={500}
        style={[styles.bubble, out ? styles.bubbleOut : styles.bubbleIn]}
      >
        <Text style={[styles.bubbleText, out && styles.bubbleTextOut]}>
          {point ? point.note || point.name || formatDecimal(point.lat, point.lon) : item.text}
        </Text>
        {point && onOpenMap ? (
          <Pressable
            onPress={() => {
              impact(ImpactFeedbackStyle.Light);
              onOpenMap({ kind: "pin", name: point.name || t("mapScreen.share.point"), lat: point.lat, lon: point.lon });
            }}
            style={styles.mapAction}
            accessibilityRole="button"
            accessibilityLabel={t("mapScreen.share.open")}
          >
            <Text style={styles.retryActionText}>{t("mapScreen.share.open")}</Text>
          </Pressable>
        ) : null}
        {out || point ? null : <TranslateMessage text={item.text} usual={theirLang} styles={styles} />}
        <View style={styles.bubbleMetaRow}>
          <Text style={[styles.bubbleMeta, out && styles.bubbleMetaOut]}>
            {fmtTime(item.ts, displayLang(i18n.language))}
            {statusIcon ? " ·" : ""}
          </Text>
          {statusIcon ? (
            <NidoIcon name={statusIcon} size={12} color={kitColors(colors.id).textOnAccent} style={styles.bubbleMetaOut} />
          ) : null}
          <Text style={[styles.bubbleMeta, out && styles.bubbleMetaOut]}>
            {out ? outStatusSuffix(item) : ""}
            {item.ttlSec ? ` · ${t("nido.disappearBadge")}` : ""}
            {viaFriends[item.id] === "in" ? ` · ${t("nido.relay.viaFriends")}` : ""}
            {out && viaFriends[item.id] === "out" && item.status === "queued" ? ` · ${t("nido.relay.travelling")}` : ""}
          </Text>
        </View>
        {showRetry ? (
          <Pressable
            onPress={() => void handleRetry(item)}
            hitSlop={8}
            style={styles.retryAction}
            accessibilityRole="button"
            accessibilityLabel={t(beyondHorizon ? "nido.sendAgainAction" : "nido.retryAction")}
          >
            <Text style={styles.retryActionText}>
              {t(beyondHorizon ? "nido.sendAgainAction" : "nido.retryAction")}
            </Text>
          </Pressable>
        ) : null}
      </Pressable>
    );
  }, [t, outStatusSuffix, handleRetry, handleDeleteMessage, viaFriends, colors, onOpenMap, theirLang]);

  // ── F-2: recovery honesto de identidad P2P ─────────────────────────
  // Doble confirmación explícita con showSecureAlert (misma ceremonia que
  // el emparejamiento); solo entonces recoverP2PIdentityAfterKeyLoss(true).
  // No hay auto-regeneración en ningún otro camino.
  const handleIdentityRecovery = useCallback(async () => {
    if (recoveryBusy || !identityKeyLoss) return;
    try {
      const first = await showSecureAlert({
        title: t("p2pIdentityRecovery.confirmTitle"),
        message: t("p2pIdentityRecovery.confirmBody"),
        cancelLabel: t("p2pIdentityRecovery.cancel"),
        confirmLabel: t("common.continue"),
        cancelable: true,
      });
      if (!first) return;
      const second = await showSecureAlert({
        title: t("p2pIdentityRecovery.secondTitle"),
        message: t("p2pIdentityRecovery.secondBody"),
        cancelLabel: t("p2pIdentityRecovery.cancel"),
        confirmLabel: t("p2pIdentityRecovery.recoverButton"),
        danger: true,
        cancelable: true,
      });
      if (!second) return;
      setRecoveryBusy(true);
      const m = mRef.current;
      await m.recoverP2PIdentityAfterKeyLoss(true);
      setIdentityKeyLoss(null);
      setLinkError(null);
      const id = await m.ensureIdentity();
      setFingerprint(id.fingerprint);
      setMyCode(await m.myPairingCode());
      await loadContacts();
      setNotice(t("p2pIdentityRecovery.recovered"), "check");
      // El efecto del enlace ya falló con la identidad vieja: reactivarlo
      // con la identidad nueva.
      setLinkAttempt((a) => a + 1);
    } catch (e) {
      setLinkError(p2pErr(e));
    } finally {
      setRecoveryBusy(false);
    }
  }, [recoveryBusy, identityKeyLoss, loadContacts, t]);

  // ── F-2: la pérdida de identidad bloquea la UI hasta el recovery ──────
  // El usuario debe leer el copy honesto y decidir: nada se envía, nada se
  // empareja y nada se regenera hasta que confirma explícitamente (o cierra).
  if (identityKeyLoss) {
    const vm = buildP2PIdentityRecoveryViewModel(identityKeyLoss);
    return (
      renderIdentityKeyLoss({ styles, readingGutter, t, vm, onClose, handleIdentityRecovery, recoveryBusy, colors })
    );
  }

  // ── Vista de conversación ──────────────────────────────────────────
  if (peer) {
    const isOnline = online.has(peer.pkHex.toLowerCase());
    return (
      renderConversation({ styles, keyboardHeight, readingGutter, setPeer, t, isOnline, colors, peer, sessionV5, v5Warning, chainAlert, pqStatus, setShowTimerPicker, timerLabel, disappearSec, panicSlot, showTimerPicker, chooseTimer, notice, setNotice, contacts, handleVerifyContact, listRef, messages, renderMessage, draft, setDraft, handleSend, sending })
    );
  }

  // ── Vista principal con pestañas ───────────────────────────────────
  return (
    <View style={[styles.container, { paddingHorizontal: readingGutter }]}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.screenTitle}>NIDO</Text>
        {linkError ? null : (
          <View>
            <StatusPill
              label={linking ? t("nido.linkActive") : t("nido.linkStopped")}
              tone={linking ? "ok" : "neutral"}
              icon="link"
            />
          </View>
        )}
        {panicSlot}
      </View>
      {linkError ? (
        <View style={styles.linkBar}>
          <View style={styles.linkErrorRow}>
            <NidoIcon name="warning" size={13} />
            <Text style={styles.linkStatus}>{linkError}</Text>
          </View>
        </View>
      ) : null}
      {batteryHint ? (
        <View style={styles.batteryHint}>
          <Text style={styles.batteryHintTitle}>{t("nido.batteryHintTitle")}</Text>
          <Text style={styles.batteryHintBody}>{t("nido.batteryHintBody")}</Text>
          <View style={styles.batteryHintRow}>
            <Pressable
              style={styles.batteryHintButton}
              onPress={() => {
                impact(ImpactFeedbackStyle.Light);
                openAndExpectReturn(() => {
                  if (!openBatterySettings()) throw new Error("no battery settings screen");
                }).catch(() => setNotice(t("nido.batteryHintManual")));
              }}
              accessibilityRole="button"
              accessibilityLabel={t("nido.batteryHintAllow")}
            >
              <Text style={styles.batteryHintButtonText}>{t("nido.batteryHintAllow")}</Text>
            </Pressable>
            <Pressable
              style={styles.batteryHintLater}
              onPress={() => {
                setBatteryHint(false);
                dismissBatteryHint().catch(() => {});
              }}
              accessibilityRole="button"
              accessibilityLabel={t("nido.batteryHintLater")}
            >
              <Text style={styles.batteryHintLaterText}>{t("nido.batteryHintLater")}</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
      {notice ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={notice.text}
          onPress={() => setNotice(null)}
          style={styles.noticeRow}
        >
          {notice.icon ? <NidoIcon name={notice.icon} size={14} color={colors.text.primary} /> : null}
          <Text style={styles.notice}>{notice.text}</Text>
        </Pressable>
      ) : null}
      {/* FIX 2026-10-09 (SEC-REVOCATION-FAILCLOSED): banner de recuperación
          cuando el almacenamiento de revocaciones está corrupto. P2P permanece
          bloqueado hasta recuperación explícita del propietario. */}
      {!revocationStoreHealthy ? (
        <View style={styles.revocationAlert}>
          <Text style={styles.revocationAlertTitle}>
            {t("nido.revocationStoreCorruptTitle")}
          </Text>
          <Text style={styles.revocationAlertBody}>
            {t("nido.revocationStoreCorruptBody")}
          </Text>
          <Pressable
            style={styles.revocationAlertButton}
            onPress={handleRevocationStoreRecovery}
            disabled={revocationRecovering}
            accessibilityRole="button"
            accessibilityLabel={t("nido.revocationRecoveryConfirm")}
          >
            <Text style={styles.revocationAlertButtonText}>
              {revocationRecovering
                ? t("nido.revocationRecovering")
                : t("nido.revocationRecoveryConfirm")}
            </Text>
          </Pressable>
        </View>
      ) : null}

      {/* 0.1.89: la fila vive en NidoTabBar: allí ninguna etiqueta
          se parte en dos líneas (la de «Negociaciones» se partía en
          el aparato del dueño con las columnas iguales de antes). */}
      <NidoTabBar
        tabs={[
          { key: "chats", label: t("nido.tabChats") },
          { key: "contactos", label: t("nido.tabContacts") },
          { key: "enlace", label: t("nido.tabLink") },
          { key: "negociaciones", label: t("nido.tabNegotiations") },
          // 0.1.56: envío y recepción ya conectados (packShareApp), así
          // que la pestaña Packs vuelve a verse.
          { key: "packs", label: t("nido.tabPacks") },
        ]}
        activeKey={tab}
        onSelect={(key) => setTab(key as Tab)}
      />

      {/* Cierre Play (tanda 2): puerta de términos del relevo (política de
          contenido entre usuarios). Hasta aceptarla no se enseña ninguna
          función del relevo: ni emparejar, ni conectar, ni enviar. */}
      {termsAccepted === false && (
        <ScrollView contentContainerStyle={styles.body}>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{t("nido.termsTitle")}</Text>
            <Text style={styles.paragraph}>{t("nido.termsBody")}</Text>
            <Pressable
              onPress={async () => {
                try {
                  await setP2pTermsAccepted(true);
                  setTermsAcceptedState(true);
                } catch {
                  setNotice(t("nido.termsSaveFailed"));
                }
              }}
              style={styles.primaryBtn}
              accessibilityRole="button"
              accessibilityLabel={t("nido.termsAccept")}
            >
              <Text style={styles.primaryBtnText}>{t("nido.termsAccept")}</Text>
            </Pressable>
          </View>
        </ScrollView>
      )}

      {/* U2: tareas remotas pendientes de decisión, visibles en cualquier pestaña. */}
      {termsAccepted === true && <RemoteTasksCard onNotice={setNotice} />}

      {termsAccepted === true && tab === "chats" && (
        renderChatsTab({ styles, contacts, t, openChat, online, colors })
      )}

      {termsAccepted === true && tab === "contactos" && (
        renderContactsTab({ styles, t, myCode, identityError, bootstrapIdentity, fingerprint, copy, pairText, setPairText, setPairError, colors, pairError, handlePair, pairBusy, contacts, revokedPks, online, connecting, v4Pks, handleConnectPaired, handleVerifyContact, loadContacts, setNotice, mRef, setRevokedPks, p2pErr, reportedPks, i18n, setReportedPks })
      )}

      {termsAccepted === true && tab === "enlace" && (
        renderLinkTab({ styles, t, serverStatus, nearby, handleConnect, connecting, colors })
      )}

      {termsAccepted === true && tab === "negociaciones" && <NegotiationsTab />}
      {termsAccepted === true && tab === "packs" && (
        <PacksTab
          // 0.1.55: solo contactos conectados ahora (un pack se envía por
          // la sesión viva) y nunca revocados.
          peers={contacts
            .filter((c) => online.has(c.pkHex.toLowerCase()) && !revokedPks.has(c.pkHex.toLowerCase()))
            .map((c) => ({ pkHex: c.pkHex, name: c.name }))}
          getPeerName={(pkHex) => {
            const contact = contacts.find((c) => c.pkHex.toLowerCase() === pkHex.toLowerCase());
            return contact?.name ?? pkHex.slice(0, 8);
          }}
        />
      )}

      {/* UNIT B (R2): desambiguación de emparejamiento — Replace /
          Different person / Cancel. Dismiss (backdrop, X, botón atrás) =
          cancel: nada se escribe. */}
      <Modal
        visible={disamb !== null}
        transparent
        animationType="fade"
        onRequestClose={() => disambResolveRef.current?.({ choice: "cancel" })}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => disambResolveRef.current?.({ choice: "cancel" })}
          accessibilityRole="button"
          accessibilityLabel={t("common.cancel")}
        >
          <Pressable accessibilityRole="button" style={styles.modalCard} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.modalTitle}>{t("nido.pairDisambiguationTitle")}</Text>
            {disamb ? (
              <>
                <Text style={styles.paragraph}>
                  {t("nido.pairDisambiguationBody", {
                    name: disamb.newName,
                    fingerprint: disamb.newFingerprint,
                  })}
                </Text>
                {disamb.collision.map((c) => (
                  <Text key={c.pkHex} style={styles.monoLine} selectable>
                    {c.name} · {c.fingerprint}
                  </Text>
                ))}
                {/* Replace: confirmación destructiva explícita. */}
                <Pressable
                  style={[styles.primaryBtn, styles.dangerBtn]}
                  accessibilityRole="button"
                  accessibilityLabel={t("nido.pairReplaceAction")}
                  onPress={() => {
                    void showSecureAlert({
                      title: t("nido.pairReplaceConfirmTitle"),
                      message: t("nido.pairReplaceConfirmMessage"),
                      cancelLabel: t("common.cancel"),
                      confirmLabel: t("nido.pairReplaceAction"),
                      cancelable: true,
                    }).then((ok) => {
                      if (ok) disambResolveRef.current?.({ choice: "replace" });
                    });
                  }}
                >
                  <Text style={[styles.primaryBtnText, styles.dangerBtnText]}>{t("nido.pairReplaceAction")}</Text>
                </Pressable>
                {/* Different person: exige rename único antes de confirmar. */}
                <Text style={styles.modalLabel}>{t("nido.pairNewNameLabel")}</Text>
                <TextInput
                  style={styles.input}
                  value={disambName}
                  onChangeText={setDisambName}
                  placeholder={t("nido.pairNewNamePlaceholder")}
                  placeholderTextColor={colors.text.muted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  maxLength={40}
                />
                {(() => {
                  const trimmed = disambName.trim();
                  const taken =
                    trimmed.length > 0 &&
                    disamb.liveNames.some(
                      (n) =>
                        n.trim().toLowerCase().normalize("NFC") ===
                        trimmed.toLowerCase().normalize("NFC"),
                    );
                  const okName = trimmed.length > 0 && !taken;
                  return (
                    <>
                      {taken ? (
                        <Text style={styles.error}>
                          {t("nido.pairNameTaken", { name: trimmed })}
                        </Text>
                      ) : null}
                      <Pressable
                        style={[styles.secondaryBtn, !okName && styles.btnDisabled]}
                        disabled={!okName}
            accessibilityRole="button"
            accessibilityLabel={t("nido.pairDifferentPersonAction")}
                        onPress={() =>
                          disambResolveRef.current?.({
                            choice: "different_person",
                            newName: trimmed,
                          })
                        }
                      >
                        <Text style={styles.secondaryBtnText}>
                          {t("nido.pairDifferentPersonAction")}
                        </Text>
                      </Pressable>
                    </>
                  );
                })()}
                <Pressable
                  style={styles.modalCancelBtn}
                  onPress={() => disambResolveRef.current?.({ choice: "cancel" })}
                  accessibilityRole="button"
                  accessibilityLabel={t("common.cancel")}
                >
                  <Text style={styles.modalCancelText}>{t("common.cancel")}</Text>
                </Pressable>
              </>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

