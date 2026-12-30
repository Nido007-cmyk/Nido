/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * «Explícame este papel»: una foto de una carta y, debajo, qué es, qué piden,
 * cuánto y para cuándo, con la línea del papel de donde sale cada cosa.
 *
 * Lo primero que se ve no lo escribe el modelo: son reglas fijas sobre el texto
 * reconocido (papers/readPaper.ts), así que sale igual en cualquier teléfono y
 * sin esperar. El resumen del modelo se pide aparte y va marcado como suyo.
 *
 * Nada se guarda ni sale del teléfono: la foto se borra al leerla y el texto se
 * va al cerrar. Lo único que queda es el recordatorio, si la persona lo pone.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Linking, ScrollView, StyleSheet, Text, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { reminderWhen } from "../agent/loop/toolRouter";
import { saveReminderWithStatus } from "../agent/memory/memoryStore";
import { llamaEngine } from "../inference/LlamaEngine";
import { scheduleReminderNotification } from "../notify/notifications";
import { getEmergencyRegion } from "../models/settings";
import { officialHelp, scamLine } from "../papers/officialHelp";
import { knownClauses, type Clause } from "../papers/knownClauses";
import { explainPaper, PaperBusyError, type PaperExplanation } from "../papers/explainPaper";
import { dayLabel, onDayLabel, reminderChoices, timeLabel, type ReminderChoice } from "../papers/paperReminders";
import { discardPaperFile, MAX_PAPER_PAGES, PaperSourceError, photographPaper, readPaperFile, type PaperFile, type PaperSourceErrorCode } from "../papers/paperSource";
import { isPast, mainAmount, readPaper, type CalendarDay, type PaperDate, type PaperKind, type PaperReading } from "../papers/readPaper";
import { displayLang, type DisplayLang } from "../utils/safeFormat";
import { openAndExpectReturn, pickFiles } from "../utils/systemDialogs";
import { NidoIcon, type IconName } from "./components/icons/NidoIcon";
import { Pressable } from "./components/Pressable";
import { Banner } from "./kit/Banner";
import { Button } from "./kit/Button";
import { Card } from "./kit/Card";
import { ListRow } from "./kit/ListRow";
import { SectionHeader } from "./kit/SectionHeader";
import { Sheet } from "./kit/Sheet";
import { radius, space, TOUCH, useKit } from "./kit/theme";
import { Toast, type ToastTone } from "./kit/Toast";
import { TopBar } from "./kit/TopBar";

const KIND_ICON: Record<PaperKind, IconName> = {
  court: "flag",
  eviction: "nest",
  immigration: "compass",
  tax: "summary",
  debt: "warning",
  benefits: "user",
  medical: "heart-pulse",
  insurance: "security",
  school: "knowledge",
  bank: "lock",
  bill: "summary",
  other: "summary",
};

/** Papeles donde equivocarse sale caro: se avisa antes que nada. */
const SERIOUS: ReadonlySet<PaperKind> = new Set(["court", "eviction", "immigration", "tax", "debt"]);

export interface PaperScreenProps {
  onClose: () => void;
  /** Carga el modelo del chat si hace falta. false: no hay modelo, o no cargó. */
  ensureModel: () => Promise<boolean>;
  /** El chat está escribiendo: el modelo es uno solo. */
  modelBusy: boolean;
  /** Fotos o PDF que llegaron compartidos: se leen al abrir. */
  initialFiles?: PaperFile[];
}

type Working = { page: number; total: number } | null;
type Explained = { state: "idle" } | { state: "writing" } | { state: "done"; result: PaperExplanation & { cut: boolean } } | { state: "failed"; why: "noModel" | "busy" | "failed" };

export function PaperScreen({ onClose, ensureModel, modelBusy, initialFiles }: PaperScreenProps) {
  const kit = useKit();
  const { t, i18n } = useTranslation();
  const lang = displayLang(i18n.language);
  const [pages, setPages] = useState<string[]>([]);
  const [working, setWorking] = useState<Working>(null);
  const [trouble, setTrouble] = useState<PaperSourceErrorCode | null>(null);
  const [partial, setPartial] = useState<{ read: number; total: number } | null>(null);
  /** El país elegido en Emergencia, o el del teléfono: decide a quién preguntar. */
  const [country, setCountry] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    getEmergencyRegion().then((c) => live && setCountry(c), () => undefined); // silencio-justificado: sin país se enseña el consejo general, que vale en todas partes
    return () => {
      live = false;
    };
  }, []);
  const [explained, setExplained] = useState<Explained>({ state: "idle" });
  const [fullText, setFullText] = useState(false);
  const [marked, setMarked] = useState<number | null>(null);
  const [remind, setRemind] = useState<{ date: PaperDate; day: CalendarDay } | null>(null);
  const [toast, setToast] = useState<{ text: string; tone: ToastTone } | null>(null);
  const abort = useRef<AbortController | null>(null);
  const alive = useRef(true);
  const inFlight = useRef(false);
  const scroll = useRef<ScrollView>(null);
  const textAt = useRef(0);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      abort.current?.abort();
    };
  }, []);

  const text = pages.join("\n\n");
  const reading = useMemo(() => (pages.length > 0 ? readPaper(text, lang, new Date()) : null), [text, pages.length, lang]);

  /** Lee uno o varios ficheros, en orden, y borra cada copia en cuanto la lee. */
  const read = useCallback(
    async (files: PaperFile[]) => {
      const room = files.slice(0, MAX_PAPER_PAGES - pages.length);
      const found: string[] = [];
      let failure: PaperSourceErrorCode | null = files.length > room.length ? "tooLong" : null;
      let cut: { read: number; total: number } | null = null;
      for (const [i, file] of files.entries()) {
        if (alive.current && i < room.length) {
          setWorking({ page: i + 1, total: room.length });
          try {
            const page = await readPaperFile(file, lang);
            if (page.text.trim()) found.push(page.text);
            if (page.partial) cut = page.partial;
          } catch (e) {
            failure = e instanceof PaperSourceError ? e.code : "failed";
          }
        }
        await discardPaperFile(file.uri);
      }
      if (!alive.current) return;
      setWorking(null);
      setTrouble(failure);
      if (cut) setPartial(cut);
      if (found.length > 0) {
        abort.current?.abort();
        setExplained({ state: "idle" });
        setMarked(null);
        setPages((p) => [...p, ...found]);
      } else if (!failure) {
        // Se leyó, pero no había letras: se dice con la misma pantalla que un texto pobre.
        setPages((p) => (p.length > 0 ? p : [""]));
      }
    },
    [lang, pages.length],
  );

  const get = useCallback(
    async (source: () => Promise<PaperFile[]>) => {
      if (inFlight.current) return;
      inFlight.current = true;
      setTrouble(null);
      try {
        const files = await source();
        if (files.length > 0) await read(files);
      } catch (e) {
        if (alive.current) {
          setWorking(null);
          setTrouble(e instanceof PaperSourceError ? e.code : "failed");
        }
      } finally {
        inFlight.current = false;
      }
    },
    [read],
  );

  const fromCamera = useCallback(() => {
    void get(async () => {
      const photo = await photographPaper();
      return photo ? [photo] : [];
    });
  }, [get]);

  const fromFiles = useCallback(() => {
    void get(async () => {
      const r = await pickFiles({ type: ["image/*", "application/pdf"], copyToCacheDirectory: true, multiple: true });
      return r.canceled ? [] : r.assets.map((a) => ({ uri: a.uri, name: a.name ?? "" }));
    });
  }, [get]);

  const shared = useRef(initialFiles);
  useEffect(() => {
    const files = shared.current;
    shared.current = undefined;
    if (files?.length) void get(async () => files);
    // Solo al abrir: lo compartido se lee una vez.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startOver = useCallback(() => {
    abort.current?.abort();
    setPages([]);
    setTrouble(null);
    setPartial(null);
    setExplained({ state: "idle" });
    setFullText(false);
    setMarked(null);
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, []);

  const explain = useCallback(async () => {
    if (!reading || explained.state === "writing") return;
    const control = new AbortController();
    abort.current = control;
    setExplained({ state: "writing" });
    const settle = (next: Explained) => {
      if (alive.current && abort.current === control) setExplained(control.signal.aborted ? { state: "idle" } : next);
    };
    try {
      if (!(await ensureModel())) return settle({ state: "failed", why: "noModel" });
      if (control.signal.aborted) return settle({ state: "idle" });
      settle({ state: "done", result: await explainPaper(llamaEngine, text, reading, lang, control.signal) });
    } catch (e) {
      settle({ state: "failed", why: e instanceof PaperBusyError ? "busy" : "failed" });
    }
  }, [reading, explained.state, ensureModel, text, lang]);

  const showLine = useCallback((line: number) => {
    setMarked(line);
    setFullText(true);
    // La lista se mide al abrirse: el salto va después.
    setTimeout(() => scroll.current?.scrollTo({ y: Math.max(0, textAt.current - space[4]), animated: true }), 80);
  }, []);

  const saveReminder = useCallback(
    async (choice: ReminderChoice) => {
      if (!remind || !reading) return;
      setRemind(null);
      const amount = mainAmount(reading);
      const what = t(`paper.kinds.${reading.kind}.name`);
      const body = t(remind.date.role === "appointment" ? "paper.reminder.textAppointment" : "paper.reminder.textDue", {
        what,
        day: dayLabel(remind.day, lang),
        extra: remind.date.role === "appointment" ? (remind.date.minutes !== null ? `, ${timeLabel(remind.date.minutes, lang)}` : "") : amount ? `: ${amount.text}` : "",
      });
      try {
        const dueAt = choice.at.toISOString();
        const { reminder } = await saveReminderWithStatus({ text: body, dueAt });
        const willRing = await scheduleReminderNotification(reminder.id, reminder.text, choice.at);
        if (!alive.current) return;
        const when = reminderWhen(dueAt, lang).trim();
        setToast({ text: t(willRing ? "paper.reminder.saved" : "paper.reminder.savedSilent", { when }), tone: "success" });
      } catch (e) {
        console.warn(`[papel] no se guardó el recordatorio: ${e instanceof Error ? e.message : String(e)}`);
        if (alive.current) setToast({ text: t("paper.reminder.failed"), tone: "error" });
      }
    },
    [remind, reading, t, lang],
  );

  const call = useCallback(
    (phone: string) => {
      openAndExpectReturn(() => Linking.openURL(`tel:${phone.replace(/[^\d+]/g, "")}`)).catch(() => setToast({ text: t("paper.phone.failed"), tone: "error" }));
    },
    [t],
  );

  const copyAll = useCallback(() => {
    Clipboard.setStringAsync(text).then(
      () => setToast({ text: t("paper.text.copied"), tone: "success" }),
      () => setToast({ text: t("paper.text.copyFailed"), tone: "error" }),
    );
  }, [text, t]);

  const troubleBanner = trouble ? (
    <Banner
      tone="warning"
      message={t(`paper.trouble.${trouble}`)}
      action={trouble === "cameraBlocked" ? { label: t("paper.trouble.openSettings"), onPress: () => void openAndExpectReturn(() => Linking.openSettings()).catch(() => setTrouble("failed")) } : undefined}
      testID="paper-trouble"
    />
  ) : null;

  const body = working ? (
    <View style={styles.center} accessibilityLiveRegion="polite" testID="paper-reading">
      <ActivityIndicator size="large" color={kit.c.accent} />
      <Text style={[kit.text("title"), styles.centerText, { color: kit.c.textPrimary }]}>
        {working.total > 1 ? t("paper.reading.pages", { page: working.page, total: working.total }) : t("paper.reading.one")}
      </Text>
      <Text style={[kit.text("body"), styles.centerText, { color: kit.c.textSecondary }]}>{t("paper.reading.hint")}</Text>
    </View>
  ) : !reading ? (
    <Start onCamera={fromCamera} onFiles={fromFiles} banner={troubleBanner} />
  ) : reading.poor ? (
    <View style={styles.block}>
      {troubleBanner}
      <Banner tone="warning" title={t("paper.poor.title")} message={t("paper.poor.message")} testID="paper-poor" />
      <Button label={t("paper.start.camera")} icon="photo" onPress={() => { startOver(); fromCamera(); }} fullWidth />
      <Button label={t("paper.start.files")} icon="upload" variant="secondary" onPress={() => { startOver(); fromFiles(); }} fullWidth />
      {reading.lines.length > 0 ? <PaperText reading={reading} marked={null} /> : null}
    </View>
  ) : (
    <View style={styles.block}>
      {troubleBanner}
      {partial ? <Banner tone="warning" message={t("paper.partial", { read: partial.read, total: partial.total })} /> : null}
      <Summary reading={reading} lang={lang} onLine={showLine} onRemind={(date, day) => setRemind({ date, day })} onCall={call} />

      {/* Con lo importante ya dicho en texto revisado, el modelo sobra: solo se ofrece para un papel que NIDO no conoce. */}
      {knownClauses(reading).length === 0 ? (
        <>
          <SectionHeader title={t("paper.model.title")} />
          <ModelPart explained={explained} busy={modelBusy} onExplain={() => void explain()} onStop={() => abort.current?.abort()} />
        </>
      ) : null}

      <SectionHeader title={t("paper.who.title")} />
      <Text style={[kit.text("body"), { color: kit.c.textPrimary }]} testID="paper-who">{t(`paper.kinds.${reading.kind}.who`)}</Text>
      <Help reading={reading} country={country} lang={lang} onCall={call} />

      <View onLayout={(e) => { textAt.current = e.nativeEvent.layout.y; }}>
        <SectionHeader title={t("paper.text.title")} />
        {fullText ? (
          <>
            <PaperText reading={reading} marked={marked} />
            <View style={styles.actions}>
              <Button label={t("paper.text.copy")} icon="copy" variant="tertiary" onPress={copyAll} />
              <Button label={t("paper.text.hide")} variant="tertiary" onPress={() => { setFullText(false); setMarked(null); }} />
            </View>
          </>
        ) : (
          <Button label={t("paper.text.show")} icon="eye" variant="secondary" onPress={() => setFullText(true)} fullWidth testID="paper-show-text" />
        )}
      </View>

      <Text style={[kit.text("caption"), styles.foot, { color: kit.c.textSecondary }]}>{t("paper.footer")}</Text>
      {pages.length < MAX_PAPER_PAGES ? (
        <View style={styles.actions}>
          <Button label={t("paper.more.camera")} icon="photo" variant="secondary" onPress={fromCamera} style={styles.half} />
          <Button label={t("paper.more.files")} icon="upload" variant="secondary" onPress={fromFiles} style={styles.half} />
        </View>
      ) : null}
      <Button label={t("paper.more.other")} variant="tertiary" onPress={startOver} fullWidth testID="paper-other" />
    </View>
  );

  const choices = remind ? reminderChoices(remind.date, remind.day, new Date()) : [];
  return (
    <View style={[styles.flex, { backgroundColor: kit.c.bgPage }]} testID="paper-screen">
      <TopBar title={t("paper.title")} onBack={onClose} />
      <ScrollView ref={scroll} contentContainerStyle={[styles.content, { paddingBottom: space[8] }]}>
        {body}
      </ScrollView>
      <Sheet visible={remind !== null} title={t("paper.reminder.title")} onDismiss={() => setRemind(null)} testID="paper-remind">
        <Text style={[kit.text("body"), { color: kit.c.textSecondary }]}>{remind ? dayLabel(remind.day, lang) : ""}</Text>
        <View>
          {choices.map((c, i) => (
            <ListRow key={c.id} icon="bell" title={t(`paper.reminder.${c.id}`)} subtitle={capital(reminderWhen(c.at.toISOString(), lang).trim())} divider={i < choices.length - 1} onPress={() => void saveReminder(c)} testID={`paper-remind-${c.id}`} />
          ))}
        </View>
      </Sheet>
      <Toast message={toast?.text ?? null} tone={toast?.tone} onHide={() => setToast(null)} />
    </View>
  );
}

const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** Antes de la foto: qué hace, qué no hace y los dos botones. */
function Start({ onCamera, onFiles, banner }: { onCamera: () => void; onFiles: () => void; banner: React.ReactNode }) {
  const kit = useKit();
  const { t } = useTranslation();
  const points: { icon: IconName; key: string }[] = [
    { icon: "summary", key: "what" },
    { icon: "agenda", key: "when" },
    { icon: "lock", key: "private" },
  ];
  return (
    <View style={styles.block}>
      {banner}
      <View style={styles.hero}>
        <View style={[styles.heroIcon, { backgroundColor: kit.c.accentSoft }]}>
          <NidoIcon name="summary" size={44} />
        </View>
        <Text accessibilityRole="header" style={[kit.text("titleLg"), styles.centerText, { color: kit.c.textPrimary }]}>{t("paper.start.title")}</Text>
        <Text style={[kit.text("bodyLg"), styles.centerText, { color: kit.c.textSecondary }]}>{t("paper.start.message")}</Text>
      </View>
      <Button label={t("paper.start.camera")} icon="photo" onPress={onCamera} fullWidth testID="paper-camera" />
      <Button label={t("paper.start.files")} icon="upload" variant="secondary" onPress={onFiles} fullWidth testID="paper-files" />
      <Card style={styles.points}>
        {points.map((p) => (
          <View key={p.key} style={styles.point}>
            <NidoIcon name={p.icon} size={24} />
            <Text style={[kit.text("body"), styles.flexText, { color: kit.c.textPrimary }]}>{t(`paper.start.points.${p.key}`)}</Text>
          </View>
        ))}
      </Card>
      <Text style={[kit.text("caption"), styles.centerText, { color: kit.c.textSecondary }]}>{t("paper.start.tip")}</Text>
    </View>
  );
}

/** El texto fijo de lo que dice el papel, con su importe y a quién se paga. */
function clauseText(t: TFunction, c: Clause): string {
  if (c.id === "pay") return t("paper.means.pay", { amount: c.amount, payee: t(`paper.means.payee.${c.payee}`) });
  if (c.id === "lateFee" && c.amount) return t("paper.means.lateFeeAmount", { amount: c.amount });
  return t(`paper.means.${c.id}`);
}

/** Lo que NIDO sacó del papel sin modelo: lo primero que se ve. */
function Summary({ reading, lang, onLine, onRemind, onCall }: {
  reading: PaperReading;
  lang: DisplayLang;
  onLine: (line: number) => void;
  onRemind: (date: PaperDate, day: CalendarDay) => void;
  onCall: (phone: string) => void;
}) {
  const kit = useKit();
  const { t } = useTranslation();
  const now = new Date();
  const amount = mainAmount(reading);
  // Con un total elegido, otro no puede llamarse igual: la persona no sabría cuál pagar.
  const clauses = knownClauses(reading);
  const scam = scamLine(reading);
  const otherAmounts = reading.amounts.filter((a) => a !== amount);
  const known = reading.kind !== "other";
  const line = (n: number) => t("paper.fromPaper", { line: reading.lines[n] ?? "" });

  return (
    <>
      <Card variant="raised" testID="paper-kind">
        <View style={styles.kind}>
          <View style={[styles.kindIcon, { backgroundColor: kit.c.accentSoft }]}>
            <NidoIcon name={KIND_ICON[reading.kind]} size={28} />
          </View>
          <View style={styles.flexText}>
            <Text accessibilityRole="header" style={[kit.text("title"), { color: kit.c.textPrimary }]}>
              {known ? t("paper.looksLike", { what: t(`paper.kinds.${reading.kind}.name`) }) : t("paper.kinds.other.name")}
            </Text>
            <Text style={[kit.text("body"), { color: kit.c.textSecondary }]}>{t(`paper.kinds.${reading.kind}.what`)}</Text>
            {reading.kindLine !== null ? <Text style={[kit.text("caption"), styles.source, { color: kit.c.textSecondary }]}>{line(reading.kindLine)}</Text> : null}
          </View>
        </View>
      </Card>
      {SERIOUS.has(reading.kind) ? <Banner tone="warning" title={t("paper.serious.title")} message={t("paper.serious.message")} testID="paper-serious" /> : null}

      {scam !== null ? <Banner tone="danger" title={t("paper.help.scamTitle")} message={t("paper.help.scam")} action={{ label: t("paper.seeLine"), onPress: () => onLine(scam) }} testID="paper-scam" /> : null}

      {clauses.length > 0 ? (
        <>
          <SectionHeader title={t("paper.means.title")} />
          <Card style={styles.meanings} testID="paper-means">
            {clauses.map((c) => (
              <Pressable key={c.id} accessibilityRole="button" accessibilityHint={t("paper.seeLine")} onPress={() => onLine(c.line)} style={styles.meaning} testID={`paper-means-${c.id}`}>
                <NidoIcon name={c.grave ? "warning" : "check"} size={20} color={c.grave ? kit.c.warningIcon : kit.c.accentText} />
                <Text style={[kit.text("bodyLg"), styles.flexText, { color: kit.c.textPrimary }]}>{clauseText(t, c)}</Text>
              </Pressable>
            ))}
          </Card>
          <Text style={[kit.text("caption"), { color: kit.c.textSecondary }]}>{t("paper.means.hint")}</Text>
        </>
      ) : null}

      <SectionHeader title={t("paper.dates.title")} />
      {reading.dates.length === 0 ? <Text style={[kit.text("body"), { color: kit.c.textSecondary }]}>{t("paper.dates.none")}</Text> : null}
      {reading.dates.map((d, i) => (
        <DateCard key={i} date={d} now={now} lang={lang} source={line(d.line)} onLine={() => onLine(d.line)} onRemind={(day) => onRemind(d, day)} />
      ))}

      <SectionHeader title={t("paper.amounts.title")} />
      {reading.amounts.length === 0 ? <Text style={[kit.text("body"), { color: kit.c.textSecondary }]}>{t("paper.amounts.none")}</Text> : null}
      {amount ? (
        <Pressable accessibilityRole="button" accessibilityHint={t("paper.seeLine")} onPress={() => onLine(amount.line)} testID="paper-amount">
          <Card>
            <Text style={[kit.text("label"), { color: kit.c.textSecondary }]}>{t(`paper.amounts.${amount.role}`)}</Text>
            <Text style={[kit.text("display"), { color: kit.c.textPrimary }]}>{amount.text}</Text>
            <Text style={[kit.text("caption"), styles.source, { color: kit.c.textSecondary }]}>{line(amount.line)}</Text>
          </Card>
        </Pressable>
      ) : null}
      {otherAmounts.length > 0 ? (
        <Card style={styles.list}>
          {otherAmounts.map((a, i) => (
            <ListRow key={i} title={`${a.text}, ${t(`paper.amounts.${amount && a.role === "total" ? "other" : a.role}`).toLowerCase()}`} subtitle={line(a.line)} divider={i < otherAmounts.length - 1} onPress={() => onLine(a.line)} />
          ))}
        </Card>
      ) : null}

      <SectionHeader title={t("paper.asks.title")} />
      {reading.asks.length === 0 ? (
        <Text style={[kit.text("body"), { color: kit.c.textSecondary }]}>{t("paper.asks.none")}</Text>
      ) : (
        <>
          <Card style={styles.quotes}>
            {reading.asks.map((a, i) => (
              <Pressable key={i} accessibilityRole="button" accessibilityHint={t("paper.seeLine")} onPress={() => onLine(a.line)} style={styles.quote}>
                <View style={[styles.quoteBar, { backgroundColor: kit.c.accent }]} />
                <Text style={[kit.text("body"), styles.flexText, { color: kit.c.textPrimary }]}>{a.text}</Text>
              </Pressable>
            ))}
          </Card>
          <Text style={[kit.text("caption"), { color: kit.c.textSecondary }]}>{t(reading.lang === lang ? "paper.asks.copied" : clauses.length > 0 ? "paper.asks.copiedAbove" : "paper.asks.copiedOther")}</Text>
        </>
      )}

      {reading.phones.length > 0 ? (
        <>
          <SectionHeader title={t("paper.phone.title")} />
          <Card style={styles.list}>
            {reading.phones.map((p, i) => (
              <ListRow key={i} icon="phone" title={p.text} subtitle={line(p.line)} divider={i < reading.phones.length - 1} accessibilityHint={t("paper.phone.hint")} onPress={() => onCall(p.text)} />
            ))}
          </Card>
          <Text style={[kit.text("caption"), { color: kit.c.textSecondary }]}>{t("paper.phone.caution")}</Text>
        </>
      ) : null}
    </>
  );
}

function DateCard({ date, now, lang, source, onLine, onRemind }: { date: PaperDate; now: Date; lang: DisplayLang; source: string; onLine: () => void; onRemind: (day: CalendarDay) => void }) {
  const kit = useKit();
  const { t } = useTranslation();
  const past = isPast(date, now);
  const act = date.role === "due" || date.role === "appointment";
  const uncertain = date.days.length === 2;
  const withTime = (s: string) => (date.minutes !== null ? `${s}, ${timeLabel(date.minutes, lang)}` : s);
  const title =
    date.days.length === 0
      ? t(date.within!.business ? "paper.dates.withinBusiness" : "paper.dates.within", { count: date.within!.days })
      : capital(date.days.map((d) => withTime(dayLabel(d, lang))).join(` ${t("paper.dates.or")} `));
  const notes = [
    past && act ? t("paper.dates.past") : null,
    uncertain ? t("paper.dates.uncertain") : null,
    date.days.length === 0 ? t("paper.dates.notCounted") : date.within ? t("paper.dates.counted", { count: date.within.days }) : null,
    date.yearGuessed ? t("paper.dates.yearGuessed") : null,
  ].filter((n): n is string => n !== null);
  const days = act ? date.days.filter((d) => reminderChoices(date, d, now).length > 0) : [];
  return (
    <Card testID={`paper-date-${date.role}`} style={act && !past ? { borderColor: kit.c.accent } : undefined}>
      <Pressable accessibilityRole="button" accessibilityHint={t("paper.seeLine")} onPress={onLine}>
        <Text style={[kit.text("label"), { color: act && !past ? kit.c.accentText : kit.c.textSecondary }]}>{t(`paper.dates.${date.role}`)}</Text>
        <Text style={[kit.text(act ? "title" : "body"), { color: kit.c.textPrimary }]}>{title}</Text>
        {notes.map((n) => (
          <Text key={n} style={[kit.text("body"), { color: kit.c.textPrimary }]}>{n}</Text>
        ))}
        <Text style={[kit.text("caption"), styles.source, { color: kit.c.textSecondary }]}>{source}</Text>
      </Pressable>
      {days.map((d) => (
        <Button key={`${d.m}-${d.d}`} label={uncertain ? t("paper.reminder.buttonFor", { day: dayLabel(d, lang) }) : t("paper.reminder.button")} icon="bell" variant="secondary" onPress={() => onRemind(d)} style={styles.remind} />
      ))}
    </Card>
  );
}

/** La ayuda oficial del país para este papel: qué es, su teléfono y de qué página sale. */
function Help({ reading, country, lang, onCall }: { reading: PaperReading; country: string | null; lang: DisplayLang; onCall: (phone: string) => void }) {
  const kit = useKit();
  const { t } = useTranslation();
  const help = officialHelp(reading, country);
  if (help.length === 0) return null;
  return (
    <>
      <SectionHeader title={t("paper.help.title")} />
      {help.map((h) => {
        const [y, m, d] = h.read.split("-").map(Number) as [number, number, number];
        return (
          <Card key={h.id} testID={`paper-help-${h.id}`}>
            <Text style={[kit.text("body"), { color: kit.c.textPrimary }]}>{t(`paper.help.${h.id}`)}</Text>
            <Text style={[kit.text("caption"), styles.source, { color: kit.c.textSecondary }]}>{t("paper.help.from", { source: h.source, onDay: onDayLabel({ y, m, d }, lang) })}</Text>
            {h.phone ? <Button label={h.phone} icon="phone" variant="secondary" accessibilityHint={t("paper.phone.hint")} onPress={() => onCall(h.phone!)} style={styles.remind} /> : null}
          </Card>
        );
      })}
    </>
  );
}

/** El resumen del modelo: se pide, y se marca como suyo. */
function ModelPart({ explained, busy, onExplain, onStop }: { explained: Explained; busy: boolean; onExplain: () => void; onStop: () => void }) {
  const kit = useKit();
  const { t } = useTranslation();
  if (explained.state === "writing") {
    return (
      <Card>
        <View style={styles.point} accessibilityLiveRegion="polite">
          <ActivityIndicator color={kit.c.accent} />
          <Text style={[kit.text("body"), styles.flexText, { color: kit.c.textPrimary }]}>{t("paper.model.writing")}</Text>
        </View>
        <Button label={t("paper.model.stop")} icon="stop" variant="secondary" onPress={onStop} style={styles.remind} testID="paper-stop" />
      </Card>
    );
  }
  if (explained.state === "done" && explained.result.text) {
    const r = explained.result;
    return (
      <Card testID="paper-explained">
        <Text style={[kit.text("bodyLg"), { color: kit.c.textPrimary }]}>{r.text}</Text>
        <Text style={[kit.text("caption"), styles.source, { color: kit.c.textSecondary }]}>
          {[
            t(r.unverified ? "paper.model.byModelOther" : "paper.model.byModel"),
            r.dropped > 0 ? t("paper.model.dropped", { count: r.dropped }) : null,
            r.cut ? t("paper.model.cut") : null,
          ].filter(Boolean).join(" ")}
        </Text>
      </Card>
    );
  }
  const note =
    explained.state === "failed" ? t(`paper.model.${explained.why}`) : explained.state === "done" ? t("paper.model.nothing") : busy ? t("paper.model.busy") : t("paper.model.intro");
  return (
    <>
      <Text style={[kit.text("body"), { color: kit.c.textSecondary }]} accessibilityLiveRegion="polite">{note}</Text>
      <Button label={t(explained.state === "idle" ? "paper.model.button" : "paper.model.again")} icon="chat" variant="secondary" disabled={busy} onPress={onExplain} fullWidth testID="paper-explain" />
    </>
  );
}

/** El texto entero, línea a línea, con la que se tocó señalada. */
function PaperText({ reading, marked }: { reading: PaperReading; marked: number | null }) {
  const kit = useKit();
  return (
    <Card testID="paper-text">
      {reading.lines.map((l, i) => (
        <Text key={i} selectable style={[kit.text("body"), styles.line, { color: kit.c.textPrimary }, i === marked && { backgroundColor: kit.c.accentSoft, fontWeight: "bold" }]}>
          {l}
        </Text>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  flexText: { flex: 1 },
  content: { padding: space[4], flexGrow: 1 },
  block: { gap: space[3] },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: space[4], minHeight: 320 },
  centerText: { textAlign: "center" },
  hero: { alignItems: "center", gap: space[3], paddingVertical: space[4] },
  heroIcon: { width: 88, height: 88, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  points: { gap: space[4], marginTop: space[2] },
  point: { flexDirection: "row", alignItems: "center", gap: space[3] },
  kind: { flexDirection: "row", gap: space[3], alignItems: "flex-start" },
  kindIcon: { width: TOUCH, height: TOUCH, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  source: { marginTop: space[2] },
  list: { padding: 0 },
  meanings: { paddingVertical: space[2] },
  quotes: { gap: space[3] },
  meaning: { flexDirection: "row", gap: space[3], alignItems: "flex-start", paddingVertical: space[2] },
  quote: { flexDirection: "row", gap: space[3], minHeight: TOUCH, alignItems: "stretch" },
  quoteBar: { width: 3, borderRadius: radius.pill },
  remind: { marginTop: space[3], alignSelf: "flex-start" },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: space[2] },
  half: { flexGrow: 1 },
  foot: { marginTop: space[4] },
  line: { paddingVertical: 2, paddingHorizontal: space[1], borderRadius: radius.sm },
});
