/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import React, { useEffect, useMemo, useState } from "react";
import { type DisplayLang, displayLang, formatBytes, formatDecimal, formatDurationMs, formatGiB } from "../utils/safeFormat";
import { useTranslation } from "react-i18next";
import { View, Text, StyleSheet } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import {
  getLastQueryStats,
  subscribeQueryStats,
  QueryStats,
  getAppPeakRssBytes,
} from "../services/telemetry";
import { llamaEngine } from "../inference/LlamaEngine";
import { MODEL_CATALOG, RAM_BUDGET_BYTES, STORAGE_BUDGET_BYTES } from "../models/manifest";
import { SYSTEM_HEADROOM_BYTES } from "../inference/ramBudget";
import { ModelManager } from "../models/ModelManager";
import {
  getMemoryInfo,
  getDeviceTotalRamBytes,
  getDeviceRamInfo,
  getCpuMaxFreqsKHz,
  getDeviceIdentity,
  getStorageInfo,
  type DeviceIdentity,
  type DeviceRamInfo,
} from "ram-monitor";
import { abiLabel, acceleratorLabels, androidLabel, chipLabel, deviceLabel } from "./deviceIdentityLabel";
import type { BackendDeviceLike } from "../inference/accelGate";
import { advertisedRamGb } from "./deviceRamLabel";
import { cpuClusters, formatCpuClusters } from "../inference/cpuTopology";
import { useTheme } from "./theme";
import { kitColors } from "./kit/colors";
import type { Colors } from "./theme/colors";
import type { Typography } from "./theme/typography";
import { NidoIcon } from "./components/icons/NidoIcon";
import { spacing, radii } from "./theme/spacing";
import { scaledFont } from "./theme/scaledFont";
import { SPARE } from "./kit/theme";

const modelManager = new ModelManager();

function formatGB(bytes: number, lang: DisplayLang): string {
  return formatGiB(bytes, lang, 2);
}

function formatMB(bytes: number, lang: DisplayLang): string {
  return formatBytes(bytes, lang, 1);
}

function formatMs(ms: number, lang: DisplayLang): string {
  return formatDurationMs(ms, lang, 2);
}

/** 0.1.118: tamaño de una carpeta (recursivo, sin seguir más de 4 niveles). */
async function dirSizeBytes(uri: string, depth = 0): Promise<number> {
  if (!uri || depth > 4) return 0;
  try {
    const info = await FileSystem.getInfoAsync(uri);
    if (!info.exists) return 0;
    if (!info.isDirectory) return "size" in info && typeof info.size === "number" ? info.size : 0;
    const names = await FileSystem.readDirectoryAsync(uri);
    let total = 0;
    for (const name of names) total += await dirSizeBytes(`${uri.endsWith("/") ? uri : uri + "/"}${name}`, depth + 1);
    return total;
  } catch {
    return 0;
  }
}

interface StorageBreakdown {
  ggufBytes: number;
  corpusBytes: number;
  /** Los demás modelos del catálogo (el de búsqueda multilingüe). */
  otherBytes: number;
  /** 0.1.118: la base de datos cifrada de la app (chats, memoria, notas…). */
  appDataBytes: number;
  freeDeviceBytes: number;
  totalAppBytes: number;
}

/**
 * UsageStatsContent: Production-grade Hardware Telemetry & System Dashboard.
 * Accurately tracks real hardware metrics against bounty limits:
 * - App Process RSS (mmap'd GGUF resident memory) vs Device Total RAM vs 12GB Bounty Limit
 * - Segmented Disk Storage breakdown: Corpus Index vs GGUF Models vs Device Free Storage vs 50GB Cap
 * - Live inference speed, TTFT, token metrics, and engine configuration.
 */
export function UsageStatsContent() {
  const { colors, typography } = useTheme();
  const kc = kitColors(colors.id);
  const { t, i18n } = useTranslation();
  const lang = displayLang(i18n.language);
  const styles = useMemo(() => getStyles(colors, typography), [colors, typography]);
  const [stats, setStats] = useState<QueryStats | null>(getLastQueryStats());
  const [appRss, setAppRss] = useState(0);
  const [appPeakRss, setAppPeakRss] = useState(getAppPeakRssBytes());
  const [deviceTotalRam, setDeviceTotalRam] = useState(0);
  // 0.1.118: la ficha del aparato (RAM anunciada, usable y swap).
  const [ramInfo, setRamInfo] = useState<DeviceRamInfo | null>(null);
  // 0.1.151: equipo, chip, Android y arquitectura; y el disco total.
  const [identity, setIdentity] = useState<DeviceIdentity | null>(null);
  const [diskTotal, setDiskTotal] = useState(0);
  const [accelDevices, setAccelDevices] = useState<BackendDeviceLike[]>([]);
  // 0.1.121: los núcleos del procesador agrupados por frecuencia.
  // Auditoría 2026-12-15 (MA8): se guardan los núcleos y la etiqueta se
  // arma al pintar, con el separador decimal del idioma actual.
  const [cpuClusterList, setCpuClusterList] = useState<ReturnType<typeof cpuClusters>>([]);
  const cpuLabel =
    cpuClusterList.length > 0 ? formatCpuClusters(cpuClusterList, t("usageStats.decimalSeparator")) : null;
  const [storage, setStorage] = useState<StorageBreakdown>({
    ggufBytes: 0,
    corpusBytes: 0,
    otherBytes: 0,
    appDataBytes: 0,
    freeDeviceBytes: 0,
    totalAppBytes: 0,
  });

  useEffect(() => subscribeQueryStats(setStats), []);

  useEffect(() => {
    let cancelled = false;

    function pollMemory() {
      try {
        const mem = getMemoryInfo();
        if (!cancelled && mem.rssBytes > 0) setAppRss(mem.rssBytes);
      } catch {
        // Native module not linked
      }
      if (!cancelled) setAppPeakRss(getAppPeakRssBytes());
    }

    // 0.1.118: el disco se lee al abrir y cada 30 s (antes cada 3 s, con
    // un recorrido de carpetas que no cambia tan deprisa).
    async function pollStorage() {
      try {
        const statuses = await modelManager.statusAll();
        let gguf = 0;
        let corpus = 0;
        let other = 0;

        for (const s of statuses) {
          if (!s.present) continue;
          if (s.asset.kind === "llm") gguf += s.sizeOnDiskBytes;
          else if (s.asset.kind === "corpus") corpus += s.sizeOnDiskBytes;
          else other += s.sizeOnDiskBytes;
        }
        // Vector indexes built next to knowledge packs (multilingual search)
        // are part of the knowledge base's footprint.
        try {
          const { vectorIndexBytes } = await import("../rag/vectorIndex");
          corpus += await vectorIndexBytes();
        } catch {
          /* no index / unreadable: nothing to add */
        }

        // Las cifras de Android en Ajustes; sin ellas, la partición de datos.
        let disk = getStorageInfo();
        if (!disk) {
          try {
            disk = { totalBytes: await FileSystem.getTotalDiskCapacityAsync(), freeBytes: await FileSystem.getFreeDiskStorageAsync() };
          } catch {
            /* sin lectura: la fila no sale */
          }
        }
        const freeBytes = disk?.freeBytes ?? 0;
        if (!cancelled && disk && Number.isFinite(disk.totalBytes) && disk.totalBytes > 0) setDiskTotal(disk.totalBytes);

        // 0.1.118: «Datos de la app» enseñaba el modelo de búsqueda
        // (el resto del catálogo). Los datos de verdad — la base cifrada
        // con chats, memoria y notas — viven en la carpeta SQLite.
        const appData = await dirSizeBytes(`${FileSystem.documentDirectory ?? ""}SQLite/`);

        if (!cancelled) {
          setStorage({
            ggufBytes: gguf,
            corpusBytes: corpus,
            otherBytes: other,
            appDataBytes: appData,
            freeDeviceBytes: freeBytes,
            totalAppBytes: gguf + corpus + other + appData,
          });
        }
      } catch {
        // Storage poll failure fallback
      }
    }

    try {
      setDeviceTotalRam(getDeviceTotalRamBytes());
      setRamInfo(getDeviceRamInfo());
      setCpuClusterList(cpuClusters(getCpuMaxFreqsKHz()));
      setIdentity(getDeviceIdentity());
    } catch {
      // Not linked
    }

    void llamaEngine
      .listBackendDevices()
      .then((d) => {
        if (!cancelled) setAccelDevices(d);
      })
      .catch(() => {
        /* sin lista: la fila no sale */
      });
    pollMemory();
    void pollStorage();
    const interval = setInterval(pollMemory, 3000);
    const storageInterval = setInterval(() => void pollStorage(), 30000);

    return () => {
      cancelled = true;
      clearInterval(interval);
      clearInterval(storageInterval);
    };
  }, []);

  const modelInfo = llamaEngine.getModelInfo();
  const modelCatalogEntry = modelInfo
    ? MODEL_CATALOG.find((m) => m.filename === modelInfo.filename)
    : undefined;

  // 0.1.118 (foto del dueño: «Device RAM 3.34 GB · Headroom 11.58 GB»):
  // la barra y el margen se medían contra el tope de 12 GB del programa,
  // no contra el aparato, y en una tableta de 3,3 GB enseñaban más margen
  // que RAM. Ahora la escala es la RAM real del aparato, y «dentro del
  // límite» es el mismo presupuesto que usa la carga de modelos (la RAM
  // total menos la reserva del sistema, SYSTEM_HEADROOM_BYTES). Sin
  // lectura del aparato, queda el tope del programa como antes.
  const ramScale = deviceTotalRam > 0 ? deviceTotalRam : RAM_BUDGET_BYTES;
  const ramLimit = deviceTotalRam > 0 ? Math.max(deviceTotalRam - SYSTEM_HEADROOM_BYTES, 0) : RAM_BUDGET_BYTES;
  const rssToBountyRatio = Math.min(appRss / ramScale, 1);
  const peakToBountyRatio = Math.min(appPeakRss / ramScale, 1);
  const withinRamLimit = appPeakRss <= Math.min(ramLimit, RAM_BUDGET_BYTES);

  // 50GB Bounty Storage Audit calculations
  const bountyStorageBudget = STORAGE_BUDGET_BYTES; // 50GB
  const withinStorageLimit = storage.totalAppBytes <= bountyStorageBudget;

  // 0.1.118: la barra se mide contra el espacio que el aparato tiene para
  // NIDO (lo que ya ocupa + lo libre), no contra los 50 GB del programa.
  const storageScale =
    storage.freeDeviceBytes > 0 ? storage.totalAppBytes + storage.freeDeviceBytes : bountyStorageBudget;
  const ggufPct = Math.min((storage.ggufBytes / storageScale) * 100, 100);
  const corpusPct = Math.min((storage.corpusBytes / storageScale) * 100, 100);
  const otherPct = Math.min((storage.otherBytes / storageScale) * 100, 100);
  const appDataPct = Math.min((storage.appDataBytes / storageScale) * 100, 100);

  return (
    <View style={styles.container}>
      {/* SECTION 1: MEMORY FOOTPRINT & 12GB BOUNTY AUDIT */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.cardTitleRow}>
            <NidoIcon name="memory" size={16} />
            <Text style={styles.cardTitle}>{t("usageStats.memTitle")}</Text>
          </View>
          <View
            style={[
              styles.statusPill,
              withinRamLimit ? styles.statusPillEmerald : styles.statusPillCrimson,
            ]}
          >
            <View
              style={[
                styles.statusDot,
                withinRamLimit ? styles.statusDotEmerald : styles.statusDotCrimson,
              ]}
            />
            <Text
              style={[
                styles.statusPillText,
                withinRamLimit ? styles.statusTextEmerald : styles.statusTextCrimson,
              ]}
            >
              {withinRamLimit ? t("usageStats.memOk") : t("usageStats.memOver")}
            </Text>
          </View>
        </View>

        {/* Visual Memory Gauge against 12GB limit */}
        <View style={styles.gaugeContainer}>
          <View style={styles.gaugeHeader}>
            <Text style={styles.gaugeLabel}>{t("usageStats.appMemory")}</Text>
            <Text style={styles.gaugeValue}>{`${formatGB(appRss, lang)} / ${formatGB(ramScale, lang)}`}</Text>
          </View>
          <View style={styles.gaugeTrack}>
            {/* Peak RSS Shadow */}
            <View
              style={[
                styles.gaugePeakMarker,
                { width: `${peakToBountyRatio * 100}%` },
              ]}
            />
            {/* Current RSS Fill */}
            <View
              style={[
                styles.gaugeFill,
                { width: `${rssToBountyRatio * 100}%` },
                !withinRamLimit && styles.gaugeFillCrimson,
              ]}
            />
          </View>
          <View style={styles.gaugeScaleRow}>
            <Text style={styles.gaugeScaleText}>0</Text>
            <Text style={styles.gaugeScaleText}>{formatGB(ramScale / 2, lang)}</Text>
            <Text style={styles.gaugeScaleText}>{formatGB(ramScale, lang)}</Text>
          </View>
        </View>

        {/* Comparative Hardware Telemetry Rows */}
        <View style={styles.statsTable}>
          <TelemetryRow
            label={t("usageStats.current")}
            value={formatGB(appRss, lang)}
            highlight={kc.accentText}
          />
          <TelemetryRow
            label={t("usageStats.peakSession")}
            value={formatGB(appPeakRss, lang)}
            highlight={withinRamLimit ? kc.accentText : kc.dangerText}
          />
          {identity ? <TelemetryRow label={t("usageStats.device")} value={deviceLabel(identity)} /> : null}
          {identity && chipLabel(identity) ? <TelemetryRow label={t("usageStats.chip")} value={chipLabel(identity) as string} /> : null}
          {identity ? <TelemetryRow label={t("usageStats.android")} value={androidLabel(identity)} /> : null}
          {identity && abiLabel(identity) ? <TelemetryRow label={t("usageStats.abi")} value={abiLabel(identity) as string} /> : null}
          <TelemetryRow
            label={t("usageStats.deviceRam")}
            value={
              deviceTotalRam <= 0
                ? t("usageStats.detecting")
                : advertisedRamGb(ramInfo?.advertisedBytes ?? 0) !== null
                  ? t("usageStats.deviceRamDetail", {
                      advertised: `${formatDecimal(advertisedRamGb(ramInfo?.advertisedBytes ?? 0) ?? 0, lang, 1)} GB`,
                      usable: formatGB(deviceTotalRam, lang),
                    })
                  : t("usageStats.deviceRamUsable", { usable: formatGB(deviceTotalRam, lang) })
            }
          />
          {cpuLabel ? <TelemetryRow label={t("usageStats.cpu")} value={cpuLabel} /> : null}
          {acceleratorLabels(accelDevices, (k) => t(k)).map((label, i) => (
            <TelemetryRow key={`accel${i}`} label={t("usageStats.accel")} value={label} />
          ))}
          {diskTotal > 0 ? (
            <TelemetryRow
              label={t("usageStats.disk")}
              value={t("usageStats.diskValue", { free: formatGB(storage.freeDeviceBytes, lang), total: formatGB(diskTotal, lang) })}
            />
          ) : null}
          {ramInfo && ramInfo.swapTotalBytes > 0 ? (
            <TelemetryRow
              label={t("usageStats.swap")}
              value={t("usageStats.swapValue", { free: formatGB(ramInfo.swapFreeBytes, lang), total: formatGB(ramInfo.swapTotalBytes, lang) })}
            />
          ) : null}
          <TelemetryRow
            label={t("usageStats.headroom")}
            // 0.1.118: margen = la RAM del aparato que el pico de NIDO
            // dejó sin usar (antes: 12 GB menos el pico).
            value={deviceTotalRam > 0 ? formatGB(Math.max(0, deviceTotalRam - appPeakRss), lang) : t("usageStats.detecting")}
            highlight={kc.accentText}
          />
        </View>
      </View>

      {/* SECTION 2: DISK STORAGE BREAKDOWN (CORPUS VS GGUF VS FREE) */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={styles.cardTitleRow}>
            <NidoIcon name="download" size={16} />
            <Text style={styles.cardTitle}>{t("usageStats.storageTitle")}</Text>
          </View>
          <View
            style={[
              styles.statusPill,
              withinStorageLimit ? styles.statusPillEmerald : styles.statusPillCrimson,
            ]}
          >
            <Text
              style={[
                styles.statusPillText,
                withinStorageLimit ? styles.statusTextEmerald : styles.statusTextCrimson,
              ]}
            >
              {t("usageStats.appTotal", { size: formatGB(storage.totalAppBytes, lang) })}
            </Text>
          </View>
        </View>

        {/* Segmented Progress Bar */}
        <View style={styles.segmentedBarContainer}>
          <View style={styles.segmentedBarTrack}>
            {/* GGUF Weights Segment */}
            <View style={[styles.segmentGguf, { width: `${Math.max(ggufPct, 2)}%` }]} />
            {/* Corpus Index Segment */}
            <View style={[styles.segmentCorpus, { width: `${Math.max(corpusPct, 1)}%` }]} />
            {/* Other / Embeddings Segment */}
            {otherPct > 0 && (
              <View style={[styles.segmentOther, { width: `${Math.max(otherPct, 1)}%` }]} />
            )}
            {appDataPct > 0 && (
              <View style={[styles.segmentOther, { backgroundColor: kc.warningIcon, width: `${Math.max(appDataPct, 1)}%` }]} />
            )}
          </View>
        </View>

        {/* Storage Legend */}
        <View style={styles.legendContainer}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: kc.accent }]} />
            <Text style={styles.legendLabel}>{t("usageStats.segModels")}</Text>
            <Text style={styles.legendValue}>{formatMB(storage.ggufBytes, lang)}</Text>
          </View>

          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: kc.accentGold }]} />
            <Text style={styles.legendLabel}>{t("usageStats.segKnowledge")}</Text>
            <Text style={styles.legendValue}>{formatMB(storage.corpusBytes, lang)}</Text>
          </View>

          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: kc.textTertiary }]} />
            <Text style={styles.legendLabel}>{t("usageStats.segSearchModel")}</Text>
            <Text style={styles.legendValue}>{formatMB(storage.otherBytes, lang)}</Text>
          </View>

          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: kc.warningIcon }]} />
            <Text style={styles.legendLabel}>{t("usageStats.segAppData")}</Text>
            <Text style={styles.legendValue}>{formatMB(storage.appDataBytes, lang)}</Text>
          </View>

          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: colors.text.dim }]} />
            <Text style={styles.legendLabel}>{t("usageStats.segFree")}</Text>
            <Text style={styles.legendValue}>
              {storage.freeDeviceBytes > 0 ? formatGB(storage.freeDeviceBytes, lang) : t("usageStats.available")}
            </Text>
          </View>
        </View>
      </View>

      {/* SECTION 3: INFERENCE TELEMETRY */}
      <View style={styles.card}>
        <View style={styles.cardTitleRow}>
          <NidoIcon name="bolt" size={16} />
          <Text style={styles.cardTitle}>{t("usageStats.lastAnswer")}</Text>
        </View>

        {stats ? (
          <View style={styles.statsTable}>
            {/* 0.1.118: una respuesta sin tokens del modelo (una
                herramienta o la base de conocimiento contestó sola)
                enseñaba «0.0 tok/s» y «0 ms» como si fueran medidas. */}
            {stats.tokensGenerated === 0 ? (
              <Text style={styles.emptyNotice}>{t("usageStats.noModelAnswer")}</Text>
            ) : null}
            <TelemetryRow
              label={t("usageStats.speed")}
              value={stats.tokensGenerated > 1 && stats.tokPerSec > 0 ? `${formatDecimal(stats.tokPerSec, lang, 1)} tok/s` : "—"}
              highlight={kc.accentText}
            />
            {/* 0.1.121: la lectura del prompt, medida por el motor, y lo
                que se ahorró gracias a la caché. */}
            {stats.tokensGenerated > 0 && stats.promptPerSec !== undefined && stats.promptPerSec > 0 ? (
              <TelemetryRow
                label={t("usageStats.promptSpeed")}
                value={`${formatDecimal(stats.promptPerSec, lang, 1)} tok/s`}
                highlight={kc.accentText}
              />
            ) : null}
            {stats.tokensGenerated > 0 && stats.promptTokens !== undefined ? (
              <TelemetryRow
                label={t("usageStats.promptTokens")}
                value={t("usageStats.promptTokensValue", {
                  read: String(stats.promptTokens),
                  cached: String(stats.cachedPromptTokens ?? 0),
                })}
              />
            ) : null}
            {/* 0.1.127: aceptación del borrador especulativo (solo si lo hubo). */}
            {stats.tokensGenerated > 0 && stats.draftProposed !== undefined && stats.draftAccepted !== undefined ? (
              <TelemetryRow
                label={t("settings.specTitle")}
                value={t("usageStats.specStats", {
                  accepted: String(stats.draftAccepted),
                  proposed: String(stats.draftProposed),
                })}
              />
            ) : null}
            <TelemetryRow
              label={t("usageStats.firstToken")}
              value={stats.tokensGenerated > 0 ? formatMs(stats.ttftMs, lang) : "—"}
              highlight={kc.accentText}
            />
            <TelemetryRow label={t("usageStats.tokensOut")} value={`${stats.tokensGenerated} tokens`} />
            <TelemetryRow label={t("usageStats.totalTime")} value={formatMs(stats.durationMs, lang)} />
            <TelemetryRow
              label={t("usageStats.peakMemQuery")}
              value={formatGB(stats.peakRssBytes, lang)}
            />
          </View>
        ) : (
          <Text style={styles.emptyNotice}>
            {t("usageStats.emptyInfer")}
          </Text>
        )}
      </View>

      {/* SECTION 3B: LAST ADAPTIVE ROUTING DECISION — only present when
          the last message actually went through runAdaptiveChat()
          (src/services/adaptiveChat.ts, Phase 9), which is itself gated
          behind the "Adaptive Routing (Experimental)" setting. Absent
          entirely for a fixed-active-model reply or Deep Research, so
          this section not appearing at all is itself informative (routing
          wasn't used for the last message), not a bug. */}
      {stats?.adaptiveRoutingUsed && (
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.cardTitleRow}>
              <NidoIcon name="compass" size={16} />
              <Text style={styles.cardTitle}>{t("usageStats.routingTitle")}</Text>
            </View>
            <View
              style={[
                styles.statusPill,
                stats.outcome === "failure" ? styles.statusPillCrimson : styles.statusPillEmerald,
              ]}
            >
              <Text
                style={[
                  styles.statusPillText,
                  stats.outcome === "failure" ? styles.statusTextCrimson : styles.statusTextEmerald,
                ]}
              >
                {(stats.outcome ?? "success").toUpperCase()}
              </Text>
            </View>
          </View>

          {stats.outcome === "failure" ? (
            <Text style={styles.emptyNotice}>
              {t("usageStats.routingFailed")}
            </Text>
          ) : (
            <View style={styles.statsTable}>
              <TelemetryRow
                label={t("usageStats.modelUsed")}
                value={MODEL_CATALOG.find((m) => m.id === stats.modelId)?.label ?? stats.modelId ?? "—"}
                highlight={colors.text.heading}
              />
              <TelemetryRow label={t("usageStats.taskType")} value={stats.taskType ?? "—"} />
              <TelemetryRow
                label={t("usageStats.retrievalUsed")}
                value={stats.retrievalUsed ? t("common.yes") : t("common.no")}
              />
              <TelemetryRow
                label={t("usageStats.switches")}
                value={`${stats.modelSwitches ?? 0}`}
              />
              <TelemetryRow
                label={t("usageStats.switchedSince")}
                value={stats.crossMessageModelSwitch ? t("common.yes") : t("common.no")}
                highlight={stats.crossMessageModelSwitch ? kc.accentText : undefined}
              />
              {stats.generationLatencyMs != null && (
                <TelemetryRow
                  label={t("usageStats.latency")}
                  value={formatMs(stats.generationLatencyMs, lang)}
                />
              )}
              {stats.reasonCodes && stats.reasonCodes.length > 0 && (
                <TelemetryRow label={t("usageStats.reasons")} value={stats.reasonCodes.join(", ")} />
              )}
            </View>
          )}
        </View>
      )}

      {/* SECTION 4: ACTIVE MODEL ARCHITECTURE */}
      <View style={styles.card}>
        <View style={styles.cardTitleRow}>
          <NidoIcon name="settings" size={16} />
          <Text style={styles.cardTitle}>{t("usageStats.engineTitle")}</Text>
        </View>

        {modelInfo ? (
          <View style={styles.statsTable}>
            <TelemetryRow
              label={t("usageStats.engineModel")}
              value={modelCatalogEntry?.label ?? modelInfo.filename}
              highlight={colors.text.heading}
            />
            <TelemetryRow label={t("usageStats.ctxWindow")} value={`${modelInfo.nCtx} tokens`} />
            {/* 0.1.121: «threads» iba en inglés en los tres idiomas. */}
            <TelemetryRow label={t("usageStats.threads")} value={t("usageStats.threadsValue", { n: modelInfo.nThreads })} />
            {modelCatalogEntry && (
              <TelemetryRow label={t("usageStats.license")} value={modelCatalogEntry.license} />
            )}
            <TelemetryRow label={t("usageStats.inference")} value="llama.cpp / llama.rn" />
          </View>
        ) : (
          <Text style={styles.emptyNotice}>{t("usageStats.emptyEngine")}</Text>
        )}
      </View>
    </View>
  );
}

function TelemetryRow({
  label,
  value,
  highlight,
}: {
  label: string;
  value: string;
  highlight?: string;
}) {
  const { colors, typography } = useTheme();
  const styles = useMemo(() => getStyles(colors, typography), [colors, typography]);
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={[styles.rowValue, highlight ? { color: highlight } : null]}>{value}</Text>
    </View>
  );
}

const getStyles = (colors: Colors, typography: Typography) => {
  const k = kitColors(colors.id);
  return StyleSheet.create({
  container: {
    gap: spacing.md,
    padding: spacing.md,
  },
  card: {
    backgroundColor: colors.bg.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border.default,
    padding: spacing.md,
    gap: spacing.md,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  cardTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  // Auditoría UI (2026-12-15): texto junto a un icono en fila; sin encogerse, al envolver se salía por la derecha.
  cardTitle: {
    flexShrink: 1,
    ...typography.ui.caption,
    color: colors.text.heading,
    fontWeight: "700",
    letterSpacing: 0.6,
    ...SPARE,
  },
  statusPill: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.xs,
    borderWidth: 1,
    gap: 5,
  },
  statusPillEmerald: {
    backgroundColor: k.accentSoft,
    borderColor: k.accent,
  },
  statusPillCrimson: {
    backgroundColor: k.dangerSoft,
    borderColor: k.danger,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusDotEmerald: {
    backgroundColor: k.accent,
  },
  statusDotCrimson: {
    backgroundColor: k.buttonDangerBg,
  },
  statusPillText: {
    ...typography.mono.xs,
    fontSize: scaledFont(typography, 12),
    fontWeight: "800",
    ...SPARE,
  },
  statusTextEmerald: {
    color: k.accentText,
  },
  statusTextCrimson: {
    color: k.dangerText,
  },
  gaugeContainer: {
    gap: 6,
  },
  gaugeHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  gaugeLabel: {
    ...typography.ui.caption,
    color: colors.text.muted,
    ...SPARE,
  },
  gaugeValue: {
    ...typography.mono.sm,
    color: colors.text.primary,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    ...SPARE,
  },
  gaugeTrack: {
    height: 10,
    backgroundColor: colors.bg.modalOverlay,
    borderRadius: radii.xs,
    overflow: "hidden",
    position: "relative",
    borderWidth: 1,
    borderColor: colors.border.default,
  },
  gaugePeakMarker: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: k.accentSoft,
  },
  gaugeFill: {
    height: "100%",
    backgroundColor: k.accent,
    borderRadius: radii.xs,
  },
  gaugeFillCrimson: {
    backgroundColor: k.buttonDangerBg,
  },
  gaugeScaleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  gaugeScaleText: {
    ...typography.ui.caption,
    color: colors.text.dim,
    ...SPARE,
  },
  statsTable: {
    backgroundColor: colors.bg.terminal,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: colors.border.subtle,
  },
  rowLabel: {
    ...typography.ui.subtext,
    color: colors.text.secondary,
    flexShrink: 1,
    ...SPARE,
  },
  rowValue: {
    ...typography.mono.sm,
    color: colors.text.heading,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    ...SPARE,
  },
  segmentedBarContainer: {
    gap: 6,
  },
  segmentedBarTrack: {
    flexDirection: "row",
    height: 12,
    backgroundColor: colors.bg.modalOverlay,
    borderRadius: radii.xs,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.border.default,
  },
  segmentGguf: {
    backgroundColor: k.accent,
    height: "100%",
  },
  segmentCorpus: {
    backgroundColor: k.accentGold,
    height: "100%",
  },
  segmentOther: {
    backgroundColor: k.textTertiary,
    height: "100%",
  },
  legendContainer: {
    gap: 6,
    paddingTop: 4,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 2,
  },
  legendLabel: {
    ...typography.ui.caption,
    color: colors.text.muted,
    flex: 1,
  },
  legendValue: {
    ...typography.mono.xs,
    color: colors.text.heading,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    ...SPARE,
  },
  emptyNotice: {
    ...typography.ui.subtext,
    color: colors.text.dim,
    fontStyle: "italic",
    paddingVertical: spacing.xs,
  },
});
};
