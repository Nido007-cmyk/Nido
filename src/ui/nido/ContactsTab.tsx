/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Pestaña «Contactos» de NIDO: emparejar, conectar y gestionar contactos.
 * Antes en línea en NidoScreen; se llama en el mismo render.
 */

import { View, Text, ScrollView, ActivityIndicator, Linking } from "react-native";
import { Pressable } from "../components/Pressable";
import { PrivateTextInput as TextInput } from "../components/PrivateTextInput";
import { showSecureAlert } from "nido-secure-dialog";
import { RelayCard } from "../RelayCard";
import { setContactBlocked, savePeerReport } from "../../p2p/store";
import { buildPeerReportMailto } from "../../p2p/reportPeer";
import { openReportThenMark } from "../reportAnswer";
import { APP_VERSION } from "../../security/backup";
import type { Colors } from "../theme/colors";
import type { NidoScreenStyles } from "../NidoScreen.styles";
import type { Dispatch, RefObject, SetStateAction } from "react";
import { type P2PContact } from "../../p2p/store";
import { QrGrid } from "./QrGrid";
import { NidoIcon } from "../components/icons/NidoIcon";
import type { NoticeSetter } from "./nidoScreenModel";
import type { useTranslation } from "react-i18next";
import type { NidoMessenger } from "../../p2p/messenger";
import { kitColors } from "../kit/colors";

type TFunction = ReturnType<typeof useTranslation>["t"];
type I18nInstance = ReturnType<typeof useTranslation>["i18n"];

export interface ContactsTabContext {
  styles: NidoScreenStyles;
  t: TFunction;
  myCode: string;
  identityError: string | null;
  bootstrapIdentity: () => Promise<void>;
  fingerprint: string;
  copy: (value: string, label: string) => Promise<void>;
  pairText: string;
  setPairText: Dispatch<SetStateAction<string>>;
  setPairError: Dispatch<SetStateAction<string | null>>;
  colors: Colors;
  pairError: string | null;
  handlePair: () => Promise<void>;
  pairBusy: boolean;
  contacts: P2PContact[];
  revokedPks: Set<string>;
  online: Set<string>;
  connecting: string | null;
  v4Pks: Set<string> | null;
  handleConnectPaired: (pkHex: string, name: string) => Promise<boolean>;
  handleVerifyContact: (c: P2PContact) => Promise<void>;
  loadContacts: () => Promise<void>;
  setNotice: NoticeSetter;
  mRef: RefObject<NidoMessenger>;
  setRevokedPks: Dispatch<SetStateAction<Set<string>>>;
  p2pErr: (e: unknown) => string;
  reportedPks: Set<string>;
  i18n: I18nInstance;
  setReportedPks: Dispatch<SetStateAction<Set<string>>>;
}

export function renderContactsTab(ctx: ContactsTabContext) {
  const {
    styles,
    t,
    myCode,
    identityError,
    bootstrapIdentity,
    fingerprint,
    copy,
    pairText,
    setPairText,
    setPairError,
    colors,
    pairError,
    handlePair,
    pairBusy,
    contacts,
    revokedPks,
    online,
    connecting,
    v4Pks,
    handleConnectPaired,
    handleVerifyContact,
    loadContacts,
    setNotice,
    mRef,
    setRevokedPks,
    p2pErr,
    reportedPks,
    i18n,
    setReportedPks,
  } = ctx;
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.cardTitle}>{t("nido.myCodeTitle")}</Text>
        <Text style={styles.paragraph}>{t("nido.myCodeBody")}</Text>
        {myCode ? (
          <QrGrid text={myCode} />
        ) : identityError ? (
          <View>
            <Text style={styles.paragraph}>{t("nido.identityError", { error: identityError })}</Text>
            <Pressable
              onPress={() => void bootstrapIdentity()}
              style={styles.secondaryBtn}
              accessibilityRole="button"
              accessibilityLabel={t("common.retry")}
            >
              <Text style={styles.secondaryBtnText}>{t("common.retry")}</Text>
            </Pressable>
          </View>
        ) : (
          <ActivityIndicator />
        )}
        <Text style={styles.fingerprint}>{fingerprint}</Text>
        <Pressable
          onPress={() => void copy(myCode, t("nido.codeLabel"))}
          style={styles.secondaryBtn}
        accessibilityRole="button"
        accessibilityLabel={t("nido.copyCode")}
        >
          <NidoIcon name="copy" size={16} color={colors.text.secondary} />
          <Text style={styles.secondaryBtnText}>{t("nido.copyCode")}</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.cardTitle}>{t("nido.pairTitle")}</Text>
        <Text style={styles.paragraph}>{t("nido.pairBody")}</Text>
        <TextInput
          style={[styles.input, styles.pairInput]}
          value={pairText}
          maxLength={2000}
          onChangeText={(v) => {
            setPairText(v);
            setPairError(null);
          }}
          placeholder={t("nido.pairPlaceholder")}
          placeholderTextColor={colors.text.muted}
          autoCapitalize="none"
          autoCorrect={false}
          multiline
        />
        {pairError ? (
          <View style={styles.linkErrorRow}>
            <NidoIcon name="warning" size={14} color={kitColors(colors.id).warningText} />
            <Text style={[styles.error, { flexShrink: 1 }]}>{pairError}</Text>
          </View>
        ) : null}
        <Pressable
          onPress={handlePair}
          disabled={pairBusy || !pairText.trim()}
          style={[styles.primaryBtn, (pairBusy || !pairText.trim()) && styles.btnDisabled]}
        accessibilityRole="button"
        accessibilityLabel={t("nido.pairButton")}
        >
          {pairBusy ? (
            <ActivityIndicator size="small" color={colors.text.primary} />
          ) : (
            <Text style={styles.primaryBtnText}>{t("nido.pairButton")}</Text>
          )}
        </Pressable>
      </View>

      <RelayCard />

      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.cardTitle}>
          {t("nido.pairedCount", { count: contacts.length })}
        </Text>
        {contacts
          .filter((c) => !revokedPks.has(c.pkHex.toLowerCase()))
          .map((c) => {
          const isOnline = online.has(c.pkHex.toLowerCase());
          const isConnectingThis =
            connecting === `paired:${c.pkHex.toLowerCase()}`;
          return (
            <View key={c.pkHex} style={styles.contactCard}>
              {/* Foto del dueño (0.1.151): la tarjeta tenía el nombre en una
                  columna estrecha y seis botones alrededor. Ahora: cabecera
                  con inicial, nombre y estado; la clave en su línea; y los
                  botones por grupos (usar, gestionar, quitar), a lo ancho. */}
              <View style={styles.contactHeader}>
                <View style={[styles.contactAvatar, { borderColor: isOnline ? kitColors(colors.id).accent : colors.border.default }]}>
                  <Text style={styles.contactAvatarText}>{(c.name.trim()[0] ?? "?").toUpperCase()}</Text>
                </View>
                <View style={styles.contactInfo}>
                  <Text style={styles.contactName}>{c.name}</Text>
                  <View style={styles.contactStatusRow}>
                    <View
                      style={[
                        styles.statusDot,
                        { backgroundColor: isOnline ? kitColors(colors.id).accent : colors.text.dim },
                      ]}
                    />
                    <Text style={styles.contactSub}>
                      {isOnline ? t("nido.online") : t("nido.offline")}
                      {c.verified ? t("nido.verifiedSuffix") : t("nido.unverifiedSuffix")}
                    </Text>
                  </View>
                </View>
              </View>
              <Text style={styles.contactKey} selectable>
                {c.pkHex.slice(0, 16)}…
              </Text>
              {v4Pks && !v4Pks.has(c.pkHex.toLowerCase()) ? (
                <Text style={styles.contactSub}>{t("nido.oldNidoWarning")}</Text>
              ) : null}
              <View style={styles.contactActions}>
                {/* BUG-5-2026-10-06: botón para conectar probando MACs */}
                {!isOnline && (
                  <Pressable
                    onPress={() => void handleConnectPaired(c.pkHex, c.name)}
                    disabled={connecting !== null}
                    style={[
                      styles.smallBtn,
                      connecting !== null && styles.btnDisabled,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={t("nido.connectPaired", {
                      name: c.name,
                    })}
                  >
                    <Text style={styles.smallBtnText}>
                      {isConnectingThis
                        ? t("nido.connecting")
                        : t("nido.connect")}
                    </Text>
                  </Pressable>
                )}
                {/* Lecciones de Signal/Briar (2026-10-29): comparar la huella. */}
                {!c.verified && (
                  <Pressable
                    onPress={() => void handleVerifyContact(c)}
                    style={styles.smallBtn}
                    accessibilityRole="button"
                    accessibilityLabel={t("nido.verifyContact", { name: c.name })}
                  >
                    <Text style={styles.smallBtnText}>{t("nido.verify")}</Text>
                  </Pressable>
                )}
              </View>
              <View style={styles.contactActions}>
                {/* Cierre Play (tanda 2): bloquear / desbloquear (política
                    de contenido entre usuarios). Bloquear no borra la
                    conversación: corta la llegada y el envío. */}
                <Pressable
                  onPress={async () => {
                    const blocking = !c.blockedAt;
                    const ok = await showSecureAlert({
                      title: t(blocking ? "nido.blockTitle" : "nido.unblockTitle", { name: c.name }),
                      message: t(blocking ? "nido.blockConfirm" : "nido.unblockConfirm"),
                      cancelLabel: t("common.cancel"),
                      confirmLabel: t(blocking ? "nido.block" : "nido.unblock"),
                      danger: blocking,
                      cancelable: true,
                    });
                    if (ok) {
                      try {
                        await setContactBlocked(c.pkHex, blocking);
                        await loadContacts();
                        setNotice(t(blocking ? "nido.blocked" : "nido.unblocked", { name: c.name }));
                      } catch {
                        setNotice(t("nido.blockFailed"));
                      }
                    }
                  }}
                  style={[styles.smallBtn, styles.contactBtnQuiet]}
                  accessibilityRole="button"
                  accessibilityLabel={t(c.blockedAt ? "nido.unblockContact" : "nido.blockContact", { name: c.name })}
                >
                  <Text style={[styles.smallBtnText, styles.contactBtnQuietText]}>
                    {t(c.blockedAt ? "nido.unblock" : "nido.block")}
                  </Text>
                </Pressable>
                {/* Cierre Play (tanda 2): denunciar al contacto. Marca
                    local en este teléfono + borrador de correo que el
                    usuario revisa y envía si quiere (sin mensajes). */}
                <Pressable
                  onPress={async () => {
                    if (reportedPks.has(c.pkHex.toLowerCase())) {
                      setNotice(t("nido.reportedAlready", { name: c.name }));
                      return;
                    }
                    const ok = await showSecureAlert({
                      title: t("nido.reportTitle", { name: c.name }),
                      message: t("nido.reportConfirm"),
                      cancelLabel: t("common.cancel"),
                      confirmLabel: t("nido.report"),
                      cancelable: true,
                    });
                    if (ok) {
                      // Auditoría de Claude (cierre Play, tanda 2): la marca
                      // de denuncia solo cuando el borrador se abrió. Sin app
                      // de correo, el contacto no queda como «Denunciado» y
                      // se puede volver a intentar.
                      const url = buildPeerReportMailto({
                        contactName: c.name,
                        peerPkHex: c.pkHex,
                        lang: i18n.language,
                        version: APP_VERSION,
                      });
                      await openReportThenMark({
                        open: () => Linking.openURL(url),
                        mark: async () => {
                          try {
                            await savePeerReport(c.pkHex);
                            setReportedPks((prev) => new Set(prev).add(c.pkHex.toLowerCase()));
                            setNotice(t("nido.reported", { name: c.name }));
                          } catch {
                            setNotice(t("nido.reportFailed"));
                          }
                        },
                        onNoMail: () => setNotice(t("nido.reportNoMail")),
                      });
                    }
                  }}
                  style={[styles.smallBtn, styles.contactBtnQuiet]}
                  accessibilityRole="button"
                  accessibilityLabel={t("nido.reportContact", { name: c.name })}
                >
                  <Text style={[styles.smallBtnText, styles.contactBtnQuietText]}>
                    {reportedPks.has(c.pkHex.toLowerCase())
                      ? t("nido.reportDone")
                      : t("nido.report")}
                  </Text>
                </Pressable>
              </View>
              <View style={[styles.contactActions, styles.contactDanger]}>
                {/* FIX 2026-10-09 (CR-4): revocar contacto */}
                <Pressable
                  onPress={async () => {
                    const ok = await showSecureAlert({
                      title: t("nido.revokeTitle", { name: c.name }),
                      message: t("nido.revokeConfirm"),
                      cancelLabel: t("common.cancel"),
                      confirmLabel: t("nido.revoke"),
                      danger: true,
                      cancelable: true,
                    });
                    if (ok) {
                      try {
                        await mRef.current.revokePeer(c.pkHex);
                        setRevokedPks((prev) => new Set(prev).add(c.pkHex.toLowerCase()));
                        setNotice(t("nido.revoked", { name: c.name }));
                      } catch (e) {
                        setNotice(
                          e instanceof Error ? p2pErr(e) : t("nido.revokeFailed")
                        );
                      }
                    }
                  }}
                  style={[styles.smallBtn, styles.revokeBtn, styles.contactBtnNoIndent]}
                  accessibilityRole="button"
                  accessibilityLabel={t("nido.revokeContact", { name: c.name })}
                >
                  <Text style={[styles.smallBtnText, styles.revokeBtnText]}>
                    {t("nido.revoke")}
                  </Text>
                </Pressable>
                {/* U4: eliminar el contacto y su conversación. */}
                <Pressable
                  onPress={async () => {
                    const ok = await showSecureAlert({
                      title: t("nido.deleteContactTitle", { name: c.name }),
                      message: t("nido.deleteContactConfirm"),
                      cancelLabel: t("common.cancel"),
                      confirmLabel: t("common.delete"),
                      danger: true,
                      cancelable: true,
                    });
                    if (ok) {
                      try {
                        await mRef.current.removeContact(c.pkHex);
                        await loadContacts();
                        setNotice(t("nido.contactDeleted", { name: c.name }));
                      } catch (e) {
                        setNotice(
                          e instanceof Error ? p2pErr(e) : t("nido.deleteContactFailed")
                        );
                      }
                    }
                  }}
                  style={[styles.smallBtn, styles.revokeBtn, styles.contactBtnNoIndent]}
                  accessibilityRole="button"
                  accessibilityLabel={t("nido.deleteContactLabel", { name: c.name })}
                >
                  <Text style={[styles.smallBtnText, styles.revokeBtnText]}>
                    {t("common.delete")}
                  </Text>
                </Pressable>
              </View>
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
}
