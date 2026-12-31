/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * «NIDO de mano en mano»: pasar la app, los modelos y las guías a un teléfono
 * que está al lado, sin internet, y recibirlos en el otro.
 *
 * Nada empieza solo: el que da crea la Wi-Fi con un toque y la ve encendida; el
 * que recibe elige qué se lleva. Al salir de la pantalla todo se apaga.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { BackHandler, KeyboardAvoidingView, Linking, PermissionsAndroid, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { readRamSnapshot } from "../inference/ramBudget";
import { catalogName } from "../models/catalogName";
import { defaultLlmForDevice, defaultLlmForRam } from "../models/defaultModel";
import { inOrder, localAddress, spaceNeeded, searchModelFrom, suggested, wifiQr, type PageText } from "../models/handoff";
import {
  dropReceived,
  findGiver,
  freeSpace,
  HandoffError,
  receive,
  startGiving,
  stopGiving,
  stopReceiving,
  watchGiving,
  whatToGive,
  type FindError,
  type Found,
  type GiveError,
  type Giving,
  type Offering,
} from "../models/handoffSession";
import type { CatalogModel } from "../models/manifest";
import { fileName, USB_SPACE_MARGIN } from "../models/usbImport";
import { defaultEmbeddingIdForLanguage, embeddingIdForPack } from "../rag/packVariants";
import { displayLang, formatBytes } from "../utils/safeFormat";
import { askPermissions, openAndExpectReturn } from "../utils/systemDialogs";
import { NidoIcon } from "./components/icons/NidoIcon";
import { Banner } from "./kit/Banner";
import { Button } from "./kit/Button";
import { Card } from "./kit/Card";
import { Checkbox } from "./kit/Checkbox";
import { ProgressBar, Spinner } from "./kit/Progress";
import { TextField } from "./kit/TextField";
import { fontFace, space, useKit } from "./kit/theme";
import { TopBar } from "./kit/TopBar";
import { QrGrid } from "./nido/QrGrid";
import { useTransferAwake } from "./useTransferAwake";

export interface HandoffScreenProps {
  onClose: () => void;
  /** Llegó todo: NIDO lo comprueba y lo guarda, como lo que llega por USB. */
  onReceived: () => void;
  /** Un NIDO recién instalado no tiene qué dar: se abre en Recibir. */
  receiveOnly?: boolean;
}

export function HandoffScreen({ onClose, onReceived, receiveOnly = false }: HandoffScreenProps) {
  const kit = useKit();
  const { t } = useTranslation();
  const [view, setView] = useState<"home" | "give" | "receive">(receiveOnly ? "receive" : "home");
  const back = useCallback(() => {
    if (view === "home" || receiveOnly) onClose();
    else setView("home");
  }, [view, receiveOnly, onClose]);
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      back();
      return true;
    });
    return () => sub.remove();
  }, [back]);

  return (
    <View style={[styles.flex, { backgroundColor: kit.c.bgPage }]} testID="handoff-screen">
      <TopBar title={t(view === "home" ? "handoff.title" : `handoff.${view}.title`)} onBack={back} />
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <ScrollView key={view} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {view === "home" ? (
            <>
              <Text style={[kit.text("body"), { color: kit.c.textSecondary }]}>{t("handoff.intro")}</Text>
              <Choice icon="share" title={t("handoff.give.title")} body={t("handoff.give.short")} label={t("handoff.give.open")} onPress={() => setView("give")} testID="handoff-give" />
              <Choice icon="download" title={t("handoff.receive.title")} body={t("handoff.receive.short")} label={t("handoff.receive.open")} onPress={() => setView("receive")} testID="handoff-receive" />
              <Text style={[kit.text("caption"), { color: kit.c.textSecondary }]}>{t("handoff.nothingYours")}</Text>
            </>
          ) : view === "give" ? (
            <Give />
          ) : (
            <Receive onReceived={onReceived} />
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function Choice({ icon, title, body, label, onPress, testID }: { icon: "share" | "download"; title: string; body: string; label: string; onPress: () => void; testID: string }) {
  const kit = useKit();
  return (
    <Card style={styles.card}>
      <View style={styles.row}>
        <NidoIcon name={icon} size={24} color={kit.c.accentText} />
        <Text accessibilityRole="header" style={[kit.text("title"), styles.flex, { color: kit.c.textPrimary }]}>{title}</Text>
      </View>
      <Text style={[kit.text("body"), { color: kit.c.textSecondary }]}>{body}</Text>
      <Button label={label} onPress={onPress} fullWidth testID={testID} />
    </Card>
  );
}

function Step({ n, title, children }: { n: number; title: string; children?: React.ReactNode }) {
  const kit = useKit();
  return (
    <Card style={styles.card}>
      <Text accessibilityRole="header" style={[kit.text("title"), { color: kit.c.textPrimary }]}>{`${n}. ${title}`}</Text>
      {children}
    </Card>
  );
}

// ------------------------------------------------------------------ dar

/** El permiso con el que Android deja crear la Wi-Fi. "settings": ya no lo pregunta. */
async function askHotspotPermission(): Promise<"yes" | "no" | "settings"> {
  const { NEARBY_WIFI_DEVICES, ACCESS_FINE_LOCATION, ACCESS_COARSE_LOCATION } = PermissionsAndroid.PERMISSIONS;
  const wanted = Number(Platform.Version) >= 33 ? NEARBY_WIFI_DEVICES : ACCESS_FINE_LOCATION;
  // Android 12 no enseña la pregunta por la precisa sola.
  const r = await askPermissions(wanted === ACCESS_FINE_LOCATION ? [wanted, ACCESS_COARSE_LOCATION] : [wanted]);
  return r[wanted] === "granted" ? "yes" : r[wanted] === "never_ask_again" ? "settings" : "no";
}

function Give() {
  const kit = useKit();
  const { t, i18n } = useTranslation();
  const lang = displayLang(i18n.language);
  const [giving, setGiving] = useState<Giving | null>(null);
  const [offering, setOffering] = useState<Offering | null>(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<GiveError | "settings" | null>(null);
  const [sent, setSent] = useState<{ name: string; bytes: number } | null>(null);
  useTransferAwake(offering !== null);
  const text = { color: kit.c.textSecondary };

  useEffect(() => {
    let live = true;
    whatToGive().then(
      (g) => live && setGiving(g),
      (e: unknown) => {
        console.warn(`[mano en mano] ${e instanceof Error ? e.message : String(e)}`);
        if (live) setError("failed");
      },
    );
    const unwatch = watchGiving(
      (name, bytes) => live && setSent({ name, bytes }),
      () => {
        if (!live) return;
        setOffering(null);
        setError("failed");
      },
    );
    return () => {
      live = false;
      unwatch();
      void stopGiving();
    };
  }, []);

  const start = async (ownWifi: boolean) => {
    if (!giving || starting) return;
    setStarting(true);
    setError(null);
    setSent(null);
    try {
      if (ownWifi) {
        const permission = await askHotspotPermission();
        if (permission !== "yes") return setError(permission === "settings" ? "settings" : "permission");
      }
      const pages = Object.fromEntries(["es", "en", "pt"].map((l) => [l, pageText(i18n.getFixedT(l), giving, displayLang(l))]));
      // El idioma de quien da va primero: es el que sale si el navegador pide otro.
      setOffering(await startGiving(giving, ownWifi, { [lang]: pages[lang]!, ...pages }));
    } catch (e) {
      // «stopped»: la persona salió mientras encendía; no hay error que enseñar.
      if (!(e instanceof HandoffError && e.why === "stopped")) setError(e instanceof HandoffError ? (e.why as GiveError) : "failed");
    } finally {
      setStarting(false);
    }
  };

  if (!giving) return error ? <Banner tone="danger" message={t("handoff.errors.failed")} /> : <Spinner label={t("handoff.give.looking")} />;
  const total = giving.assets.reduce((sum, a) => sum + a.sizeBytes, 0);

  if (offering) {
    const size = sent ? [...giving.index.files, ...(giving.index.app ? [giving.index.app] : [])].find((f) => f.name === sent.name)?.size : undefined;
    const asset = giving.assets.find((a) => fileName(a) === sent?.name);
    const label = asset ? catalogName(t, asset) : t("handoff.give.theApp");
    return (
      <>
        <Step n={1} title={t(offering.hotspot ? "handoff.give.step1" : "handoff.give.step1Same")}>
          {offering.hotspot ? (
            <>
              <View style={styles.center}><QrGrid text={wifiQr(offering.hotspot.name, offering.hotspot.password)} size={200} /></View>
              <Text style={[kit.text("body"), text]}>{t("handoff.give.byHand")}</Text>
              <Text selectable style={[kit.text("body"), styles.strong, { color: kit.c.textPrimary }]} testID="handoff-wifi">
                {offering.hotspot.password
                  ? t("handoff.give.wifi", { name: offering.hotspot.name, password: offering.hotspot.password })
                  : t("handoff.give.wifiOpen", { name: offering.hotspot.name })}
              </Text>
            </>
          ) : (
            <Text style={[kit.text("body"), text]}>{t("handoff.give.sameBody")}</Text>
          )}
        </Step>
        <Step n={2} title={t("handoff.give.step2")}>
          <View style={styles.center}><QrGrid text={offering.url} size={200} /></View>
          <Text style={[kit.text("body"), text]}>{t("handoff.give.byHandPage")}</Text>
          <Text selectable style={[kit.text("body"), styles.strong, { color: kit.c.textPrimary }]} testID="handoff-url">{offering.url}</Text>
        </Step>
        <Step n={3} title={t("handoff.give.step3")}>
          <Text style={[kit.text("body"), text]}>{t("handoff.give.step3Body")}</Text>
        </Step>
        <View accessibilityLiveRegion="polite">
          {sent && size ? (
            <ProgressBar
              label={t(sent.bytes >= size ? "handoff.give.sent" : "handoff.give.sending", { name: label })}
              value={sent.bytes / size}
              testID="handoff-sent"
            />
          ) : (
            <Spinner label={t("handoff.give.waiting")} />
          )}
        </View>
        <Text style={[kit.text("caption"), text]}>{t("handoff.give.keepOpen")}</Text>
        <Button
          label={t("handoff.give.stop")}
          variant="secondary"
          icon="stop"
          onPress={() => {
            setOffering(null);
            void stopGiving();
          }}
          fullWidth
          testID="handoff-stop"
        />
      </>
    );
  }

  return (
    <>
      <Text style={[kit.text("body"), text]}>{t("handoff.give.body")}</Text>
      <Card style={styles.card}>
        <Text style={[kit.text("title"), { color: kit.c.textPrimary }]}>{t("handoff.give.has")}</Text>
        {giving.index.app ? (
          <Text style={[kit.text("body"), { color: kit.c.textPrimary }]}>{t("handoff.give.app", { version: giving.index.version, size: formatBytes(giving.index.app.size, lang, 0) })}</Text>
        ) : (
          <Text style={[kit.text("body"), text]}>{t("handoff.give.noApp")}</Text>
        )}
        <Text style={[kit.text("body"), { color: kit.c.textPrimary }]}>{t("handoff.give.files", { count: giving.assets.length, size: formatBytes(total, lang, 1) })}</Text>
        <Text style={[kit.text("caption"), text]}>{t("handoff.nothingYours")}</Text>
      </Card>
      {error ? (
        <Banner
          tone="warning"
          message={t(`handoff.errors.${error}`)}
          action={error === "settings" ? { label: t("handoff.give.settings"), onPress: () => void openAndExpectReturn(() => Linking.openSettings()).catch(() => setError("failed")) } : undefined}
          testID="handoff-error"
        />
      ) : null}
      <Button label={t("handoff.give.start")} onPress={() => void start(true)} loading={starting} fullWidth testID="handoff-start" />
      <Button label={t("handoff.give.same")} variant="secondary" onPress={() => void start(false)} disabled={starting} fullWidth testID="handoff-same" />
      <Text style={[kit.text("caption"), text]}>{t("handoff.give.permission")}</Text>
    </>
  );
}

function pageText(t: TFunction, giving: Giving, lang: "es" | "en" | "pt"): PageText {
  const app = giving.index.app;
  return {
    title: t("handoff.page.title"),
    intro: t("handoff.page.intro"),
    download: app ? t("handoff.page.download", { version: giving.index.version, size: formatBytes(app.size, lang, 0) }) : "",
    noApp: t("handoff.page.noApp"),
    steps: [t("handoff.page.step1"), t("handoff.page.step2"), t("handoff.page.step3", { button: t("handoff.receive.title") })],
    trouble: t("handoff.page.trouble"),
  };
}

// --------------------------------------------------------------- recibir

type Getting = { state: "going" | "stopped" | "cut"; asset: CatalogModel | null; done: number };

function Receive({ onReceived }: { onReceived: () => void }) {
  const kit = useKit();
  const { t, i18n } = useTranslation();
  const lang = displayLang(i18n.language);
  const [typed, setTyped] = useState("");
  const [looking, setLooking] = useState(false);
  const [error, setError] = useState<FindError | "bad-address" | null>(null);
  const [found, setFound] = useState<Found | null>(null);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [free, setFree] = useState<number | null>(null);
  const [getting, setGetting] = useState<Getting | null>(null);
  const hasLlm = useRef(false);
  const live = useRef(true);
  const text = { color: kit.c.textSecondary };
  useTransferAwake(getting?.state === "going");
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      stopReceiving();
    };
  }, []);

  const look = async () => {
    const address = typed.trim() ? localAddress(typed) : null;
    if (typed.trim() && !address) return setError("bad-address");
    setLooking(true);
    setError(null);
    try {
      const f = await findGiver(address);
      const [{ getActiveModelId }, bytes] = await Promise.all([import("../models/settings"), freeSpace().catch(() => null)]); // silencio-justificado: sin la cifra no se avisa antes; el fallo al guardar sí se dice
      const search = await getActiveModelId("embedding").catch(() => null); // silencio-justificado: se toma el buscador de su idioma, y solo cambia lo que sale marcado
      const ram = readRamSnapshot()?.totalRamBytes ?? 0;
      hasLlm.current = f.hasLlm;
      if (!live.current) return;
      setFree(bytes);
      setPicked(
        suggested(f.assets, {
          llmId: (ram > 0 ? defaultLlmForRam(ram) : defaultLlmForDevice()).id,
          hasLlm: hasLlm.current,
          embeddingId: search ?? searchModelFrom(f.assets.filter((a) => a.kind === "embedding").map((a) => a.id), defaultEmbeddingIdForLanguage(i18n.language)),
          packEmbedding: embeddingIdForPack,
        }),
      );
      setFound(f);
    } catch (e) {
      if (live.current) setError(e instanceof HandoffError ? (e.why as FindError) : "not-found");
    } finally {
      if (live.current) setLooking(false);
    }
  };

  const chosen = inOrder((found?.assets ?? []).filter((a) => picked.has(a.id)));
  const total = chosen.reduce((sum, a) => sum + a.sizeBytes, 0);
  const needed = spaceNeeded(chosen, USB_SPACE_MARGIN);
  const noRoom = free !== null && chosen.length > 0 && free < needed;

  const get = async () => {
    if (!found) return;
    setGetting((g) => ({ state: "going", asset: g?.asset ?? null, done: g?.done ?? 0 }));
    try {
      const llm = hasLlm.current ? null : (chosen.find((a) => a.kind === "llm")?.id ?? null);
      await receive(found, chosen, llm, (asset, done) => live.current && setGetting({ state: "going", asset, done }));
      if (live.current) onReceived();
    } catch (e) {
      const why = e instanceof HandoffError && e.why === "stopped" ? "stopped" : "cut";
      if (live.current) setGetting((g) => ({ state: why, asset: g?.asset ?? null, done: g?.done ?? 0 }));
    }
  };

  if (found && getting) {
    const going = getting.state === "going";
    return (
      <>
        <Text style={[kit.text("body"), text]}>{t("handoff.receive.keepOpen")}</Text>
        <View accessibilityLiveRegion="polite" style={styles.gap}>
          <ProgressBar label={getting.asset ? catalogName(t, getting.asset) : t("handoff.receive.looking")} value={total > 0 ? getting.done / total : undefined} testID="handoff-progress" />
          <Text style={[kit.text("caption"), text]}>{t("usbImport.count", { done: formatBytes(getting.done, lang, 1), total: formatBytes(total, lang, 1) })}</Text>
        </View>
        {going ? (
          <Button label={t("handoff.receive.pause")} variant="secondary" icon="pause" onPress={stopReceiving} fullWidth testID="handoff-pause" />
        ) : (
          <>
            {getting.state === "cut" ? <Banner tone="warning" title={t("handoff.receive.cutTitle")} message={t("handoff.receive.cut")} testID="handoff-cut" /> : null}
            <Button label={t("handoff.receive.go")} icon="refresh" onPress={() => void get()} fullWidth testID="handoff-go-on" />
            <Button
              label={t("handoff.receive.drop")}
              variant="tertiary"
              onPress={() => {
                void dropReceived(chosen.map(fileName)).catch((e: unknown) => console.warn(`[mano en mano] ${String(e)}`));
                setGetting(null);
                setFound(null);
              }}
              fullWidth
              testID="handoff-drop"
            />
          </>
        )}
      </>
    );
  }

  if (found) {
    return (
      <>
        <Text style={[kit.text("body"), text]}>{t(found.assets.length > 0 ? "handoff.receive.pick" : "handoff.receive.nothing")}</Text>
        {found.assets.length > 0 ? (
          <Card style={styles.card}>
            {inOrder(found.assets).map((a) => (
              <Checkbox
                key={a.id}
                checked={picked.has(a.id)}
                label={`${catalogName(t, a)}, ${formatBytes(a.sizeBytes, lang, 1)}`}
                onChange={(on) =>
                  setPicked((p) => {
                    const next = new Set(p);
                    if (on) next.add(a.id);
                    else next.delete(a.id);
                    return next;
                  })
                }
                testID={`handoff-pick-${a.id}`}
              />
            ))}
          </Card>
        ) : null}
        {found.have > 0 ? <Text style={[kit.text("caption"), text]}>{t("handoff.receive.have", { count: found.have })}</Text> : null}
        {found.other > 0 ? <Text style={[kit.text("caption"), text]}>{t("handoff.receive.other", { count: found.other })}</Text> : null}
        {noRoom ? <Banner tone="warning" message={t("handoff.receive.noRoom", { needed: formatBytes(needed, lang, 1), free: formatBytes(free, lang, 1) })} testID="handoff-no-room" /> : null}
        {found.assets.length > 0 ? (
          <Button label={t("handoff.receive.get", { count: chosen.length, size: formatBytes(total, lang, 1) })} icon="download" onPress={() => void get()} disabled={chosen.length === 0 || noRoom} fullWidth testID="handoff-get" />
        ) : (
          <Button label={t("handoff.receive.again")} icon="refresh" onPress={() => setFound(null)} fullWidth />
        )}
      </>
    );
  }

  return (
    <>
      <Step n={1} title={t("handoff.receive.step1")}>
        <Text style={[kit.text("body"), text]}>{t("handoff.receive.step1Body", { menu: t("chatScreen.drawerItems.handoff"), button: t("handoff.give.open") })}</Text>
      </Step>
      <Step n={2} title={t("handoff.receive.step2")}>
        <Text style={[kit.text("body"), text]}>{t("handoff.receive.step2Body")}</Text>
      </Step>
      <Step n={3} title={t("handoff.receive.step3")}>
        <Button label={t("handoff.receive.look")} icon="search" onPress={() => void look()} loading={looking} fullWidth testID="handoff-look" />
      </Step>
      {error ? <Banner tone="warning" message={t(`handoff.errors.${error}`)} testID="handoff-error" /> : null}
      <TextField label={t("handoff.receive.address")} hint={t("handoff.receive.addressHelp")} value={typed} onChangeText={setTyped} keyboardType="numbers-and-punctuation" autoCapitalize="none" autoCorrect={false} testID="handoff-address" />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: space[4], paddingBottom: space[8], gap: space[4] },
  card: { gap: space[3] },
  gap: { gap: space[2] },
  row: { flexDirection: "row", alignItems: "center", gap: space[3] },
  center: { alignItems: "center" },
  strong: fontFace("sans", 700),
});
