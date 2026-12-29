/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * «Traducir» bajo un mensaje que llegó en otra lengua. Lo hace el teléfono con
 * el mismo traductor que la charla cara a cara. Lo traducido solo está en la
 * pantalla: no se guarda, para que un mensaje que se borra no deje copia.
 */
import { useEffect, useRef, useState } from "react";
import { Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { llamaEngine } from "../../inference/LlamaEngine";
import { detectTextLang } from "../../rag/grounding";
import { translateLong, TranslatorBusyError, type TalkLang } from "../../translate/translate";
import { dropTranslator, installedTranslator, isTranslatorFile, loadTranslator } from "../../translate/translatorModel";
import { displayLang } from "../../utils/safeFormat";
import { Pressable } from "../components/Pressable";
import type { NidoScreenStyles } from "../NidoScreen.styles";

/** La lengua en que suele escribir: para los mensajes tan cortos que no lo dicen («ok, thanks»). */
export function usualLang(texts: readonly string[]): TalkLang | null {
  const count: Partial<Record<TalkLang, number>> = {};
  for (const x of texts.slice(-30)) {
    const lang = detectTextLang(x);
    if (lang) count[lang] = (count[lang] ?? 0) + 1;
  }
  const [first] = (Object.entries(count) as [TalkLang, number][]).sort((a, b) => b[1] - a[1]);
  return first?.[0] ?? null;
}

type State = { phase: "idle" } | { phase: "working"; text?: string } | { phase: "done"; text: string; doubtful: boolean } | { phase: "failed"; why: "noModel" | "busy" | "failed" };

export function TranslateMessage({ text, usual, styles }: { text: string; usual: TalkLang | null; styles: NidoScreenStyles }) {
  const { t, i18n } = useTranslation();
  const [state, setState] = useState<State>({ phase: "idle" });
  const running = useRef<AbortController | null>(null);
  useEffect(() => () => running.current?.abort(), []);
  const mine = displayLang(i18n.language) as TalkLang;
  const from = detectTextLang(text) ?? usual;
  if (!from || from === mine || !/\p{L}{2}/u.test(text)) return null;

  const run = async () => {
    const control = new AbortController();
    running.current = control;
    const show = (s: State) => {
      if (!control.signal.aborted) setState(s);
    };
    show({ phase: "working" });
    // Si la charla cara a cara ya lo tenía cargado, se le deja.
    const already = llamaEngine.isLoaded && isTranslatorFile(llamaEngine.getModelInfo()?.filename);
    try {
      if (llamaEngine.isGenerating()) throw new TranslatorBusyError("The model is busy.");
      const own = await installedTranslator();
      const dedicated = own !== null && (await loadTranslator(llamaEngine, own));
      if (!dedicated && !llamaEngine.isLoaded) return show({ phase: "failed", why: "noModel" });
      const r = await translateLong(llamaEngine, text, from, mine, control.signal, dedicated ? "translator" : "chat", (partial) => show({ phase: "working", text: partial }));
      show({ phase: "done", text: r.text, doubtful: r.doubts.length > 0 });
    } catch (e) {
      show({ phase: "failed", why: e instanceof TranslatorBusyError ? "busy" : "failed" });
    } finally {
      if (!already) await dropTranslator(llamaEngine).catch((e: unknown) => console.warn(`[traductor] sigue cargado: ${e instanceof Error ? e.message : String(e)}`));
    }
  };

  if (state.phase === "idle" || state.phase === "failed") {
    return (
      <View>
        {state.phase === "failed" ? <Text style={styles.bubbleMeta}>{t(`translate.failed.${state.why}`)}</Text> : null}
        <Pressable onPress={() => void run()} hitSlop={8} style={styles.mapAction} accessibilityRole="button" accessibilityLabel={t("translate.translate")} testID="message-translate">
          <Text style={styles.retryActionText}>{t("translate.translate")}</Text>
        </Pressable>
      </View>
    );
  }
  return (
    <View style={styles.translated} accessibilityLiveRegion="polite">
      {state.phase === "working" ? <Text style={styles.translatedNote}>{t("translate.translating")}</Text> : null}
      {state.text ? (
        <Text style={styles.bubbleText} testID="message-translation">
          {state.text}
        </Text>
      ) : null}
      {state.phase === "done" && state.doubtful ? <Text style={styles.translatedNote}>{t("translate.doubts.title")}</Text> : null}
    </View>
  );
}
