/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * NIDO en el inicio del chat: saluda, se deja tocar y, si nadie le hace caso
 * durante un minuto, se duerme. Al tocarlo, al tocar algo del inicio o al
 * escribir, se despierta.
 *
 * Mientras nadie haya abierto el editor ofrece vestirlo; después, ya no.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Keyboard, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useTranslation } from "react-i18next";
import { NidoMascot } from "../components/calm/NidoMascot";
import { NidoIcon } from "../components/icons/NidoIcon";
import { Pressable } from "../components/Pressable";
import { fontFace, space, TOUCH, useKit } from "../kit/theme";
import { HOP_REACH } from "../mascot/hop";
import { useMascotHidden, useMascotLoaded, useMascotUntouched } from "../mascot/lookStore";

const NAP_AFTER_MS = 60_000;

/** El saludo que toca a esa hora. */
export function greetingAt(hour: number): "morning" | "afternoon" | "night" {
  return hour >= 5 && hour < 12 ? "morning" : hour >= 12 && hour < 19 ? "afternoon" : "night";
}

/** Lo que se queda alrededor: el aire de la pantalla y el de su salto. */
const AIR = 40;
const LEAST = 76;
/** En una tablet hay más sitio, y se le nota. */
const most = (window: number) => (window > 1100 ? 320 : 240);

/**
 * El tamaño que cabe entero en ese alto; 0 si no se vería bien. `room` null: aún no se ha medido, y se calcula por la ventana.
 * Lo que mide incluye el aire de su salto encima (`HOP_REACH`), que pone `NidoMascot`.
 */
export function homeMascotSize(room: number | null, window: number, button: boolean): number {
  const size = Math.min(most(window), room === null ? Math.round(window * 0.2) : Math.floor((room - AIR - (button ? TOUCH : 0)) / (1 + HOP_REACH)));
  return size < LEAST ? 0 : size;
}

/**
 * `poke`: sube cada vez que la persona toca algo del inicio. Escribir (el
 * teclado abierto) también lo tiene despierto: antes solo lo despertaba
 * tocarlo a él, y se dormía delante de quien estaba escribiendo (auditoría
 * de la mascota, 2026-12-25, F3).
 */
export function HomeMascot({ onDress, room, poke = 0 }: { onDress: () => void; room: number | null; poke?: number }) {
  const kit = useKit();
  const { t } = useTranslation();
  const { height } = useWindowDimensions();
  const untouched = useMascotUntouched();
  const hidden = useMascotHidden();
  const loaded = useMascotLoaded();
  const [asleep, setAsleep] = useState(false);
  const nap = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const typing = useRef(false);
  const wake = useCallback(() => {
    setAsleep(false);
    clearTimeout(nap.current);
    if (!typing.current) nap.current = setTimeout(() => setAsleep(true), NAP_AFTER_MS);
  }, []);
  useEffect(() => {
    wake();
    return () => clearTimeout(nap.current);
  }, [wake, poke]);
  useEffect(() => {
    const shown = Keyboard.addListener("keyboardDidShow", () => {
      typing.current = true;
      wake();
    });
    const gone = Keyboard.addListener("keyboardDidHide", () => {
      typing.current = false;
      wake();
    });
    return () => {
      shown.remove();
      gone.remove();
    };
  }, [wake]);

  const size = homeMascotSize(room, height, untouched);
  // Escondido en Ajustes: ni NIDO ni el «Vísteme». Hasta leer lo guardado no
  // sale: antes «Vísteme» llegaba un instante tarde y NIDO cambiaba de tamaño
  // delante de la persona (auditoría de la mascota, 2026-12-25, F5).
  if (size === 0 || hidden || !loaded) return null;
  return (
    <View style={styles.stage}>
      <NidoMascot role="welcome" size={size} mood={asleep ? "asleep" : "waving"} onTouch={wake} />
      {untouched && (
        <Pressable onPress={onDress} accessibilityRole="button" accessibilityLabel={t("mascot.open")} style={styles.dress} testID="home-dress-mascot">
          <Text style={[kit.text("label"), fontFace("sans", 700), { color: kit.c.accentText }]}>{t("mascot.dressMe")}</Text>
          <NidoIcon name="chev-right" size={14} color={kit.c.accentText} goldColor={kit.c.accentText} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { alignItems: "center" },
  dress: { minHeight: TOUCH, flexDirection: "row", alignItems: "center", gap: space[1], paddingHorizontal: space[4] },
});
