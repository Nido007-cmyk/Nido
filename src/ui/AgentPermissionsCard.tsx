/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * AgentPermissionsCard — permisos del agente e historial de acciones.
 *
 * Arriba: lo que el agente hizo o intentó hacer en esta sesión (solo el
 * nombre de la herramienta y el desenlace, nunca el contenido).
 * Abajo: un interruptor por herramienta. Apagar una herramienta la bloquea
 * por completo; no hay modo «permitir sin preguntar».
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { View, Text, StyleSheet, Switch } from "react-native";
import { Alert } from "./kit/alert";
import { Pressable } from "./components/Pressable";
import { useTranslation } from "react-i18next";
import { useTheme } from "./theme";
import { kitColors } from "./kit/colors";
import type { Colors } from "./theme/colors";
import type { Typography } from "./theme/typography";
import { calmSpacing, calmRadii } from "./theme/calm";
import { makeSurfaces } from "./theme/surfaces";
import { LOCAL_TOOLS } from "../agent/tools/manifest";
import { actionLog, type ActionLogEntry } from "../agent/actionLog";
import {
  canUndo,
  clearActions,
  listActions,
  undoAction,
  type StoredAction,
} from "../agent/actionLogStore";
import {
  getDisabledTools,
  getToolPermissionsState,
  getToolPermissionsUnreadableKind,
  markToolPermissionsUnreadable,
  onToolPermissionsChange,
  setDisabledTools,
  setToolDisabled,
} from "../agent/tools/toolPermissions";
import { getDisabledToolNames, setDisabledToolNames } from "../models/settings";
import { loadDisabledToolsWithDiagnostic } from "../services/startupBackground";
import { displayLang, formatDateTime } from "../utils/safeFormat";
import { agentToolLabel, agentToolDescription } from "./agentToolLabels";

const MAX_LOG_ROWS = 20;

export function AgentPermissionsCard() {
  const { colors, typography } = useTheme();
  const kc = kitColors(colors.id);
  const styles = useMemo(() => getStyles(colors, typography), [colors, typography]);
  const { t, i18n } = useTranslation();
  // Fuente principal: la base cifrada (sobrevive al cierre de la app). Si no
  // se puede leer, se muestra lo de esta sesión, que vive en memoria.
  const [stored, setStored] = useState<StoredAction[] | null>(null);
  const [session, setSession] = useState<ActionLogEntry[]>(() => actionLog.list());
  const [disabled, setDisabled] = useState<string[]>(() => getDisabledTools());
  // Auditoría 0.1.146 (caza de la familia A-02): si el cambio no se pudo
  // guardar, vale en esta sesión pero se pierde al reiniciar: se dice.
  const [saveFailed, setSaveFailed] = useState(false);
  // H-10: con los permisos sin leer, todas las herramientas cuentan como
  // apagadas y los interruptores no se pueden tocar (guardar una lista
  // parcial pisaría la del usuario).
  const [permState, setPermState] = useState(() => getToolPermissionsState());
  // H-3: el tipo de bloqueo (dañado o pasajero) decide qué se ofrece:
  // con los ajustes dañados, reintentar no arregla nada y no se ofrece.
  const [permKind, setPermKind] = useState(() => getToolPermissionsUnreadableKind());
  const [retrying, setRetrying] = useState(false);

  useEffect(
    () =>
      onToolPermissionsChange(() => {
        setPermState(getToolPermissionsState());
        setPermKind(getToolPermissionsUnreadableKind());
        setDisabled(getDisabledTools());
      }),
    [],
  );

  const retryLoad = async () => {
    setRetrying(true);
    try {
      await loadDisabledToolsWithDiagnostic(
        getDisabledToolNames,
        setDisabledTools,
        markToolPermissionsUnreadable,
      );
    } finally {
      setRetrying(false);
    }
  };

  // 0.1.141 (decisión del dueño): si la lista no se puede leer —por
  // ejemplo, porque los ajustes se dañaron y se perdió—, el usuario puede
  // salir del bloqueo sin encender nada por su cuenta: se guarda la lista
  // con TODAS apagadas (eso la confirma) y luego enciende las que quiera.
  // Se guarda antes de tocar la memoria: si guardar falla, sigue cerrado.
  const startAllOff = async () => {
    setRetrying(true);
    try {
      const all = LOCAL_TOOLS.map((tool) => tool.name);
      await setDisabledToolNames(all);
      setDisabledTools(all);
    } catch (e) {
      console.warn("[permisos] no se pudo guardar la lista con todas apagadas:", e instanceof Error ? e.message : String(e));
    } finally {
      setRetrying(false);
    }
  };

  const reload = useCallback(async () => {
    setSession(actionLog.list());
    try {
      setStored(await listActions(MAX_LOG_ROWS));
    } catch {
      setStored(null);
    }
  }, []);

  useEffect(() => {
    void reload();
    // La escritura en la base es asíncrona: releer un momento después.
    let timer: ReturnType<typeof setTimeout> | null = null;
    const off = actionLog.onChange(() => {
      setSession(actionLog.list());
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void reload(), 400);
    });
    return () => {
      off();
      if (timer) clearTimeout(timer);
    };
  }, [reload]);

  const handleUndo = (a: StoredAction) => {
    Alert.alert(
      t("agentPermissions.undoTitle"),
      t(a.undo?.kind === "note" ? "agentPermissions.undoNoteBody" : "agentPermissions.undoReminderBody"),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("agentPermissions.undo"),
          style: "destructive",
          onPress: async () => {
            try {
              await undoAction(a);
            } catch {
              Alert.alert(t("agentPermissions.undoTitle"), t("agentPermissions.undoFailed"));
            } finally {
              await reload();
            }
          },
        },
      ],
    );
  };

  const handleClear = () => {
    Alert.alert(t("agentPermissions.clearTitle"), t("agentPermissions.clearBody"), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("common.delete"),
        style: "destructive",
        onPress: async () => {
          try {
            await clearActions();
            actionLog.clear();
          } finally {
            await reload();
          }
        },
      },
    ]);
  };

  const toggle = (name: string, enabled: boolean) => {
    if (getToolPermissionsState() !== "loaded") return;
    const next = setToolDisabled(name, !enabled);
    setDisabled(next);
    // Si no se puede guardar, el cambio sigue valiendo en esta sesión,
    // y la tarjeta avisa de que no sobrevivirá a un reinicio.
    setSaveFailed(false);
    setDisabledToolNames(next).catch((e: unknown) => {
      console.warn("[permisos] no se pudo guardar:", e);
      setSaveFailed(true);
    });
  };

  const outcomeColor = (o: ActionLogEntry["outcome"]) =>
    o === "executed"
      ? kc.accentText
      : o === "blocked" || o === "failed"
        ? kc.dangerText
        : kc.warningText;

  const recent: (ActionLogEntry & Partial<Pick<StoredAction, "id" | "undone">>)[] =
    stored ?? session.slice(0, MAX_LOG_ROWS);

  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{t("agentPermissions.historyTitle")}</Text>
      <Text style={styles.paragraph}>{t("agentPermissions.historyBody")}</Text>
      {recent.length === 0 ? (
        <Text style={styles.paragraph}>{t("agentPermissions.historyEmpty")}</Text>
      ) : (
        recent.map((e, i) => {
          const storedEntry = stored ? (e as StoredAction) : null;
          return (
            <View key={`${e.ts}-${i}`} style={styles.logRow}>
              <View style={styles.logHead}>
                <View style={styles.rowText}>
                  <Text style={styles.rowName}>{agentToolLabel(t, e.tool)}</Text>
                  <Text style={styles.rowDesc}>{formatDateTime(e.ts, displayLang(i18n.language))}</Text>
                </View>
                <Text style={[styles.rowState, { color: outcomeColor(e.outcome) }]}>
                  {e.undone
                    ? t("agentPermissions.undone")
                    : t(`agentPermissions.outcome.${e.outcome}`)}
                  {e.confirmed ? ` · ${t("agentPermissions.confirmed")}` : ""}
                </Text>
              </View>
              {storedEntry && canUndo(storedEntry) ? (
                <Pressable
                  style={styles.undoBtn}
                  onPress={() => handleUndo(storedEntry)}
                  accessibilityRole="button"
                  accessibilityLabel={t("agentPermissions.undoLabel", { tool: agentToolLabel(t, e.tool) })}
                >
                  <Text style={styles.undoBtnText}>{t("agentPermissions.undo")}</Text>
                </Pressable>
              ) : null}
            </View>
          );
        })
      )}
      {stored && stored.length > 0 ? (
        <Pressable
          style={styles.undoBtn}
          onPress={handleClear}
          accessibilityRole="button"
          accessibilityLabel={t("agentPermissions.clearTitle")}
        >
          <Text style={styles.clearBtnText}>{t("agentPermissions.clearTitle")}</Text>
        </Pressable>
      ) : null}

      <Text style={[styles.cardTitle, styles.sectionGap]}>{t("agentPermissions.toolsTitle")}</Text>
      <Text style={styles.paragraph}>{t("agentPermissions.toolsBody")}</Text>
      {saveFailed ? (
        <Text style={styles.paragraph} accessibilityLiveRegion="polite" testID="tool-permissions-save-failed">
          {t("agentPermissions.saveFailed")}
        </Text>
      ) : null}
      {permState !== "loaded" ? (
        <View testID="tool-permissions-not-read">
          <Text style={styles.paragraph}>
            {t(
              permState === "unreadable"
                ? permKind === "damaged"
                  ? "agentPermissions.permsDamaged"
                  : "agentPermissions.permsUnreadable"
                : "agentPermissions.permsPending",
            )}
          </Text>
          {permState === "unreadable" && permKind !== "damaged" ? (
            <Pressable
              style={styles.undoBtn}
              onPress={() => void retryLoad()}
              disabled={retrying}
              accessibilityRole="button"
              accessibilityLabel={t("agentPermissions.permsRetry")}
              testID="tool-permissions-retry"
            >
              <Text style={styles.undoBtnText}>{t("agentPermissions.permsRetry")}</Text>
            </Pressable>
          ) : null}
          {permState === "unreadable" ? (
            <>
              {permKind !== "damaged" ? (
                <Text style={styles.paragraph}>{t("agentPermissions.permsStartAllOffHint")}</Text>
              ) : null}
              <Pressable
                style={styles.undoBtn}
                onPress={() => void startAllOff()}
                disabled={retrying}
                accessibilityRole="button"
                accessibilityLabel={t("agentPermissions.permsStartAllOff")}
                testID="tool-permissions-start-all-off"
              >
                <Text style={styles.undoBtnText}>{t("agentPermissions.permsStartAllOff")}</Text>
              </Pressable>
            </>
          ) : null}
        </View>
      ) : null}
      {LOCAL_TOOLS.map((tool) => {
        const enabled = permState === "loaded" && !disabled.includes(tool.name);
        return (
          <View key={tool.name} style={styles.row}>
            <View style={styles.rowText}>
              <Text style={styles.rowName}>{agentToolLabel(t, tool.name)}</Text>
              <Text style={styles.rowDesc}>{agentToolDescription(t, tool.name)}</Text>
            </View>
            <Switch
              value={enabled}
              onValueChange={(v) => toggle(tool.name, v)}
              disabled={permState !== "loaded"}
              accessibilityLabel={t("agentPermissions.toggleLabel", { tool: agentToolLabel(t, tool.name) })}
              trackColor={{ false: colors.border.elevated, true: kc.accent }}
              thumbColor={colors.bg.card}
            />
          </View>
        );
      })}
    </View>
  );
}

const getStyles = (colors: Colors, typography: Typography) => {
  const ui = makeSurfaces(colors, typography);
  const k = kitColors(colors.id);
  return StyleSheet.create({
    card: ui.card,
    cardTitle: ui.sectionLabel,
    sectionGap: { marginTop: calmSpacing.cozy },
    paragraph: ui.body,
    row: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: calmSpacing.cozy,
      backgroundColor: colors.bg.cardElevated,
      borderRadius: calmRadii.soft,
      padding: 12,
      minHeight: 48,
    },
    rowText: { flex: 1, gap: 2 },
    logRow: { ...ui.inset, gap: 4 },
    logHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
    undoBtn: { alignSelf: "flex-start", minHeight: 48, justifyContent: "center", paddingRight: 12 },
    undoBtnText: { ...typography.ui.caption, color: k.accentText, fontWeight: "700" },
    clearBtnText: { ...typography.ui.caption, color: k.dangerText, fontWeight: "700" },
    rowName: {
      ...typography.mono.xs,
      color: colors.text.primary,
      fontWeight: "700",
    },
    rowDesc: {
      ...typography.ui.caption,
      color: colors.text.secondary,
    },
    rowState: {
      ...typography.ui.caption,
      fontWeight: "700",
    },
  });
};
