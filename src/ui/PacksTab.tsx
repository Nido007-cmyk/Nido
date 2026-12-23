/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * PacksTab — UI para Pack Sharing NIDO↔NIDO en producción.
 *
 * Se suscribe a packShareService y renderiza:
 * - Packs disponibles para compartir (del knowledgePacks)
 * - Transferencias activas (PackShareCard)
 *
 * Es el wiring real que faltaba: antes packSharing tenía cero callers en UI.
 */

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from "react-native";
import { Alert } from "./kit/alert";
import { useTranslation } from "react-i18next";
import { useTheme } from "./theme";
import { kitColors } from "./kit/colors";
import type { Colors } from "./theme/colors";
import { calmSpacing } from "./theme/calm";
import { spacing, radii } from "./theme/spacing";
import { EmptyState } from "./components/calm/EmptyState";
import { PackShareCard } from "./components/calm/PackShareCard";
import { NidoIcon } from "./components/icons/NidoIcon";
import {
  packShareService,
  type PackTransferInfo,
  type PackShareEvent,
} from "../p2p/packShareService";
import { knowledgePacks } from "../rag/packs";
import { installedFileShares } from "../p2p/packShareApp";
import { fileShareable } from "../p2p/packShareFiles";
import { displayLang, formatBytes } from "../utils/safeFormat";
import { useTransferAwake } from "./useTransferAwake";
import type { CatalogModel } from "../models/manifest";
import { catalogName } from "../models/catalogName";
import { catalogDescription } from "../models/catalogDescription";

/** A partir de aquí se avisa de que tarda y de que puede cortarse sin perder nada. */
const LARGE_TRANSFER_BYTES = 50 * 1024 * 1024;

interface PeerOption {
  pkHex: string;
  name: string;
}

interface Props {
  /** Peers disponibles (de NidoScreen). */
  peers: PeerOption[];
  /** Nombre de un peer por su pkHex. */
  getPeerName: (pkHex: string) => string;
}

export function PacksTab({ peers, getPeerName }: Props) {
  const { colors, typography: typo } = useTheme();
  const kc = kitColors(colors.id);
  const styles = useMemo(() => getStyles(colors), [colors]);
  const { t, i18n } = useTranslation();
  const lang = displayLang(i18n.language);
  const [transfers, setTransfers] = useState<PackTransferInfo[]>(() =>
    packShareService.listTransfers()
  );
  const [packs, setPacks] = useState<CatalogModel[]>([]);
  const [processingId, setProcessingId] = useState<string | null>(null);
  /**
   * T-13 (M-23): remitentes con una oferta retenida por la huella sin
   * comparar. La oferta no creó sesión (no aparece en transferencias);
   * este aviso es su única superficie, y dice el paso que falta.
   */
  const [heldSenders, setHeldSenders] = useState<string[]>([]);

  const refresh = useCallback(() => {
    setTransfers(packShareService.listTransfers());
  }, []);

  const loadPacks = useCallback(async () => {
    try {
      // Los mapas y los paquetes grandes solo salen si están en este teléfono.
      const list = await knowledgePacks();
      const files = await installedFileShares().catch(() => []); // silencio-justificado: sin esa lista quedan los paquetes de siempre
      setPacks([...files, ...list.filter((p) => !fileShareable(list, p.id))]);
    } catch {
      setPacks([]);
    }
  }, []);

  useEffect(() => {
    loadPacks();
    const unsubscribe = packShareService.subscribe((event: PackShareEvent) => {
      if (event.type === "offer_held_unverified") {
        setHeldSenders((prev) =>
          prev.includes(event.senderPkHex) ? prev : [...prev, event.senderPkHex],
        );
      }
      refresh();
    });
    const interval = setInterval(() => {
      packShareService.pruneTerminal();
      refresh();
    }, 60000);
    return () => {
      unsubscribe();
      clearInterval(interval);
    };
  }, [refresh, loadPacks]);

  const handleSharePack = useCallback(
    async (packId: string) => {
      // PACKS-2026-10-10: decir la verdad. Si el servicio no está conectado
      // (desde 0.1.55 lo conecta NidoScreen al arrancar la identidad), se
      // dice.
      // Antes, cualquier intento terminaba en "Verifica la conexión con el
      // peer", aunque la conexión estuviera bien.
      if (!packShareService.isReady()) {
        Alert.alert(t("packshare.unavailableTitle"), t("packshare.unavailableMessage"));
        return;
      }
      if (peers.length === 0) {
        Alert.alert(t("packshare.noPeersTitle"), t("packshare.noPeersMessage"));
        return;
      }
      // Un solo contacto conectado: directo. Con varios (0.1.55), se elige
      // (Android admite dos opciones más «Cancelar» en un aviso).
      let peer = peers[0];
      if (peers.length > 1) {
        const chosen = await new Promise<PeerOption | null>((resolve) => {
          Alert.alert(
            t("packshare.choosePeerTitle"),
            undefined,
            [
              ...peers.slice(0, 2).map((p) => ({ text: p.name, onPress: () => resolve(p) })),
              { text: t("packshare.cancel"), style: "cancel" as const, onPress: () => resolve(null) },
            ],
            { cancelable: true, onDismiss: () => resolve(null) },
          );
        });
        if (!chosen) return;
        peer = chosen;
      }
      setProcessingId(packId);
      try {
        const sessionId = await packShareService.offerPack(packId, peer.pkHex);
        if (!sessionId) {
          Alert.alert(t("packshare.offerFailedTitle"), t("packshare.offerFailedMessage"));
        }
      } catch {
        // 0.1.55: la oferta no salió (contacto sin conexión).
        Alert.alert(t("packshare.offerFailedTitle"), t("packshare.offerFailedMessage"));
      } finally {
        setProcessingId(null);
        refresh();
      }
    },
    [peers, t, refresh]
  );

  const handleAccept = useCallback(
    async (transfer: PackTransferInfo) => {
      setProcessingId(transfer.sessionId);
      try {
        await packShareService.acceptOffer(transfer.sessionId);
      } finally {
        setProcessingId(null);
        refresh();
      }
    },
    [refresh]
  );

  const handleDecline = useCallback(
    async (transfer: PackTransferInfo) => {
      setProcessingId(transfer.sessionId);
      try {
        await packShareService.declineOffer(transfer.sessionId);
      } finally {
        setProcessingId(null);
        refresh();
      }
    },
    [refresh]
  );

  const handleCancel = useCallback(
    async (transfer: PackTransferInfo) => {
      setProcessingId(transfer.sessionId);
      try {
        if (transfer.direction === "send") {
          await packShareService.cancelSend(transfer.sessionId);
        } else {
          await packShareService.declineOffer(transfer.sessionId);
        }
      } finally {
        setProcessingId(null);
        refresh();
      }
    },
    [refresh]
  );

  const activeTransfers = transfers.filter(
    (tr) => tr.state !== "complete" && tr.state !== "declined" && tr.state !== "cancelled"
  );
  const moving = activeTransfers.some(
    (tr) => !tr.waiting && (tr.state === "sending" || tr.state === "receiving" || tr.state === "verifying")
  );
  useTransferAwake(moving);
  const pastTransfers = transfers.filter(
    (tr) => tr.state === "complete" || tr.state === "declined" || tr.state === "cancelled"
  );

  return (
    <ScrollView style={styles.container} testID="packs-tab">
      {/* T-13 (M-23): ofertas retenidas por la huella sin comparar. */}
      {heldSenders.map((senderPkHex) => {
        const name = getPeerName(senderPkHex);
        return (
          <Text key={senderPkHex} style={[typo.ui.body, styles.emptyText]}>
            {name && name !== senderPkHex
              ? t("packshare.offerHeldUnverified", { name })
              : t("packshare.offerHeldUnverifiedGeneric")}
          </Text>
        );
      })}
      <Text style={[typo.ui.title, styles.sectionTitle]}>{t("packshare.availablePacks")}</Text>
      {packs.length === 0 ? (
        <Text style={[typo.ui.body, styles.emptyText]}>{t("packshare.noPacks")}</Text>
      ) : (
        packs.map((pack) => (
          <View key={pack.id} style={styles.packRow}>
            <View style={styles.packInfo}>
              <Text style={[typo.ui.body, styles.packName]}>
                {catalogName(t, pack)}
              </Text>
              <Text style={[typo.ui.caption, styles.packMeta]}>
                {catalogDescription(t, pack) || t("packshare.noDescription")}
              </Text>
              <Text style={[typo.ui.caption, styles.packMeta]}>{formatBytes(pack.sizeBytes, lang)}</Text>
            </View>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={t("packshare.share")}
              style={styles.shareButton}
              onPress={() => handleSharePack(pack.id)}
              disabled={processingId === pack.id}
              testID={`packshare-share-${pack.id}`}
            >
              <NidoIcon name="external" size={16} color={kc.buttonPrimaryText} />
              <Text style={[typo.ui.body, styles.shareText]}>{t("packshare.share")}</Text>
            </TouchableOpacity>
          </View>
        ))
      )}

      {activeTransfers.length > 0 && (
        <>
          <Text style={[typo.ui.title, styles.sectionTitle]}>{t("packshare.activeTransfers")}</Text>
          {activeTransfers.some((tr) => tr.sizeBytes >= LARGE_TRANSFER_BYTES) && (
            <Text style={[typo.ui.caption, styles.emptyText]}>{t("packshare.largeHint")}</Text>
          )}
          {activeTransfers.map((transfer) => (
            <PackShareCard
              key={transfer.sessionId}
              transfer={transfer}
              peerName={getPeerName(transfer.peerPkHex)}
              onAccept={() => handleAccept(transfer)}
              onDecline={() => handleDecline(transfer)}
              onCancel={() => handleCancel(transfer)}
              processing={processingId === transfer.sessionId}
            />
          ))}
        </>
      )}

      {pastTransfers.length > 0 && (
        <>
          <Text style={[typo.ui.title, styles.sectionTitle]}>{t("packshare.history")}</Text>
          {pastTransfers.map((transfer) => (
            <PackShareCard
              key={transfer.sessionId}
              transfer={transfer}
              peerName={getPeerName(transfer.peerPkHex)}
            />
          ))}
        </>
      )}

      {transfers.length === 0 && packs.length === 0 && (
        <EmptyState
          title={t("packshare.emptyTitle")}
          description={t("packshare.emptyMessage")}
          mascotRole="connection"
        />
      )}
    </ScrollView>
  );
}

function getStyles(colors: Colors) {
  const k = kitColors(colors.id);
  return StyleSheet.create({
    container: {
      flex: 1,
      paddingHorizontal: calmSpacing.comfortable,
    },
    sectionTitle: {
      color: colors.text.primary,
      marginTop: spacing.lg,
      marginBottom: spacing.sm,
    },
    emptyText: {
      color: colors.text.secondary,
      fontStyle: "italic",
      marginBottom: spacing.md,
    },
    packRow: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.bg.card,
      borderRadius: radii.md,
      padding: spacing.sm,
      marginBottom: spacing.xs,
      borderWidth: 1,
      borderColor: colors.border.default,
    },
    packInfo: {
      flex: 1,
      marginRight: spacing.sm,
    },
    packName: {
      color: colors.text.primary,
      fontWeight: "600",
    },
    packMeta: {
      color: colors.text.secondary,
      marginTop: 2,
    },
    shareButton: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: k.buttonPrimaryBg,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radii.md,
      gap: spacing.xs,
    },
    shareText: {
      color: k.buttonPrimaryText,
      fontWeight: "600",
    },
  });
}
