/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import React, { useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { meetingPointMessage } from "../../p2p/meetingPoint";
import { p2pErrorText } from "../../p2p/p2pErrorText";
import type { P2PContact } from "../../p2p/store";
import type { Place } from "../../maps/places";
import { displayLang, formatDateTime } from "../../utils/safeFormat";
import { formatShortLength } from "../../maps/distance";
import { Pressable } from "../components/Pressable";
import { kitColors } from "../kit/colors";
import { SPARE } from "../kit/theme";
import { useTheme } from "../theme";
import { calmSpacing } from "../theme/calm";
import type { Colors } from "../theme/colors";
import type { Typography } from "../theme/typography";
import { placeTitle } from "./PlacesPanel";

/**
 * Mandar un punto del mapa a un contacto (2026-12-21, el dueño: «para
 * encontrarse en un mismo punto»). Sale como un mensaje NIDO: cifrado, sin
 * internet, y si esa persona no está cerca espera en la cola. Va en su sitio
 * de la pantalla, con lo que se envía dicho antes de tocar un nombre.
 */
export interface PointToShare {
  place: Place;
  /**
   * Dónde estás tú ahora, solo si lo pides: con el margen de error del GPS, y
   * si esa posición sigue siendo la de ahora. Sin ella no se manda: iría a
   * parar a otro sitio.
   */
  mine?: { accuracyM: number; live: boolean };
}

export function SharePoint({ what, onClose }: { what: PointToShare; onClose: () => void }) {
  const { colors, typography } = useTheme();
  const styles = useMemo(() => getStyles(colors, typography), [colors, typography]);
  const { t, i18n } = useTranslation();
  const [contacts, setContacts] = useState<P2PContact[] | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const busy = useRef(false);
  const waiting = what.mine?.live === false;
  const off = sending || waiting;

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const { listContacts } = await import("../../p2p/store");
        const list = (await listContacts()).filter((c) => !c.blockedAt);
        if (alive) setContacts(list);
      } catch (e) {
        console.warn(`[maps] contactos: ${e instanceof Error ? e.message : String(e)}`);
        if (alive) setContacts([]);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const send = async (contact: P2PContact) => {
    if (busy.current || waiting) return;
    busy.current = true;
    setSending(true);
    const { place, mine } = what;
    const name = mine || place.kind === "pin" ? "" : placeTitle(place, (k) => t(k));
    // Con la hora dentro: si espera en la cola, quien lo lea sabe de cuándo es.
    const note = mine
      ? t("mapScreen.share.here", {
          length: formatShortLength(Math.max(1, mine.accuracyM), displayLang(i18n.language)),
          when: formatDateTime(Date.now(), displayLang(i18n.language)),
        })
      : name
        ? t("mapScreen.share.meet", { name })
        : t("mapScreen.share.meetPin");
    try {
      const { getSharedNidoMessenger } = await import("../../services/nidoMessenger");
      const messenger = getSharedNidoMessenger();
      await messenger.ensureIdentity();
      const { queued } = await messenger.sendChat(contact.name, meetingPointMessage(note, { lat: place.lat, lon: place.lon, name }));
      setStatus(t(queued ? "mapScreen.share.queued" : "mapScreen.share.sent", { name: contact.name }));
    } catch (e) {
      setStatus(p2pErrorText(e, (k, vars) => (vars ? t(k, vars) : t(k))));
    } finally {
      busy.current = false;
      setSending(false);
    }
  };

  return (
    <View style={styles.card} testID="map-share">
      <Text style={styles.title} accessibilityRole="header">{t("mapScreen.share.title")}</Text>
      <Text style={styles.muted}>{t(what.mine ? "mapScreen.share.whatMine" : "mapScreen.share.what")}</Text>
      {waiting ? <Text style={styles.body} accessibilityLiveRegion="polite">{t("mapScreen.share.wait")}</Text> : null}
      {contacts?.length === 0 ? <Text style={styles.body}>{t("mapScreen.share.none")}</Text> : null}
      {contacts && contacts.length > 0 ? (
        <View style={styles.people}>
          {contacts.map((c) => (
            <Pressable
              key={c.pkHex}
              onPress={() => void send(c)}
              disabled={off}
              style={[styles.person, off && styles.off]}
              accessibilityRole="button"
              accessibilityState={{ disabled: off }}
              accessibilityLabel={`${t("mapScreen.share.to", { name: c.name })}${c.verified ? "" : t("nido.unverifiedSuffix")}`}
            >
              <Text style={styles.personText}>
                {c.name}
                {c.verified ? "" : t("nido.unverifiedSuffix")}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {status ? <Text style={styles.body} accessibilityLiveRegion="polite">{status}</Text> : null}
      <Pressable onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel={t("common.done")}>
        <Text style={styles.personText}>{t("common.done")}</Text>
      </Pressable>
    </View>
  );
}

const getStyles = (colors: Colors, typography: Typography) => {
  const k = kitColors(colors.id);
  return StyleSheet.create({
    card: {
      padding: calmSpacing.comfortable,
      borderRadius: 16,
      gap: calmSpacing.cozy,
      borderWidth: 1,
      borderColor: colors.border.default,
      backgroundColor: colors.bg.cardElevated,
    },
    title: { ...typography.ui.title, color: colors.text.heading },
    muted: { ...typography.ui.caption, color: colors.text.secondary },
    body: { ...typography.ui.body, color: colors.text.primary },
    people: { flexDirection: "row", flexWrap: "wrap", gap: calmSpacing.tight },
    person: {
      minHeight: 48,
      justifyContent: "center",
      paddingHorizontal: calmSpacing.comfortable,
      borderRadius: 9999,
      backgroundColor: k.accentSoft,
    },
    personText: { ...typography.ui.caption, color: k.accentText, fontWeight: "700", ...SPARE },
    off: { opacity: 0.5 },
    close: { minHeight: 48, justifyContent: "center", alignSelf: "flex-start", paddingHorizontal: calmSpacing.tight },
  });
};
