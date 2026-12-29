/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import React, { useEffect, useMemo, useRef, useState } from "react";
import { View, Text, StyleSheet, ScrollView, ActivityIndicator } from "react-native";
import { Alert } from "./kit/alert";
import { TopBar } from "./kit/TopBar";
import { Pressable } from "./components/Pressable";
import { type DisplayLang, displayLang, formatBytes, formatDurationMs, formatDecimal } from "../utils/safeFormat";
import { useTranslation } from "react-i18next";
import { impact, ImpactFeedbackStyle } from "../services/haptics";
import { llamaEngine } from "../inference/LlamaEngine";
import { getRoutingPreset } from "../models/settings";
import type { CatalogModel } from "../models/manifest";
import { EVAL_SET, EVAL_SET_VERSION } from "../eval/evalSet";
import { quickEvalSet, summarizeEval, type EvalSummary } from "../eval/quickSet";
import { EvalConfig, evalConfigId, EvalResultRow } from "../eval/evalHarness.pure";
import { exportEvalResults, listInstalledEvalModels, runEvaluation, EvalProgress, EvaluationRun } from "../eval/evalHarness";
import { runDeviceEvalRequest } from "../eval/deviceEvalRequest";
import type { EvalRequest } from "../eval/deviceEvalRequest.pure";
import { runPbkdf2Benchmark, abortPbkdf2Benchmark, Pbkdf2BenchAborted } from "../eval/pbkdf2Bench";
import { useTheme } from "./theme";
import { kitColors } from "./kit/colors";
import type { Colors } from "./theme/colors";
import type { Typography } from "./theme/typography";
import { calmSpacing, calmRadii, calmShadows } from "./theme/calm";
import { NidoIcon } from "./components/icons/NidoIcon";
import { Checkbox } from "./kit/Checkbox";
import { SegmentedControl } from "./kit/SegmentedControl";
import { taskTypeLabel, residencyLabel } from "./telemetryLabels";
import { scaledFont } from "./theme/scaledFont";
import { TOUCH } from "./kit/theme";

interface Props {
  onClose?: () => void;
  /** A chat reply is still generating — running an evaluation now would fight it for the model. */
  chatBusy?: boolean;
  /** Sent from a development machine (scripts/eval-device.mjs): runs immediately with its own selection. */
  deviceRequest?: EvalRequest;
}

function formatMs(ms: number | undefined, lang: DisplayLang): string {
  if (ms == null) return "—";
  return formatDurationMs(ms, lang, 1);
}

function outcomeColor(colors: Colors, outcome: EvalResultRow["outcome"]): string {
  const kc = kitColors(colors.id);
  if (outcome === "failure") return kc.dangerText;
  if (outcome === "cancelled") return kc.warningText;
  return kc.accentText;
}

/**
 * Runs the fixed evaluation set (src/eval/evalSet.ts) against selected
 * configurations and exports the structured results. See
 * docs/EVAL_QUERIES.md for the workflow.
 */
export function EvaluationScreen({ onClose, chatBusy, deviceRequest }: Props) {
  const { colors, typography } = useTheme();
  const kc = kitColors(colors.id);
  const styles = useMemo(() => getStyles(colors, typography), [colors, typography]);
  const { t, i18n } = useTranslation();
  const lang = displayLang(i18n.language);
  const [models, setModels] = useState<CatalogModel[] | null>(null);
  const [preset, setPreset] = useState<string>("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [running, setRunning] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [progress, setProgress] = useState<EvalProgress | null>(null);
  const [rows, setRows] = useState<EvalResultRow[]>([]);
  const [run, setRun] = useState<EvaluationRun | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  // QUARANTINED benchmark entry (not production crypto — see src/eval/pbkdf2Bench.ts).
  const [benchRunning, setBenchRunning] = useState(false);
  const [benchProgress, setBenchProgress] = useState<string | null>(null);
  const [benchResult, setBenchResult] = useState<{ savedPath: string; provisionalVerdict: string } | null>(null);
  const stopRef = useRef(false);
  /** «quick»: cinco preguntas en el idioma de la persona, para comparar modelos en unos minutos. */
  const [size, setSize] = useState<"quick" | "full">(deviceRequest ? "full" : "quick");
  const queries = useMemo(() => (size === "quick" ? quickEvalSet(lang) : EVAL_SET), [size, lang]);

  useEffect(() => {
    (async () => {
      const [installed, p] = await Promise.all([listInstalledEvalModels(), getRoutingPreset()]);
      setModels(installed);
      setPreset(p);
      setSelected(new Set(installed.map((m) => `model:${m.id}`)));
    })();
  }, []);

  const configs: EvalConfig[] = [
    ...(models ?? []).map((m): EvalConfig => ({ kind: "model", modelId: m.id, label: m.label })),
    { kind: "adaptive", label: t("evaluation.adaptiveConfig", { preset }) },
  ];
  const chosen = configs.filter((c) => selected.has(evalConfigId(c)));

  const toggle = (id: string) => {
    if (running) return;
    impact(ImpactFeedbackStyle.Light);
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleRun = async () => {
    impact(ImpactFeedbackStyle.Medium);
    stopRef.current = false;
    setRunning(true);
    setStopping(false);
    setRows([]);
    setRun(null);
    const callbacks = {
      onProgress: setProgress,
      onRow: (row: EvalResultRow) => setRows((prev) => [...prev, row]),
      shouldStop: () => stopRef.current,
    };
    try {
      const result = deviceRequest
        ? await runDeviceEvalRequest(deviceRequest, (p) => t("evaluation.adaptiveConfig", { preset: p }), callbacks)
        : await runEvaluation({ configs: chosen, queries, ...callbacks });
      setRun(result);
    } catch (e: any) {
      Alert.alert(t("evaluation.runFailedTitle"), t("evaluation.runFailedBody"));
    } finally {
      setRunning(false);
      setStopping(false);
      setProgress(null);
    }
  };

  const handleStop = async () => {
    impact(ImpactFeedbackStyle.Medium);
    stopRef.current = true;
    setStopping(true);
    await llamaEngine.stop();
  };

  const handleExport = async (format: "jsonl" | "csv") => {
    if (!run) return;
    impact(ImpactFeedbackStyle.Light);
    try {
      await exportEvalResults(run, format);
    } catch (e: any) {
      Alert.alert(t("evaluation.exportFailedTitle"), t("evaluation.exportFailedBody"));
    }
  };

  /**
   * QUARANTINED PBKDF2 physical-gate benchmark. Runs ONLY the candidate
   * measurement (test-only data, no keys/DBs/network) and writes its JSON
   * report. Deliberately separate from runEvaluation — it must never become
   * part of the standard eval flow.
   */
  const handlePbkdf2Bench = async () => {
    if (benchRunning || running) return;
    // PBKDF2-2026-10-06: la fase unchunked (bloqueante) se eliminó del
    // benchmark. Solo corre la versión chunked, que cede el event loop
    // cada 4096 iteraciones — la UI se mantiene responsiva por diseño.
    // Ya no se necesita el diálogo de advertencia.
    impact(ImpactFeedbackStyle.Medium);
    setBenchRunning(true);
    setBenchProgress(null);
    setBenchResult(null);
    try {
      const { report, savedPath } = await runPbkdf2Benchmark(setBenchProgress);
      setBenchResult({ savedPath, provisionalVerdict: report.provisionalVerdict });
    } catch (e: any) {
      // Detenido por el usuario o al salir: no es un fallo.
      if (!(e instanceof Pbkdf2BenchAborted)) {
        Alert.alert(t("evaluation.pbkdf2FailedTitle"), t("evaluation.pbkdf2FailedBody"));
      }
    } finally {
      setBenchRunning(false);
      setBenchProgress(null);
    }
  };

  const canRun = !running && !chatBusy && chosen.length > 0 && models !== null;
  const canBench = !benchRunning && !running && !chatBusy;

  // FREEZE-2026-10-10: el benchmark no sigue quemando CPU tras salir.
  useEffect(() => () => abortPbkdf2Benchmark(), []);

  const autoStarted = useRef(false);
  useEffect(() => {
    if (deviceRequest && models !== null && !autoStarted.current) {
      autoStarted.current = true;
      handleRun();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deviceRequest, models]);

  return (
    <View style={styles.container}>
      <TopBar
        title={t("evaluation.title")}
        subtitle={size === "quick" ? t("evaluation.quickSubtitle", { count: queries.length }) : t("evaluation.subtitle", { version: EVAL_SET_VERSION, count: queries.length })}
        onBack={running ? undefined : onClose}
      />

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {deviceRequest && (
          <Text style={styles.note}>{t("evaluation.deviceRequest", { id: deviceRequest.requestId })}</Text>
        )}
        {!deviceRequest && !running ? (
          <>
            <SegmentedControl
              options={[
                { value: "quick", label: t("evaluation.quick"), testID: "eval-quick" },
                { value: "full", label: t("evaluation.full"), testID: "eval-full" },
              ]}
              value={size}
              onChange={setSize}
              accessibilityLabel={t("evaluation.sizeLabel")}
            />
            <Text style={styles.note}>{t(size === "quick" ? "evaluation.quickBody" : "evaluation.fullBody")}</Text>
          </>
        ) : null}
        <Text accessibilityRole="header" style={styles.sectionTitle}>{t("evaluation.configsTitle")}</Text>
        {deviceRequest ? null : models === null ? (
          <ActivityIndicator color={kc.accent} />
        ) : (
          <>
            {models.length === 0 && <Text style={styles.note}>{t("evaluation.noModels")}</Text>}
            {configs.map((c) => {
              const id = evalConfigId(c);
              const on = selected.has(id);
              return (
                <View key={id} style={styles.configRow}>
                  <Checkbox checked={on} onChange={() => toggle(id)} label={c.label} />
                </View>
              );
            })}
          </>
        )}

        {!deviceRequest && (
          <Text style={styles.note}>
            {t("evaluation.summary", { queries: queries.length, configs: chosen.length, total: queries.length * chosen.length })}
          </Text>
        )}
        <Text style={styles.note}>{chatBusy ? t("evaluation.chatBusy") : t("evaluation.keepScreenOn")}</Text>

        <View style={styles.actionsRow}>
          {running ? (
            <Pressable
              style={[styles.actionBtn, styles.stopBtn]}
              onPress={handleStop}
              disabled={stopping}
              accessibilityRole="button"
              accessibilityLabel={t("evaluation.stop")}
            >
              {stopping ? null : <NidoIcon name="stop" size={14} color={kc.dangerText} />}
              <Text style={[styles.actionBtnText, styles.stopBtnText]}>
                {stopping ? t("evaluation.stopping") : t("evaluation.stop")}
              </Text>
            </Pressable>
          ) : (
            <Pressable
              style={[styles.actionBtn, !canRun && styles.disabled]}
              onPress={handleRun}
              disabled={!canRun}
              accessibilityRole="button"
              accessibilityLabel={t("evaluation.run")}
            >
              <NidoIcon name="play" size={14} color={kc.accentText} />
              <Text style={styles.actionBtnText}>{t("evaluation.run")}</Text>
            </Pressable>
          )}
          {run && !running && (
            <>
              <Pressable
                style={styles.actionBtn}
                onPress={() => handleExport("jsonl")}
                accessibilityRole="button"
                accessibilityLabel={t("evaluation.exportJsonl")}
              >
                <NidoIcon name="download" size={14} color={kc.accentText} />
                <Text style={styles.actionBtnText}>{t("evaluation.exportJsonl")}</Text>
              </Pressable>
              <Pressable
                style={styles.actionBtn}
                onPress={() => handleExport("csv")}
                accessibilityRole="button"
                accessibilityLabel={t("evaluation.exportCsv")}
              >
                <NidoIcon name="download" size={14} color={kc.accentText} />
                <Text style={styles.actionBtnText}>{t("evaluation.exportCsv")}</Text>
              </Pressable>
            </>
          )}
        </View>

        {progress && (
          <View style={styles.progressBox}>
            <Text style={styles.progressText}>
              {t("evaluation.progress", {
                config: progress.configIndex + 1,
                configs: progress.configCount,
                query: progress.queryIndex + 1,
                queries: progress.queryCount,
              })}
            </Text>
            <Text style={styles.progressQuery} numberOfLines={2}>
              {progress.config.label} · {progress.query.query}
            </Text>
          </View>
        )}

        {rows.length > 0 && !running ? <Comparison summaries={summarizeEval(rows)} lang={lang} styles={styles} /> : null}

        {run && (
          <Text style={styles.note} selectable>
            {run.stopped ? `${t("evaluation.stoppedEarly")} ` : ""}
            {t("evaluation.savedTo", { path: run.savedPath })}
          </Text>
        )}

        {/* QUARANTINED PBKDF2 benchmark entry — not production crypto. */}
        <Text accessibilityRole="header" style={styles.sectionTitle}>{t("evaluation.pbkdf2Title")}</Text>
        <Text style={styles.note}>{t("evaluation.pbkdf2Body")}</Text>
        <View style={styles.actionsRow}>
          <Pressable
            style={[styles.actionBtn, !canBench && styles.disabled]}
            onPress={handlePbkdf2Bench}
            disabled={!canBench}
            accessibilityRole="button"
            accessibilityLabel={t("evaluation.pbkdf2Run")}
          >
            {benchRunning ? null : <NidoIcon name="play" size={14} color={kc.accentText} />}
            <Text style={styles.actionBtnText}>
              {benchRunning ? t("evaluation.pbkdf2Running") : t("evaluation.pbkdf2Run")}
            </Text>
          </Pressable>
          {benchRunning && (
            <Pressable
              style={styles.actionBtn}
              onPress={() => {
                impact(ImpactFeedbackStyle.Medium);
                abortPbkdf2Benchmark();
              }}
              accessibilityRole="button"
              accessibilityLabel={t("evaluation.stop")}
            >
              <NidoIcon name="stop" size={14} color={kc.accentText} />
              <Text style={styles.actionBtnText}>{t("evaluation.stop")}</Text>
            </Pressable>
          )}
        </View>
        {benchRunning && benchProgress && <Text style={styles.note}>{benchProgress}</Text>}
        {benchResult && !benchRunning && (
          <Text style={styles.note} selectable>
            {t("evaluation.pbkdf2Saved", {
              path: benchResult.savedPath,
              verdict: benchResult.provisionalVerdict,
            })}
          </Text>
        )}

        {rows.map((r) => {
          const key = `${r.configId}/${r.queryId}`;
          const open = expanded === key;
          return (
            <Pressable
              key={key}
              style={styles.row}
              onPress={() => setExpanded(open ? null : key)}
              accessibilityRole="button"
              accessibilityState={{ expanded: open }}
              accessibilityLabel={`${r.queryId} · ${r.configLabel}`}
            >
              <View style={styles.rowHeader}>
                <Text style={styles.rowTitle} numberOfLines={1}>
                  {r.queryId} · {r.configLabel}
                </Text>
                <Text style={[styles.outcome, { color: outcomeColor(colors, r.outcome) }]}>{r.outcome ? t(`telemetryOutcome.${r.outcome}`).toUpperCase() : "—"}</Text>
              </View>
              <Text style={styles.meta}>
                {r.modelId ? (models ?? []).find((m) => m.id === r.modelId)?.label ?? r.modelId : "—"} · {taskTypeLabel(t, r.taskType)} · {residencyLabel(t, r.modelResidency)} ·{" "}
                {r.retrievalUsed ? r.retrievedTitles.slice(0, 2).join(", ") : t("evaluation.noRetrieval")}
              </Text>
              <Text style={styles.meta}>
                {r.tokPerSec ? `${formatDecimal(r.tokPerSec, lang, 1)} tok/s` : "—"} · {t("evaluation.metaLoad", { ms: formatMs(r.modelLoadMs, lang) })} ·{" "}
                {t("evaluation.metaTtft", { ms: formatMs(r.ttftMs, lang) })} · {t("evaluation.metaTotal", { ms: formatMs(r.totalLatencyMs, lang) })}
              </Text>
              <Text style={styles.answer} numberOfLines={open ? undefined : 3}>
                {r.errorMessage && r.outcome === "failure" ? r.errorMessage : r.answer}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

/** Los modelos medidos, uno debajo de otro con las mismas cifras: se comparan de un vistazo. */
function Comparison({ summaries, lang, styles }: { summaries: EvalSummary[]; lang: DisplayLang; styles: ReturnType<typeof getStyles> }) {
  const { t } = useTranslation();
  return (
    <>
      <Text accessibilityRole="header" style={styles.sectionTitle}>{t("evaluation.compareTitle")}</Text>
      {summaries.map((s) => (
        <View key={s.configId} style={styles.row} testID={`eval-summary-${s.configId}`}>
          <Text style={styles.rowTitle}>{s.label}</Text>
          {[
            [t("evaluation.compareFirst"), formatMs(s.ttftMs, lang)],
            [t("evaluation.compareTotal"), formatMs(s.totalMs, lang)],
            [t("evaluation.compareSpeed"), s.tokPerSec == null ? "—" : `${formatDecimal(s.tokPerSec, lang, 1)} tok/s`],
            [t("evaluation.compareLoad"), formatMs(s.loadMs, lang)],
            [t("evaluation.compareMemory"), s.peakRssBytes == null ? "—" : formatBytes(s.peakRssBytes, lang)],
            [t("evaluation.compareAnswered"), t("evaluation.compareAnsweredOf", { done: s.answered, total: s.asked })],
          ].map(([name, value]) => (
            <View key={name} style={styles.rowHeader} accessible accessibilityLabel={`${name}: ${value}`}>
              <Text style={styles.compareName}>{name}</Text>
              <Text style={styles.compareValue}>{value}</Text>
            </View>
          ))}
        </View>
      ))}
      <Text style={styles.note}>{t("evaluation.compareNote")}</Text>
    </>
  );
}

const getStyles = (colors: Colors, typography: Typography) => {
  const k = kitColors(colors.id);
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg.black },
  scrollContent: { padding: calmSpacing.comfortable, gap: calmSpacing.cozy, paddingBottom: calmSpacing.generous },
  sectionTitle: { ...typography.ui.subtext, color: colors.text.heading, fontWeight: "700" },
  configRow: {
    paddingVertical: calmSpacing.tight,
    paddingHorizontal: calmSpacing.cozy,
    borderRadius: calmRadii.subtle,
    backgroundColor: colors.bg.cardElevated,
    borderWidth: 1,
    borderColor: colors.border.default,
    ...calmShadows.none,
  },
  note: { ...typography.ui.caption, fontSize: scaledFont(typography, 12), color: colors.text.dim },
  actionsRow: { flexDirection: "row", gap: calmSpacing.cozy },
  actionBtn: {
    flex: 1,
    // Auditoría 2026-12-15 (MA7): zona táctil mínima de 48.
    minHeight: TOUCH,
    paddingVertical: calmSpacing.cozy,
    borderRadius: 16,
    backgroundColor: colors.bg.card,
    borderWidth: 1,
    borderColor: colors.border.default,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    ...calmShadows.none,
  },
  // Auditoría UI (2026-12-15): texto junto a un icono en fila; sin encogerse, al envolver se salía por la derecha.
  actionBtnText: { ...typography.ui.caption, color: k.accentText, fontWeight: "600", flexShrink: 1 },
  stopBtn: { borderColor: k.danger, backgroundColor: k.dangerSoft },
  stopBtnText: { color: k.dangerText },
  disabled: { opacity: 0.4 },
  progressBox: {
    padding: calmSpacing.cozy,
    borderRadius: calmRadii.subtle,
    borderWidth: 1,
    borderColor: colors.border.default,
    backgroundColor: colors.bg.cardElevated,
    gap: calmSpacing.tight,
    ...calmShadows.none,
  },
  progressText: { ...typography.ui.caption, color: k.accentText, fontWeight: "600" },
  progressQuery: { ...typography.ui.subtext, color: colors.text.primary },
  row: {
    backgroundColor: colors.bg.cardElevated,
    borderRadius: calmRadii.soft,
    borderWidth: 1,
    borderColor: colors.border.default,
    padding: calmSpacing.cozy,
    gap: calmSpacing.tight,
    ...calmShadows.none,
  },
  compareName: { ...typography.ui.subtext, color: colors.text.dim, flex: 1 },
  compareValue: { ...typography.ui.subtext, color: colors.text.primary, fontWeight: "600" },
  rowHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: calmSpacing.cozy },
  rowTitle: { ...typography.ui.subtext, color: colors.text.heading, fontWeight: "700", flex: 1 },
  outcome: { ...typography.mono.xs, fontSize: scaledFont(typography, 12), fontWeight: "600" },
  meta: { ...typography.mono.xs, fontSize: scaledFont(typography, 12), color: colors.text.dim },
  answer: { ...typography.ui.subtext, color: colors.text.primary },
});
};
