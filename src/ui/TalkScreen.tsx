/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Traductor cara a cara: dos personas, un teléfono en medio, sin internet.
 *
 * La mitad de arriba va del revés, para quien está enfrente, y toda en su
 * lengua. Cada una toca su micrófono, habla, y la otra lo lee grande en la suya
 * y lo oye. En las dos mitades se ven siempre los dos textos: lo que se dijo y
 * su traducción. Si algo no cuadra (un número, un «no»), se avisa.
 *
 * Nada se guarda: al cerrar, la conversación se va.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Linking, ScrollView, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { llamaEngine } from "../inference/LlamaEngine";
import type { CatalogModel } from "../models/manifest";
import { impact, ImpactFeedbackStyle } from "../services/haptics";
import { makeRoomToListen } from "../translate/talkRoom";
import { TALK_LANGS, translateBack, translateTalk, TranslatorBusyError, writtenTranslation, type Doubt, type TalkLang, type TranslatorStyle } from "../translate/translate";
import { dropTranslator, installedTranslator, loadTranslator, translatorAssets } from "../translate/translatorModel";
import { URGENT_GROUPS, URGENT_PHRASES, type UrgentGroup, type UrgentPhrase } from "../translate/urgentPhrases";
import { displayLang, formatBytes } from "../utils/safeFormat";
import { openAndExpectReturn } from "../utils/systemDialogs";
import { dictationProblem } from "../voice/speechLanguage";
import { speakAloud, stopSpeaking } from "../voice/tts";
import { cancelListening, startListening, stopListening } from "../voice/VoiceInput";
import { NidoIcon, type IconName } from "./components/icons/NidoIcon";
import { Pressable } from "./components/Pressable";
import { Banner } from "./kit/Banner";
import { Button } from "./kit/Button";
import { Chip } from "./kit/Chip";
import { IconButton } from "./kit/IconButton";
import { ListRow } from "./kit/ListRow";
import { Sheet } from "./kit/Sheet";
import { TextField } from "./kit/TextField";
import { radius, space, TOUCH, useKit } from "./kit/theme";

type Side = "near" | "far";
const other = (s: Side): Side => (s === "near" ? "far" : "near");

interface Turn {
  id: number;
  side: Side;
  text: Partial<Record<TalkLang, string>>;
  from: TalkLang;
  to: TalkLang;
  state: "translating" | "done" | "failed";
  by?: "phrase" | "model";
  doubts: Doubt[];
  /** Lo que se entendió, de vuelta en la lengua de quien habló: es lo único que puede juzgar. */
  back?: string;
  checking?: boolean;
  /** Por qué no se tradujo. */
  why?: "noModel" | "busy" | "failed";
}

type Hearing = { side: Side; phase: "preparing" | "listening" | "writing" } | null;
type HearProblem = { side: Side; key: string; settings?: boolean } | null;

export interface TalkScreenProps {
  onClose: () => void;
  ensureModel: () => Promise<boolean>;
  /** El modelo del chat es de los más pequeños: se equivoca en muchas frases y se avisa. */
  smallModel?: boolean;
  /** Lleva a Ajustes › Modelos: ahí se descarga el modelo hecho para traducir. */
  onOpenTranslators?: () => void;
  /** Lleva a Ajustes › Voz: ahí se descarga el dictado de NIDO. */
  onOpenVoiceSettings?: () => void;
}

const GROUP_ICON: Record<UrgentGroup, IconName> = { help: "warning", health: "heart-pulse", ask: "eye", officer: "flag", talk: "chat" };

/** La lengua que más probablemente habla la otra persona. */
const PARTNER: Record<TalkLang, TalkLang> = { es: "en", en: "es", pt: "en" };

export function TalkScreen({ onClose, ensureModel, smallModel, onOpenTranslators, onOpenVoiceSettings }: TalkScreenProps) {
  const kit = useKit();
  const { i18n } = useTranslation();
  const mine = displayLang(i18n.language);
  const [langs, setLangs] = useState<Record<Side, TalkLang>>({ near: mine, far: PARTNER[mine] });
  const [facing, setFacing] = useState(true);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [hearing, setHearing] = useState<Hearing>(null);
  const [problem, setProblem] = useState<HearProblem>(null);
  const [speaking, setSpeaking] = useState<Side | null>(null);
  const [phrasesFor, setPhrasesFor] = useState<Side | null>(null);
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [langFor, setLangFor] = useState<Side | null>(null);
  /** Si falta el modelo hecho para traducir, se ofrece; si no cabe ahora, se dice. */
  const [offer, setOffer] = useState<CatalogModel | null>(null);
  const [noRoom, setNoRoom] = useState(false);
  const translator = useRef<Promise<CatalogModel | null> | null>(null);
  const alive = useRef(true);
  const nextId = useRef(1);
  const abort = useRef<AbortController | null>(null);
  /** La vuelta en marcha: hay que dejar que el modelo pare antes de pedirle otra cosa. */
  const backing = useRef<Promise<unknown> | null>(null);
  const stopped = useRef(false);

  useEffect(() => {
    alive.current = true;
    translator.current = installedTranslator().catch((e: unknown) => {
      console.warn(`[traductor] no se pudo mirar si está descargado: ${e instanceof Error ? e.message : String(e)}`);
      return null;
    });
    void translator.current.then((found) => alive.current && !found && setOffer(translatorAssets()[0] ?? null));
    return () => {
      alive.current = false;
      abort.current?.abort();
      // El modelo de traducir no contesta en el chat: al salir deja su sitio.
      void dropTranslator(llamaEngine).catch((e: unknown) => console.warn(`[traductor] sigue cargado: ${e instanceof Error ? e.message : String(e)}`));
      void cancelListening();
      stopSpeaking();
    };
  }, []);

  const t = useMemo(() => ({ near: i18n.getFixedT(langs.near), far: i18n.getFixedT(langs.far) }), [i18n, langs]);
  const last = turns[turns.length - 1] ?? null;
  const translating = last?.state === "translating";
  const busy = hearing !== null || translating;

  /** Lo lee en voz alta, en la lengua de quien escucha. */
  const say = useCallback((text: string, lang: TalkLang, side: Side) => {
    setSpeaking(side);
    void speakAloud(text, () => alive.current && setSpeaking((s) => (s === side ? null : s)), { language: lang });
  }, []);

  const update = useCallback((id: number, patch: Partial<Turn>) => {
    if (alive.current) setTurns((all) => all.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  }, []);

  const dropBack = useCallback(async () => {
    if (!backing.current) return;
    abort.current?.abort();
    await backing.current;
  }, []);

  /** Quién va a traducir, ya cargado. null: no hay modelo ninguno. */
  const getReady = useCallback(async (): Promise<TranslatorStyle | null> => {
    const own = await translator.current;
    if (own) {
      const fits = await loadTranslator(llamaEngine, own);
      if (alive.current) setNoRoom(!fits);
      if (fits) return "translator";
    }
    return (await ensureModel()) ? "chat" : null;
  }, [ensureModel]);

  /** Una intervención: lo dicho, su traducción y la voz para la otra persona. */
  const add = useCallback(
    async (side: Side, said: string, ready?: UrgentPhrase) => {
      const text = said.trim();
      if (!text) return;
      stopSpeaking();
      setProblem(null);
      const from = langs[side];
      const to = langs[other(side)];
      const id = nextId.current++;
      const written = ready ? ready.text[to] : writtenTranslation(text, from, to);
      const base = { id, side, from, to, doubts: [] };
      if (written) {
        setTurns((all) => [...all, { ...base, text: { [from]: text, [to]: written }, state: "done", by: "phrase" }]);
        say(written, to, other(side));
        return;
      }
      setTurns((all) => [...all, { ...base, text: { [from]: text }, state: "translating" }]);
      await dropBack();
      const control = new AbortController();
      abort.current = control;
      try {
        const style = await getReady();
        if (!style) return update(id, { state: "failed", why: "noModel" });
        const r = await translateTalk(llamaEngine, text, from, to, control.signal, style);
        if (control.signal.aborted || !alive.current) return;
        update(id, { text: { [from]: text, [to]: r.text }, state: "done", by: r.by, doubts: r.doubts, ...(r.by === "model" ? { checking: true } : {}) });
        // Con dudas no se lee sola en voz alta: primero se mira.
        if (r.doubts.length === 0) say(r.text, to, other(side));
        if (r.by !== "model") return;
        // La vuelta va después: quien escucha ya tiene su traducción. Si alguien habla antes, se deja.
        const going = translateBack(llamaEngine, r.text, from, to, control.signal, style).catch((e: unknown) => {
          if (!control.signal.aborted) console.warn(`[traductor] sin vuelta: ${e instanceof Error ? e.message : String(e)}`);
          return undefined;
        });
        backing.current = going;
        const back = await going;
        if (backing.current === going) backing.current = null;
        update(id, { checking: false, back: control.signal.aborted ? undefined : back });
      } catch (e) {
        update(id, { state: "failed", why: e instanceof TranslatorBusyError ? "busy" : "failed" });
      }
    },
    [langs, getReady, say, update, dropBack],
  );

  const listen = useCallback(
    async (side: Side) => {
      if (hearing?.side === side && hearing.phase === "listening") {
        stopped.current = true;
        await stopListening();
        return;
      }
      if (busy) return;
      impact(ImpactFeedbackStyle.Light);
      stopSpeaking();
      setSpeaking(null);
      setProblem(null);
      stopped.current = false;
      setHearing({ side, phase: "preparing" });
      let said: string | null = null;
      let trouble: HearProblem = null;
      try {
        await dropBack();
        await makeRoomToListen(llamaEngine);
        if (!alive.current) return;
        setHearing({ side, phase: "listening" });
        said = await startListening(
          (e) => {
            if (!alive.current) return;
            if (e.type === "transcribing") setHearing({ side, phase: "writing" });
            if (e.type === "fallback") setHearing({ side, phase: "listening" });
            if (e.type === "noSpeech") trouble = { side, key: "silence" };
            if (e.type === "error" && !stopped.current) {
              const kind = dictationProblem(e.code);
              trouble = { side, key: kind, settings: kind !== "silence" && kind !== "busy" };
            }
          },
          { language: langs[side], handsFree: true },
        );
      } catch (e) {
        console.warn(`[traductor] no se pudo escuchar: ${e instanceof Error ? e.message : String(e)}`);
        trouble = { side, key: "failed", settings: true };
      }
      if (!alive.current) return;
      setHearing(null);
      if (said?.trim()) await add(side, said);
      else setProblem(trouble);
    },
    [hearing, busy, langs, add, dropBack],
  );

  const stopTranslating = useCallback(() => {
    abort.current?.abort();
    setTurns((all) => all.filter((x) => x.state !== "translating"));
  }, []);

  const setLang = useCallback((side: Side, lang: TalkLang) => {
    setLangs((l) => (l[other(side)] === lang ? { near: l.far, far: l.near } : { ...l, [side]: lang }));
    setLangFor(null);
    setProblem(null);
  }, []);

  const openSettingsFor = useCallback(
    (key: string) => {
      if (key === "permission") openAndExpectReturn(() => Linking.openSettings()).catch(() => setProblem((p) => p && { ...p, settings: false }));
      else onOpenVoiceSettings?.();
    },
    [onOpenVoiceSettings],
  );

  const half = (side: Side) => {
    const tr = t[side];
    const lang = langs[side];
    const hear = hearing?.side === side ? hearing.phase : null;
    const shown = last && last.text[lang] !== undefined ? last : null;
    const original = shown && shown.from !== lang ? shown.text[shown.from] : shown?.state === "done" ? shown.text[shown.to] : undefined;
    const incoming = last !== null && last.side !== side;
    const mineProblem = problem?.side === side ? problem : null;
    return (
      <View style={[styles.half, { backgroundColor: side === "far" ? kit.c.bgSunken : kit.c.bgPage }, side === "far" && facing && styles.turned]} testID={`talk-${side}`}>
        <View style={styles.head}>
          <Chip label={tr(`translate.names.${lang}`)} icon="language" onPress={() => setLangFor(side)} />
          <Text style={[kit.text("caption"), styles.grow, { color: kit.c.textSecondary }]} numberOfLines={2}>{tr("translate.hint")}</Text>
        </View>
        <ScrollView style={styles.flex} contentContainerStyle={styles.words} accessibilityLiveRegion="polite">
          {last === null ? (
            <>
              <Text style={[kit.text("title"), { color: kit.c.textSecondary }]}>{tr("translate.welcome")}</Text>
              {offer && side === "near" ? (
                <Banner
                  tone={smallModel ? "warning" : "info"}
                  message={`${smallModel ? `${tr("translate.smallModel")} ` : ""}${tr("translate.offer", { size: formatBytes(offer.sizeBytes, lang) })}`}
                  action={onOpenTranslators ? { label: tr("translate.offerOpen"), onPress: onOpenTranslators } : undefined}
                  testID="talk-offer"
                />
              ) : smallModel && side === "near" && !noRoom ? <Banner tone="warning" message={tr("translate.smallModel")} testID="talk-small-model" /> : null}
            </>
          ) : incoming && last.state === "translating" ? (
            <View style={styles.row}>
              <ActivityIndicator color={kit.c.accent} />
              <Text style={[kit.text("body"), { color: kit.c.textSecondary }]}>{tr("translate.translating")}</Text>
            </View>
          ) : (
            <>
              {shown ? <Text selectable style={[kit.text("titleLg"), { color: kit.c.textPrimary }]} testID={`talk-main-${side}`}>{shown.text[lang]}</Text> : null}
              {original ? <Text selectable style={[kit.text("body"), { color: kit.c.textSecondary }]} testID={`talk-other-${side}`}>{original}</Text> : null}
              {last.state === "failed" ? <Banner tone="warning" message={tr(`translate.failed.${last.why ?? "failed"}`)} testID={`talk-failed-${side}`} /> : null}
              {last.doubts.length > 0 ? (
                <Banner
                  tone="warning"
                  title={tr("translate.doubts.title")}
                  message={`${last.doubts.map((d) => tr(`translate.doubts.${d}`)).join(" ")} ${tr(incoming ? "translate.doubts.listener" : "translate.doubts.speaker")}`}
                  testID={`talk-doubt-${side}`}
                />
              ) : null}
              {noRoom && !incoming ? <Text style={[kit.text("caption"), { color: kit.c.textSecondary }]} testID="talk-no-room">{tr("translate.noRoom")}</Text> : null}
              {last.checking && !incoming ? <Text style={[kit.text("caption"), { color: kit.c.textSecondary }]}>{tr("translate.backChecking")}</Text> : null}
              {last.back && !incoming ? <Text style={[kit.text("body"), { color: kit.c.textSecondary }]} testID={`talk-back-${side}`}>{tr("translate.back", { text: last.back })}</Text> : null}
              {shown?.state === "done" && shown.by === "phrase" && incoming ? <Text style={[kit.text("caption"), { color: kit.c.textSecondary }]}>{tr("translate.written")}</Text> : null}
            </>
          )}
          {mineProblem ? (
            <Banner
              tone="warning"
              message={tr(`translate.hear.${mineProblem.key}`)}
              action={mineProblem.settings && (mineProblem.key === "permission" || onOpenVoiceSettings) ? { label: tr(mineProblem.key === "permission" ? "translate.openSettings" : "translate.openVoice"), onPress: () => openSettingsFor(mineProblem.key) } : undefined}
              testID={`talk-problem-${side}`}
            />
          ) : null}
        </ScrollView>
        <View style={styles.controls}>
          <Button label={tr("translate.phrases")} icon="chat" variant="secondary" onPress={() => setPhrasesFor(side)} disabled={busy} style={styles.grow} testID={`talk-phrases-${side}`} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tr(hear === "listening" ? "translate.micStop" : "translate.micStart")}
            accessibilityState={{ busy: hear !== null, disabled: busy && hear !== "listening" }}
            disabled={busy && hear !== "listening"}
            onPress={() => void listen(side)}
            testID={`talk-mic-${side}`}
            style={[styles.mic, { backgroundColor: hear === "listening" ? kit.c.danger : kit.c.accent }, busy && hear === null && styles.dim]}
          >
            {hear === "preparing" || hear === "writing" ? <ActivityIndicator color={kit.c.textOnAccent} /> : <NidoIcon name={hear === "listening" ? "stop" : "mic"} size={30} color={hear === "listening" ? kit.c.textOnDanger : kit.c.textOnAccent} />}
          </Pressable>
          <Button
            label={tr(speaking === side ? "translate.silence" : "translate.listenAgain")}
            icon={speaking === side ? "stop" : "speaker"}
            variant="secondary"
            disabled={busy || !shown || shown.state !== "done"}
            onPress={() => {
              if (speaking === side) {
                stopSpeaking();
                setSpeaking(null);
              } else if (shown) say(shown.text[lang]!, lang, side);
            }}
            style={styles.grow}
            testID={`talk-say-${side}`}
          />
        </View>
        {hear ? <Text style={[kit.text("label"), styles.centerText, { color: kit.c.textPrimary }]} accessibilityLiveRegion="polite">{tr(`translate.phase.${hear}`)}</Text> : null}
      </View>
    );
  };

  const near = t.near;
  return (
    <View style={[styles.flex, { backgroundColor: kit.c.bgPage }]} testID="talk-screen">
      {half("far")}
      <View style={[styles.bar, { backgroundColor: kit.c.cardBg, borderColor: kit.c.divider }]}>
        <IconButton icon="close" accessibilityLabel={near("translate.close")} onPress={onClose} testID="talk-close" />
        <IconButton icon="swap" accessibilityLabel={near("translate.swap")} onPress={() => !busy && setLangs((l) => ({ near: l.far, far: l.near }))} testID="talk-swap" />
        <Button label={near(facing ? "translate.sameSide" : "translate.faceToFace")} variant="tertiary" onPress={() => setFacing((f) => !f)} style={styles.grow} testID="talk-facing" />
        {translating ? (
          <IconButton icon="stop" accessibilityLabel={near("translate.stop")} onPress={stopTranslating} testID="talk-stop" />
        ) : (
          <IconButton icon="edit" accessibilityLabel={near("translate.type")} onPress={() => !busy && setTyping(true)} testID="talk-type" />
        )}
        <IconButton icon="more" accessibilityLabel={near("translate.all")} onPress={() => setShowAll(true)} testID="talk-all" />
      </View>
      {half("near")}

      <Sheet visible={phrasesFor !== null} title={phrasesFor ? t[phrasesFor]("translate.phrasesTitle") : ""} onDismiss={() => setPhrasesFor(null)} testID="talk-phrases">
        {phrasesFor ? (
          <PhraseList
            lang={langs[phrasesFor]}
            tr={t[phrasesFor]}
            onPick={(p) => {
              const side = phrasesFor;
              setPhrasesFor(null);
              void add(side, p.text[langs[side]], p);
            }}
          />
        ) : null}
      </Sheet>
      <Sheet visible={langFor !== null} title={langFor ? t[langFor]("translate.chooseLang") : ""} onDismiss={() => setLangFor(null)} testID="talk-langs">
        {TALK_LANGS.map((l, i) => (
          <ListRow key={l} title={i18n.getFixedT(l)(`translate.names.${l}`)} icon={langFor && langs[langFor] === l ? "check" : "language"} divider={i < TALK_LANGS.length - 1} onPress={() => langFor && setLang(langFor, l)} testID={`talk-lang-${l}`} />
        ))}
      </Sheet>
      <Sheet visible={typing} title={near("translate.typeTitle")} onDismiss={() => setTyping(false)} testID="talk-typing">
        <TextField label={near(`translate.names.${langs.near}`)} value={draft} onChangeText={setDraft} variant="multi" testID="talk-draft" />
        <Button
          label={near("translate.translate")}
          disabled={!draft.trim()}
          onPress={() => {
            const said = draft;
            setDraft("");
            setTyping(false);
            void add("near", said);
          }}
          fullWidth
          testID="talk-send"
        />
      </Sheet>
      <Sheet visible={showAll} title={near("translate.allTitle")} onDismiss={() => setShowAll(false)} testID="talk-history">
        <Text style={[kit.text("caption"), { color: kit.c.textSecondary }]}>{near("translate.notSaved")}</Text>
        <ScrollView style={styles.sheetList}>
          {turns.length === 0 ? <Text style={[kit.text("body"), { color: kit.c.textSecondary }]}>{near("translate.nothingYet")}</Text> : null}
          {turns.map((x) => (
            <View key={x.id} style={[styles.past, { borderColor: x.side === "near" ? kit.c.accent : kit.c.divider }]}>
              <Text selectable style={[kit.text("body"), { color: kit.c.textPrimary }]}>{x.text[x.from]}</Text>
              <Text selectable style={[kit.text("body"), { color: kit.c.textSecondary }]}>{x.text[x.to] ?? near("translate.noTranslation")}</Text>
              {x.doubts.length > 0 ? <Text style={[kit.text("caption"), { color: kit.c.warningText }]}>{near("translate.doubts.title")}</Text> : null}
            </View>
          ))}
        </ScrollView>
      </Sheet>
    </View>
  );
}

/** Las frases ya escritas, por grupos, en la lengua de quien las toca. */
function PhraseList({ lang, tr, onPick }: { lang: TalkLang; tr: (k: string) => string; onPick: (p: UrgentPhrase) => void }) {
  const kit = useKit();
  const [group, setGroup] = useState(URGENT_GROUPS[0]!);
  const list = URGENT_PHRASES.filter((p) => p.group === group);
  return (
    <>
      <View style={styles.groups}>
        {URGENT_GROUPS.map((g) => (
          <Chip key={g} icon={GROUP_ICON[g]} label={tr(`translate.groups.${g}`)} selected={g === group} onPress={() => setGroup(g)} />
        ))}
      </View>
      <ScrollView style={styles.sheetList}>
        {list.map((p, i) => (
          <ListRow key={p.text.es} title={p.text[lang]} divider={i < list.length - 1} onPress={() => onPick(p)} />
        ))}
      </ScrollView>
      <Text style={[kit.text("caption"), { color: kit.c.textSecondary }]}>{tr("translate.phrasesNote")}</Text>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  half: { flex: 1, padding: space[4], gap: space[3] },
  turned: { transform: [{ rotate: "180deg" }] },
  head: { flexDirection: "row", alignItems: "center", gap: space[3] },
  grow: { flex: 1 },
  words: { flexGrow: 1, justifyContent: "center", gap: space[3] },
  row: { flexDirection: "row", alignItems: "center", gap: space[3] },
  controls: { flexDirection: "row", alignItems: "center", gap: space[3] },
  mic: { width: 72, height: 72, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  dim: { opacity: 0.45 },
  centerText: { textAlign: "center" },
  bar: { flexDirection: "row", alignItems: "center", minHeight: TOUCH, borderTopWidth: 1, borderBottomWidth: 1, paddingHorizontal: space[2] },
  sheetList: { maxHeight: 360 },
  groups: { flexDirection: "row", flexWrap: "wrap", gap: space[2] },
  past: { borderLeftWidth: 3, paddingLeft: space[3], marginBottom: space[4], gap: space[1] },
});
