/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * NegotiationsTab — UI para negociaciones NIDO↔NIDO en producción.
 *
 * Se suscribe a negotiationService y renderiza NegotiationCard para
 * propuestas entrantes. Es el wiring real que faltaba: antes
 * NegotiationCard tenía cero callers.
 */

import { proposeFailureKey, taskFailureKey } from "./negotiationFailure";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Modal } from "react-native";
import { Alert } from "./kit/alert";
import { PrivateTextInput as TextInput } from "./components/PrivateTextInput";
import { useTranslation } from "react-i18next";
import { useTheme } from "./theme";
import { kitColors } from "./kit/colors";
import type { Colors } from "./theme/colors";
import { calmSpacing } from "./theme/calm";
import { NidoIcon } from "./components/icons/NidoIcon";
import { EmptyState } from "./components/calm/EmptyState";
import { NegotiationCard } from "./components/calm/NegotiationCard";
import { TaskApprovalCard } from "./components/calm/TaskApprovalCard";
import {
  negotiationService,
  type NegotiationSession,
  type NegotiationEvent,
} from "../p2p/negotiationService";
import type { ShownRequest } from "../agent/delegation/approvalGate";
import type { TaskScope } from "../p2p/taskProtocol";
import { displayLang, formatDateTime } from "../utils/safeFormat";
import { TASK_LIMITS } from "../p2p/taskProtocol";
import { userFacingError } from "./userFacingError";
import { fontFamilies } from "./theme/typography";
import { READING_MAX_DP } from "./theme/layout";
import type { Typography } from "./theme/typography";
import { scaledFont } from "./theme/scaledFont";
import { SPARE } from "./kit/theme";

interface P2PContact {
  pkHex: string;
  name: string;
}

export function NegotiationsTab() {
  const { colors, typography } = useTheme();
  const kc = kitColors(colors.id);
  const styles = useMemo(() => getStyles(colors, typography), [colors, typography]);
  const { t, i18n } = useTranslation();
  const [sessions, setSessions] = useState<NegotiationSession[]>(() =>
    negotiationService.listSessions()
  );
  const [processingId, setProcessingId] = useState<string | null>(null);
  // NEGOTIATION-INIT 2026-10-07: UI para proponer.
  const [showPropose, setShowPropose] = useState(false);
  const [contacts, setContacts] = useState<P2PContact[]>([]);
  const [selectedPk, setSelectedPk] = useState<string>("");
  const [description, setDescription] = useState("");
  // TESTFIX-2026-10-08 (Fix 7): tareas delegadas.
  const [proposeBusy, setProposeBusy] = useState(false);
  const [proposeError, setProposeError] = useState<string | null>(null);
  const [taskApprovals, setTaskApprovals] = useState<
    { requestId: string; shown: ShownRequest; peerName: string }[]
  >([]);
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [taskPeerPk, setTaskPeerPk] = useState("");
  const [taskNegotiationId, setTaskNegotiationId] = useState("");
  const [taskDescription, setTaskDescription] = useState("");
  const [taskScope, setTaskScope] = useState<TaskScope>("task:answer");
  const [taskBusy, setTaskBusy] = useState(false);
  const [taskError, setTaskError] = useState<string | null>(null);
  const [taskResult, setTaskResult] = useState<string | null>(null);

  const refresh = useCallback(() => {
    setSessions(negotiationService.listSessions());
  }, []);

  // M-U1 FIX 2026-10-07: mapa pkHex -> nombre para mostrar nombres en vez de hex.
  const [contactNames, setContactNames] = useState<Map<string, string>>(new Map());

  useEffect(() => {
    const unsubscribe = negotiationService.subscribe((event: NegotiationEvent) => {
      // Cualquier evento refresca la lista
      refresh();
    });
    // Cargar nombres de contactos para resolución pkHex -> nombre.
    (async () => {
      try {
        const { listContacts } = await import("../p2p/store");
        const list = await listContacts();
        const map = new Map<string, string>();
        for (const c of list) {
          map.set(c.pkHex.toLowerCase(), c.name);
          // También indexar por signing key por si acaso.
          if ((c as any).sigPkHex) map.set((c as any).sigPkHex.toLowerCase(), c.name);
        }
        setContactNames(map);
      } catch { /* best-effort */ }
    })();
    // Limpieza periódica de sesiones terminales
    const interval = setInterval(() => {
      negotiationService.pruneTerminal();
      refresh();
    }, 60000);
    // TESTFIX-2026-10-08 (Fix 7): suscripción a tareas delegadas.
    let unsubDelegation: (() => void) | undefined;
    (async () => {
      try {
        const { delegationService } = await import("../agent/delegation/delegationService");
        const { isFeatureEnabled } = await import("../config/featureFlags");
        if (!isFeatureEnabled("delegation.enabled")) return;
        // FIX 2026-10-08: restaurar el último resultado si la pantalla se
        // desmontó (el singleton lo conserva).
        const last = delegationService.getLastTaskResult();
        if (last) setTaskResult(last.text);
        unsubDelegation = delegationService.subscribe((event) => {
          if (event.type === "approval-pending") {
            setTaskApprovals((prev) =>
              prev.some((a) => a.requestId === event.requestId)
                ? prev
                : [...prev, { requestId: event.requestId, shown: event.shown, peerName: event.peerName }]
            );
          } else if (event.type === "approval-resolved") {
            setTaskApprovals((prev) => prev.filter((a) => a.requestId !== event.requestId));
          } else if (event.type === "task-result") {
            setTaskResult(
              event.ok
                ? String(event.result ?? "")
                : `Error: ${event.error?.code ?? "unknown"}`
            );
          }
        });
      } catch {
        /* delegación no disponible */
      }
    })();
    return () => {
      unsubscribe();
      clearInterval(interval);
      unsubDelegation?.();
    };
  }, [refresh]);

  const handleAccept = useCallback(
    async (session: NegotiationSession) => {
      setProcessingId(session.negotiationId);
      try {
        // Modelo fail-closed: el estado visible solo cambia si el transporte
        // acepta el ACCEPT firmado. Si falla, la sesión guarda pendingSend y
        // la UI muestra "No enviado / Reintentar" (evento send_failed).
        await negotiationService.acceptSession(session.negotiationId);
      } finally {
        setProcessingId(null);
        refresh();
      }
    },
    [refresh]
  );

  const handleDecline = useCallback(
    async (session: NegotiationSession) => {
      setProcessingId(session.negotiationId);
      try {
        await negotiationService.declineSession(session.negotiationId);
      } finally {
        setProcessingId(null);
        refresh();
      }
    },
    [refresh]
  );

  const handleCounter = useCallback(
    async (session: NegotiationSession, modifiedScopes: string[]) => {
      setProcessingId(session.negotiationId);
      try {
        await negotiationService.counterSession(session.negotiationId, modifiedScopes);
      } finally {
        setProcessingId(null);
        refresh();
      }
    },
    [refresh]
  );

  const handleRetry = useCallback(
    async (session: NegotiationSession) => {
      setProcessingId(session.negotiationId);
      try {
        // Reintenta con los mismos bytes firmados (mismo nonce): el peer
        // descarta duplicados por su protección anti-replay.
        await negotiationService.retrySend(session.negotiationId);
      } finally {
        setProcessingId(null);
        refresh();
      }
    },
    [refresh]
  );

  const activeSessions = sessions.filter(
    (s) => s.state === "PROPOSED" || s.state === "COUNTERED"
  );
  // TESTFIX-2026-10-08: las aceptadas cuentan como contenido — si no,
  // el early return de "vacío" ocultaba la sección de colaboraciones
  // activas justo cuando solo quedaban aceptadas (caso físico real).
  const acceptedSessions = sessions.filter((s) => s.state === "ACCEPTED");

  // DELETE-NEGOTIATIONS 2026-10-10: borrar una negociación de la lista
  // cuando el usuario decida. Local: no avisa al otro lado.
  const handleDelete = useCallback(
    (session: NegotiationSession) => {
      Alert.alert(
        t("negotiations.deleteTitle"),
        t("negotiations.deleteBody"),
        [
          { text: t("common.cancel"), style: "cancel" },
          {
            text: t("negotiations.deleteConfirm"),
            style: "destructive",
            onPress: () => {
              const ok = negotiationService.deleteSession(session.negotiationId);
              if (!ok) Alert.alert(t("negotiations.deleteBusy"));
              refresh();
            },
          },
        ],
      );
    },
    [refresh, t],
  );

  const renderDelete = (session: NegotiationSession) => (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={t("negotiations.deleteButton")}
      style={styles.deleteButton}
      onPress={() => handleDelete(session)}
    >
      <Text style={styles.deleteButtonText}>{t("negotiations.deleteButton")}</Text>
    </TouchableOpacity>
  );

  const openPropose = useCallback(async () => {
    setProposeError(null);
    setDescription("");
    setSelectedPk("");
    try {
      const { listContacts } = await import("../p2p/store");
      const list = await listContacts();
      setContacts(list.map((c: any) => ({ pkHex: c.pkHex, name: c.name })));
    } catch (e) {
      // FIX 2026-10-09 (UI-AUDIT/F4): error visible en vez de lista vacía silenciosa.
      setContacts([]);
      setProposeError(userFacingError(t, e, i18n.language));
    }
    setShowPropose(true);
  }, [t, i18n]);

  const handlePropose = useCallback(async () => {
    if (!selectedPk || !description.trim()) {
      setProposeError(t("negotiations.selectContactAndDescribe"));
      return;
    }
    setProposeBusy(true);
    setProposeError(null);
    try {
      const result = await negotiationService.proposeTo(selectedPk, description.trim());
      if (!result.sent) {
        // M-U3 FIX: mensaje claro si el peer está offline, no "send_failed" críptico.
        // T-13 (M-23): si la causa es la huella sin comparar, se dice eso,
        // con el paso que falta, no un fallo genérico.
        // Auditoría 2026-12-15 (MA4): nunca un código interno en pantalla.
        setProposeError(t(proposeFailureKey(result.reason)));
        return;
      }
      setShowPropose(false);
      refresh();
    } finally {
      setProposeBusy(false);
    }
  }, [selectedPk, description, refresh, t]);

  // TESTFIX-2026-10-08 (Fix 7): handlers de tareas delegadas.
  const openTaskModal = useCallback((peerPkHex: string, negotiationId: string) => {
    setTaskPeerPk(peerPkHex);
    setTaskNegotiationId(negotiationId);
    setTaskDescription("");
    setTaskScope("task:answer");
    setTaskError(null);
    setTaskResult(null);
    setShowTaskModal(true);
  }, []);

  const handleRequestTask = useCallback(async () => {
    if (!taskDescription.trim()) {
      setTaskError(t("tasks.taskDescriptionLabel"));
      return;
    }
    setTaskBusy(true);
    setTaskError(null);
    try {
      const { delegationService } = await import("../agent/delegation/delegationService");
      const result = await delegationService.requestTask({
        peerPkHex: taskPeerPk,
        negotiationId: taskNegotiationId,
        description: taskDescription.trim(),
        scope: taskScope,
      });
      if (!result.ok) {
        setTaskError(t(taskFailureKey(result.reason)));
        return;
      }
      setTaskResult(t("tasks.taskSent"));
      // FIX 2026-10-08: cerrar el modal al enviar exitosamente.
      setShowTaskModal(false);
      setTaskDescription("");
    } finally {
      setTaskBusy(false);
    }
  }, [taskPeerPk, taskNegotiationId, taskDescription, taskScope, t]);

  const handleTaskAllow = useCallback(async (requestId: string) => {
    const { delegationService } = await import("../agent/delegation/delegationService");
    await delegationService.approveTask(requestId);
  }, []);

  const handleTaskDeny = useCallback(async (requestId: string) => {
    const { delegationService } = await import("../agent/delegation/delegationService");
    await delegationService.denyTask(requestId);
  }, []);

  if (activeSessions.length === 0 && acceptedSessions.length === 0 && !showPropose) {
    return (
      <View style={[styles.container, styles.emptyBox]}>
        <EmptyState
          title={t("negotiations.emptyTitle")}
          description={t("negotiations.emptyDescription")}
          mascotRole="connection"
        />
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("negotiations.proposeButton")} style={styles.proposeButton} onPress={openPropose}>
          <Text style={styles.proposeButtonText}>{t("negotiations.proposeButton")}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.list}>
      {activeSessions.map((session) =>
        // OUTGOING-2026-10-08: nuestras propias propuestas se muestran como
        // "enviada, esperando respuesta" — nunca como entrante con
        // Accept/Decline (bug: se veía igual en ambas tablets).
        negotiationService.isOutgoing(session) ? (
          <View key={session.negotiationId} style={styles.outgoingCard}>
            <Text accessibilityRole="header" style={styles.outgoingTitle}>
              {t("negotiations.outgoingTitle", {
                peer:
                  contactNames.get(session.peerPkHex.toLowerCase()) ??
                  session.peerPkHex.slice(0, 8),
              })}
            </Text>
            <Text style={styles.outgoingDesc} numberOfLines={3}>
              {session.proposal.taskDescription}
            </Text>
            <Text style={styles.outgoingStatus}>
              {session.sending
                ? t("negotiations.outgoingSending")
                : t("negotiations.outgoingWaiting")}
            </Text>
            {renderDelete(session)}
          </View>
        ) : (
          <View key={session.negotiationId}>
          <NegotiationCard
            proposal={session.proposal}
            peerName={contactNames.get(session.peerPkHex.toLowerCase()) ?? session.peerPkHex.slice(0, 8)}
            peerPkShort={session.peerPkHex.slice(0, 16)}
            onAccept={() => handleAccept(session)}
            onDecline={() => handleDecline(session)}
            onCounter={(scopes) => handleCounter(session, scopes)}
            onRetry={() => handleRetry(session)}
            pendingSend={
              session.pendingSend
                ? { action: session.pendingSend.action, attempts: session.pendingSend.attempts }
                : null
            }
            processing={processingId === session.negotiationId}
          />
          {renderDelete(session)}
          </View>
        )
      )}
      {/* TESTFIX-2026-10-08: colaboraciones activas. Evidencia física:
          al aceptar, la sesión "desaparecía" de ambas tablets — solo había
          un volcado crudo del estado ("ACCEPTED: ..."). Ahora las sesiones
          aceptadas tienen sección propia con peer, descripción y fecha. */}
      {acceptedSessions.length > 0 && (
        <View style={styles.activeSection}>
          <Text accessibilityRole="header" style={styles.activeTitle}>{t("negotiations.activeTitle")}</Text>
          {acceptedSessions.map((session) => {
              const peerName =
                contactNames.get(session.peerPkHex.toLowerCase()) ??
                session.peerPkHex.slice(0, 8);
              const dateStr = formatDateTime(session.updatedAt, displayLang(i18n.resolvedLanguage ?? i18n.language));
              return (
                <View key={session.negotiationId} style={styles.activeCard}>
                  <View style={styles.activePeerRow}>
                    <NidoIcon name="check" size={14} color={kc.accentText} />
                    <Text style={styles.activePeer}>{peerName}</Text>
                  </View>
                  <Text style={styles.activeDesc} numberOfLines={3}>
                    {session.proposal.taskDescription}
                  </Text>
                  <Text style={styles.activeDate}>
                    {t("negotiations.acceptedOn", { date: dateStr })}
                  </Text>
                  {/* TESTFIX-2026-10-08 (Fix 7): pedir tarea delegada. */}
                  <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("tasks.requestTask")}
                    style={styles.taskRequestButton}
                    onPress={() => openTaskModal(session.peerPkHex, session.negotiationId)}
                  >
                    <Text style={styles.taskRequestButtonText}>
                      {t("tasks.requestTask")}
                    </Text>
                  </TouchableOpacity>
                  {renderDelete(session)}
                </View>
              );
            })}
        </View>
      )}
      {/* Sesiones en estado terminal (declinadas/expiradas, para visibilidad) */}
      {sessions
        .filter((s) => s.state === "DECLINED" || s.state === "EXPIRED")
        .slice(0, 5)
        .map((session) => (
          <View key={session.negotiationId} style={styles.terminalCard}>
            <Text style={styles.terminalText}>
              {session.state}: {session.proposal.taskDescription.slice(0, 50)}
            </Text>
            {renderDelete(session)}
          </View>
        ))}
      {/* TESTFIX-2026-10-08 (Fix 7): aprobaciones de tareas pendientes. */}
      {taskApprovals.map((a) => (
        <TaskApprovalCard
          key={a.requestId}
          request={{
            taskId: a.shown.taskId,
            peerName: a.peerName,
            peerPkShort: a.shown.peerPkShort,
            description: a.shown.description,
            scopes: a.shown.scopes,
            expiresAt: a.shown.expiresAt,
            document: a.shown.document,
          }}
          onAllow={() => handleTaskAllow(a.requestId)}
          onDeny={() => handleTaskDeny(a.requestId)}
        />
      ))}
      {taskResult && (
        <View style={styles.taskResultCard}>
          <Text style={styles.taskResultText}>{taskResult}</Text>
        </View>
      )}
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("negotiations.proposeButton")} style={styles.proposeButton} onPress={openPropose}>
        <Text style={styles.proposeButtonText}>{t("negotiations.proposeButton")}</Text>
      </TouchableOpacity>

      <Modal visible={showPropose} transparent animationType="slide" onRequestClose={() => setShowPropose(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text accessibilityRole="header" style={styles.modalTitle}>{t("negotiations.proposeButton").replace("+ ", "")}</Text>
            <Text style={styles.modalLabel}>{t("negotiations.contactLabel")}</Text>
            {contacts.map((c) => (
              <TouchableOpacity accessibilityRole="button"
                accessibilityState={{ selected: selectedPk === c.pkHex }}
                key={c.pkHex}
                style={[
                  styles.contactOption,
                  selectedPk === c.pkHex && styles.contactSelected,
                ]}
                onPress={() => setSelectedPk(c.pkHex)}
              >
                <Text style={styles.contactName}>{c.name}</Text>
              </TouchableOpacity>
            ))}
            <Text style={styles.modalLabel}>{t("negotiations.proposalLabel")}</Text>
            <TextInput
              style={styles.modalInput}
              value={description}
              maxLength={TASK_LIMITS.descriptionMaxChars}
              onChangeText={setDescription}
              placeholder={t("negotiations.proposePlaceholder")}
              multiline
            />
            {proposeError && <Text style={styles.modalError}>{proposeError}</Text>}
            <View style={styles.modalButtons}>
              <TouchableOpacity accessibilityRole="button"
                style={styles.modalCancel}
                onPress={() => setShowPropose(false)}
              >
                <Text style={styles.modalCancelText}>{t("common.cancel")}</Text>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button"
                style={styles.modalSend}
                onPress={handlePropose}
                disabled={proposeBusy}
              >
                <Text style={styles.proposeButtonText}>
                  {proposeBusy ? t("negotiations.outgoingSending") : t("common.send")}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* TESTFIX-2026-10-08 (Fix 7): modal para pedir tarea delegada. */}
      <Modal visible={showTaskModal} transparent animationType="slide" onRequestClose={() => setShowTaskModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text accessibilityRole="header" style={styles.modalTitle}>{t("tasks.requestTask")}</Text>
            <Text style={styles.modalLabel}>{t("tasks.taskDescriptionLabel")}</Text>
            <TextInput
              style={styles.modalInput}
              value={taskDescription}
              maxLength={TASK_LIMITS.descriptionMaxChars}
              onChangeText={setTaskDescription}
              placeholder={t("tasks.taskDescriptionPlaceholder")}
              multiline
            />
            <Text style={styles.modalLabel}>{t("tasks.taskScopeLabel")}</Text>
            {(["task:answer", "task:summarize", "task:remember"] as TaskScope[]).map(
              (s) => (
                <TouchableOpacity accessibilityRole="button"
                  accessibilityState={{ selected: taskScope === s }}
                  key={s}
                  style={[
                    styles.contactOption,
                    taskScope === s && styles.contactSelected,
                  ]}
                  onPress={() => setTaskScope(s)}
                >
                  <Text style={styles.contactName}>{t(`tasks.scope.${s}`, s)}</Text>
                </TouchableOpacity>
              )
            )}
            {taskError && <Text style={styles.modalError}>{taskError}</Text>}
            <View style={styles.modalButtons}>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("tasks.taskCancel")}
                style={styles.modalCancel}
                onPress={() => setShowTaskModal(false)}
              >
                <Text style={styles.modalCancelText}>{t("tasks.taskCancel")}</Text>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button"
                style={styles.modalSend}
                onPress={handleRequestTask}
                disabled={taskBusy}
              >
                <Text style={styles.proposeButtonText}>
                  {taskBusy ? t("negotiations.outgoingSending") : t("tasks.taskSend")}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const getStyles = (colors: Colors, typography: Typography) => {
  const k = kitColors(colors.id);
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.bg.black,
    },
    emptyBox: { paddingHorizontal: calmSpacing.comfortable },
    list: {
      padding: calmSpacing.comfortable,
      gap: calmSpacing.comfortable,
    },
    terminalCard: {
      backgroundColor: colors.bg.card,
      borderRadius: 8,
      padding: calmSpacing.cozy,
      opacity: 0.7,
    },
    terminalText: {
      color: colors.text.secondary,
      fontFamily: fontFamilies.sans,
      fontSize: scaledFont(typography, 13),
    },
    deleteButton: {
      alignSelf: "flex-end",
      paddingVertical: 6,
      paddingHorizontal: 10,
      marginTop: 4,
    },
    deleteButtonText: {
      color: k.dangerText,
      fontFamily: fontFamilies.sans,
      fontSize: scaledFont(typography, 13),
      fontWeight: "600",
      ...SPARE,
    },
    outgoingCard: {
      backgroundColor: colors.bg.card,
      borderRadius: 8,
      padding: calmSpacing.cozy,
      borderLeftWidth: 3,
      borderLeftColor: k.accentText,
    },
    outgoingTitle: {
      color: colors.text.primary,
      fontWeight: "600",
      fontFamily: fontFamilies.sans,
      fontSize: scaledFont(typography, 14),
      marginBottom: 4,
    },
    outgoingDesc: {
      color: colors.text.secondary,
      fontFamily: fontFamilies.sans,
      fontSize: scaledFont(typography, 13),
      marginBottom: 6,
    },
    outgoingStatus: {
      color: colors.text.muted,
      fontFamily: fontFamilies.sans,
      fontSize: scaledFont(typography, 12),
      fontStyle: "italic",
    },
    // TESTFIX-2026-10-08: estilos de colaboraciones activas.
    activeSection: {
      gap: 8,
    },
    activeTitle: {
      color: colors.text.primary,
      fontWeight: "700",
      fontFamily: fontFamilies.sans,
      fontSize: scaledFont(typography, 14),
    },
    activeCard: {
      backgroundColor: colors.bg.card,
      borderRadius: 8,
      padding: calmSpacing.cozy,
      borderLeftWidth: 3,
      borderLeftColor: k.accentText,
    },
    activePeerRow: { flexDirection: "row", alignItems: "center", gap: 6 },
    activePeer: {
      color: colors.text.primary,
      fontWeight: "600",
      fontFamily: fontFamilies.sans,
      fontSize: scaledFont(typography, 14),
      marginBottom: 4,
      ...SPARE,
    },
    activeDesc: {
      color: colors.text.secondary,
      fontFamily: fontFamilies.sans,
      fontSize: scaledFont(typography, 13),
      marginBottom: 6,
    },
    activeDate: {
      color: colors.text.muted,
      fontFamily: fontFamilies.sans,
      fontSize: scaledFont(typography, 12),
    },
    // TESTFIX-2026-10-08 (Fix 7): estilos de tareas delegadas.
    taskRequestButton: {
      backgroundColor: k.accent,
      borderRadius: 9999,
      padding: 10,
      alignItems: "center",
      marginTop: 8,
      minHeight: 48,
      justifyContent: "center",
    },
    taskRequestButtonText: {
      color: k.buttonPrimaryText,
      fontWeight: "600",
      fontFamily: fontFamilies.sans,
      fontSize: scaledFont(typography, 13),
      ...SPARE,
    },
    taskResultCard: {
      backgroundColor: colors.bg.card,
      borderRadius: 8,
      padding: calmSpacing.cozy,
      borderLeftWidth: 3,
      borderLeftColor: k.accentText,
    },
    taskResultText: {
      color: colors.text.secondary,
      fontFamily: fontFamilies.sans,
      fontSize: scaledFont(typography, 13),
    },
    proposeButton: {
      backgroundColor: k.accent,
      borderRadius: 9999,
      padding: calmSpacing.cozy,
      alignItems: "center",
      marginTop: calmSpacing.comfortable,
      minHeight: 48,
      justifyContent: "center",
    },
    proposeButtonText: {
      color: k.buttonPrimaryText,
      fontWeight: "600",
      ...SPARE,
    },
    modalOverlay: {
      flex: 1,
      backgroundColor: colors.bg.modalOverlay,
      justifyContent: "center",
      padding: 20,
    },
    modalContent: {
      backgroundColor: colors.bg.surface,
      borderRadius: 12,
      padding: calmSpacing.comfortable,
      // Tablet: el formulario no pasa de la columna de lectura.
      width: "100%",
      maxWidth: READING_MAX_DP,
      alignSelf: "center",
    },
    modalTitle: {
      fontFamily: fontFamilies.sans,
      fontSize: scaledFont(typography, 18),
      fontWeight: "700",
      marginBottom: 12,
      color: colors.text.primary,
    },
    modalLabel: {
      fontFamily: fontFamilies.sans,
      fontSize: scaledFont(typography, 14),
      fontWeight: "600",
      marginTop: 8,
      marginBottom: 4,
      color: colors.text.primary,
    },
    contactOption: {
      padding: 10,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.border.default,
      marginBottom: 6,
    },
    contactSelected: {
      borderColor: k.accent,
      borderWidth: 2,
    },
    contactName: {
      color: colors.text.primary,
    },
    modalInput: {
      borderWidth: 1,
      borderColor: colors.border.default,
      borderRadius: 8,
      padding: 10,
      minHeight: 80,
      color: colors.text.primary,
      textAlignVertical: "top",
    },
    modalError: {
      color: "red",
      marginTop: 8,
    },
    modalButtons: {
      flexDirection: "row",
      justifyContent: "flex-end",
      gap: 12,
      marginTop: 16,
    },
    modalCancel: {
      padding: 10,
    },
    modalCancelText: {
      color: colors.text.secondary,
      fontFamily: fontFamilies.sans,
      fontSize: scaledFont(typography, 14),
      ...SPARE,
    },
    modalSend: {
      backgroundColor: k.accent,
      borderRadius: 8,
      padding: 10,
      paddingHorizontal: 20,
    },
  });
};
