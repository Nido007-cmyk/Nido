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
import React, { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Linking, ScrollView, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { TALK_LANGS, type TalkLang } from "../translate/translate";
import { URGENT_GROUPS, URGENT_PHRASES, type UrgentGroup, type UrgentPhrase } from "../translate/urgentPhrases";
import { displayLang, formatBytes } from "../utils/safeFormat";
import { openAndExpectReturn } from "../utils/systemDialogs";
import { NidoIcon, type IconName } from "./components/icons/NidoIcon";
import { Pressable } from "./components/Pressable";
import { Banner } from "./kit/Banner";
import { Button } from "./kit/Button";
import { Chip } from "./kit/Chip";
import { IconButton } from "./kit/IconButton";
import { ListRow } from "./kit/ListRow";
import { Sheet } from "./kit/Sheet";
import { TextField } from "./kit/TextField";
import { radius, space, TOUCH, useKit, type TypeRole } from "./kit/theme";
import { other, useTalk, type Side, type Turn } from "./useTalk";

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

/** Quien está enfrente lee de lejos: cuanto más corta la frase, más grande. */
const bigFor = (text: string): TypeRole => (text.length <= 60 ? "display" : text.length <= 160 ? "titleLg" : "title");

/** La lengua que más probablemente habla la otra persona. */
const PARTNER: Record<TalkLang, TalkLang> = { es: "en", en: "es", pt: "en" };

export function TalkScreen({ onClose, ensureModel, smallModel, onOpenTranslators, onOpenVoiceSettings }: TalkScreenProps) {
  const kit = useKit();
  const { i18n } = useTranslation();
  const mine = displayLang(i18n.language);
  const [langs, setLangs] = useState<Record<Side, TalkLang>>({ near: mine, far: PARTNER[mine] });
  const [facing, setFacing] = useState(true);
  const talk = useTalk({ langs, ensureModel });
  const { turns, hearing, problem, setProblem, speaking, conversing, offer, noRoom, busy, translating, add, say, hush } = talk;
  const [phrasesFor, setPhrasesFor] = useState<Side | null>(null);
  const [typing, setTyping] = useState(false);
  /** La frase que se corrige: el mismo papel de escribir, con lo que se oyó. */
  const [fixing, setFixing] = useState<Turn | null>(null);
  const [draft, setDraft] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [langFor, setLangFor] = useState<Side | null>(null);

  const t = useMemo(() => ({ near: i18n.getFixedT(langs.near), far: i18n.getFixedT(langs.far) }), [i18n, langs]);
  const last = turns[turns.length - 1] ?? null;
  const closeTyping = () => {
    setTyping(false);
    setFixing(null);
    setDraft("");
  };

  const setLang = useCallback((side: Side, lang: TalkLang) => {
    setLangs((l) => (l[other(side)] === lang ? { near: l.far, far: l.near } : { ...l, [side]: lang }));
    setLangFor(null);
    setProblem(null);
  }, [setProblem]);

  const openSettingsFor = useCallback(
    (key: string) => {
      if (key === "permission") openAndExpectReturn(() => Linking.openSettings()).catch(() => setProblem((p) => p && { ...p, settings: false }));
      else onOpenVoiceSettings?.();
    },
    [onOpenVoiceSettings, setProblem],
  );

  const half = (side: Side) => {
    const tr = t[side];
    const lang = langs[side];
    const hear = hearing?.side === side || hearing?.side === "both" ? hearing.phase : null;
    const shown = last && last.text[lang] !== undefined ? last : null;
    const original = shown && shown.from !== lang ? shown.text[shown.from] : shown?.state === "done" ? shown.text[shown.to] : undefined;
    const incoming = last !== null && last.side !== side;
    const mineProblem = problem?.side === side || problem?.side === "both" ? problem : null;
    return (
      <View style={[styles.half, { backgroundColor: side === "far" ? kit.c.bgSunken : kit.c.bgPage }, side === "far" && facing && styles.turned]} testID={`talk-${side}`}>
        <View style={styles.head}>
          <Chip label={tr(`translate.names.${lang}`)} icon="language" onPress={() => setLangFor(side)} />
          <Text style={[kit.text("caption"), styles.grow, { color: kit.c.textSecondary }]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7}>{tr("translate.hint")}</Text>
        </View>
        <ScrollView style={styles.flex} contentContainerStyle={styles.words} accessibilityLiveRegion="polite">
          {/* Delante de lo ya dicho: debajo de una frase larga, el aviso quedaba fuera de la vista. */}
          {mineProblem ? (
            <Banner
              tone="warning"
              message={tr(`translate.hear.${mineProblem.key}`)}
              action={mineProblem.settings && (mineProblem.key === "permission" || onOpenVoiceSettings) ? { label: tr(mineProblem.key === "permission" ? "translate.openSettings" : "translate.openVoice"), onPress: () => openSettingsFor(mineProblem.key) } : undefined}
              testID={`talk-problem-${side}`}
            />
          ) : null}
          {last === null ? (
            <>
              <Text style={[kit.text("title"), { color: kit.c.textSecondary }]}>{tr("translate.welcome")}</Text>
              {side === "near" ? <Text style={[kit.text("body"), { color: kit.c.textSecondary }]}>{tr("translate.converseHint")}</Text> : null}
              {offer && side === "near" ? (
                <Banner
                  tone={smallModel ? "warning" : "info"}
                  message={`${smallModel ? `${tr("translate.smallModel")} ` : ""}${tr("translate.offer", { size: formatBytes(offer.sizeBytes, lang) })}`}
                  action={onOpenTranslators ? { label: tr("translate.offerOpen"), onPress: onOpenTranslators } : undefined}
                  testID="talk-offer"
                />
              ) : smallModel && side === "near" && !noRoom ? <Banner tone="warning" message={tr("translate.smallModel")} testID="talk-small-model" /> : null}
            </>
          ) : incoming && last.state === "translating" && !shown ? (
            <View style={styles.row}>
              <ActivityIndicator color={kit.c.accent} />
              <Text style={[kit.text("body"), { color: kit.c.textSecondary }]}>{tr("translate.translating")}</Text>
            </View>
          ) : (
            <>
              {shown ? <Text selectable style={[kit.text(bigFor(shown.text[lang]!)), { color: last.state === "translating" && incoming ? kit.c.textSecondary : kit.c.textPrimary }]} testID={`talk-main-${side}`}>{shown.text[lang]}</Text> : null}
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
              {!incoming && last.by === "model" && last.state === "done" ? (
                <Button
                  label={tr("translate.fix")}
                  icon="edit"
                  variant="tertiary"
                  disabled={busy || conversing}
                  onPress={() => {
                    setDraft(last.text[last.from] ?? "");
                    setFixing(last);
                    setTyping(true);
                  }}
                  style={styles.start}
                  testID={`talk-fix-${side}`}
                />
              ) : null}
              {last.checking && !incoming && speaking === null ? <Text style={[kit.text("caption"), { color: kit.c.textSecondary }]}>{tr("translate.backChecking")}</Text> : null}
              {last.back && !incoming ? <Text style={[kit.text("body"), { color: kit.c.textSecondary }]} testID={`talk-back-${side}`}>{tr("translate.back", { text: last.back })}</Text> : null}
              {shown?.state === "done" && shown.by === "phrase" && incoming ? <Text style={[kit.text("caption"), { color: kit.c.textSecondary }]}>{tr("translate.written")}</Text> : null}
            </>
          )}
        </ScrollView>
        <View style={styles.controls}>
          <Button label={tr("translate.phrases")} icon="chat" variant="secondary" onPress={() => setPhrasesFor(side)} disabled={busy || conversing} style={styles.grow} testID={`talk-phrases-${side}`} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tr(hear === "listening" ? "translate.micStop" : "translate.micStart")}
            accessibilityState={{ busy: hear !== null, disabled: conversing || (busy && hear !== "listening") }}
            disabled={conversing || (busy && hear !== "listening")}
            onPress={() => void talk.listen(side)}
            testID={`talk-mic-${side}`}
            style={[styles.mic, { backgroundColor: hear === "listening" ? kit.c.danger : kit.c.accent }, (conversing || busy) && hear === null && styles.dim]}
          >
            {hear === "preparing" || hear === "writing" ? <ActivityIndicator color={kit.c.textOnAccent} /> : <NidoIcon name={hear === "listening" ? "stop" : "mic"} size={30} color={hear === "listening" ? kit.c.textOnDanger : kit.c.textOnAccent} />}
          </Pressable>
          <Button
            label={tr(speaking === side ? "translate.silence" : "translate.listenAgain")}
            icon={speaking === side ? "stop" : "speaker"}
            variant="secondary"
            disabled={busy || conversing || !shown || shown.state !== "done"}
            onPress={() => {
              if (speaking === side) hush();
              else if (shown) void say(shown.text[lang]!, lang, side);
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
  // Quien corrige lee la hoja en su lengua, aunque sea la persona de enfrente.
  const typeIn = fixing ? i18n.getFixedT(fixing.from) : near;
  return (
    <View style={[styles.flex, { backgroundColor: kit.c.bgPage }]} testID="talk-screen">
      {half("far")}
      <View style={[styles.bar, { backgroundColor: kit.c.cardBg, borderColor: kit.c.divider }]}>
        <IconButton icon="close" accessibilityLabel={near("translate.close")} onPress={onClose} testID="talk-close" />
        <IconButton icon="swap" accessibilityLabel={near("translate.swap")} onPress={() => !busy && !conversing && setLangs((l) => ({ near: l.far, far: l.near }))} testID="talk-swap" />
        <Button
          label={near(conversing ? "translate.converseStop" : "translate.converse")}
          icon={conversing ? "stop" : "chat"}
          variant={conversing ? "danger" : "primary"}
          onPress={() => void talk.converse()}
          disabled={!conversing && busy}
          accessibilityHint={near("translate.converseHint")}
          style={styles.grow}
          testID="talk-converse"
        />
        {translating && !conversing ? (
          <IconButton icon="stop" accessibilityLabel={near("translate.stop")} onPress={talk.stopTranslating} testID="talk-stop" />
        ) : (
          <IconButton icon="edit" accessibilityLabel={near("translate.type")} onPress={() => !busy && !conversing && setTyping(true)} testID="talk-type" />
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
      <Sheet visible={typing} title={typeIn(fixing ? "translate.fixTitle" : "translate.typeTitle")} onDismiss={closeTyping} testID="talk-typing">
        <TextField label={typeIn(`translate.names.${fixing?.from ?? langs.near}`)} value={draft} onChangeText={setDraft} variant="multi" testID="talk-draft" />
        <Button
          label={typeIn("translate.translate")}
          disabled={!draft.trim()}
          onPress={() => {
            const said = draft;
            const old = fixing;
            closeTyping();
            void (old ? talk.correct(old.id, said) : add("near", said));
          }}
          fullWidth
          testID="talk-send"
        />
      </Sheet>
      <Sheet visible={showAll} title={near("translate.allTitle")} onDismiss={() => setShowAll(false)} testID="talk-history">
        <Button label={near(facing ? "translate.sameSide" : "translate.faceToFace")} icon="swap" variant="secondary" onPress={() => { setFacing((f) => !f); setShowAll(false); }} testID="talk-facing" />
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
  start: { alignSelf: "flex-start" },
  centerText: { textAlign: "center" },
  bar: { flexDirection: "row", alignItems: "center", minHeight: TOUCH, borderTopWidth: 1, borderBottomWidth: 1, paddingHorizontal: space[2] },
  sheetList: { maxHeight: 360 },
  groups: { flexDirection: "row", flexWrap: "wrap", gap: space[2] },
  past: { borderLeftWidth: 3, paddingLeft: space[3], marginBottom: space[4], gap: space[1] },
});
