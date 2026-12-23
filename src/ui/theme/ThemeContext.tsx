/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import React, { createContext, useContext, useEffect, useState, useMemo, useCallback } from "react";
import { impact, ImpactFeedbackStyle } from "../../services/haptics";
import {
  ThemeId,
  ThemePref,
  FontScale,
  getThemePref,
  setThemePref as persistThemePref,
  resolveThemeId,
  getFontScale,
  setFontScale as persistFontScale,
} from "../../models/settings";
import { getThemeColors, daylightTheme, Colors } from "./colors";
import { syncWindowBackground } from "../../services/systemUi";
import { getTypography, Typography } from "./typography";
import { useSystemScheme } from "./useSystemScheme";

interface ThemeContextType {
  /** El tema que se pinta, con «Como el sistema» ya resuelto. */
  themeId: ThemeId;
  /** Lo que la persona eligió: un tema fijo o seguir al sistema. */
  themePref: ThemePref;
  fontScale: FontScale;
  colors: Colors;
  typography: Typography;
  setTheme: (theme: ThemePref) => Promise<void>;
  setFontScale: (scale: FontScale) => Promise<void>;
}

const ThemeContext = createContext<ThemeContextType>({
  themeId: "daylight",
  themePref: "system",
  fontScale: "standard",
  colors: daylightTheme,
  typography: getTypography("standard"),
  setTheme: async () => {},
  setFontScale: async () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [themePref, setThemePrefState] = useState<ThemePref>("system");
  // El esquema del teléfono (claro u oscuro); cambia en vivo cuando la
  // persona lo cambia en Android, y «Como el sistema» lo sigue.
  const scheme = useSystemScheme();
  const themeId = resolveThemeId(themePref, scheme);
  const [fontScale, setFontScaleState] = useState<FontScale>("standard");

  useEffect(() => {
    (async () => {
      const [savedTheme, savedScale] = await Promise.all([
        getThemePref(),
        getFontScale(),
      ]);
      setThemePrefState(savedTheme);
      setFontScaleState(savedScale);
    })();
  }, []);

  const setTheme = useCallback(async (newTheme: ThemePref) => {
    setThemePrefState(newTheme);
    impact(ImpactFeedbackStyle.Light);
    await persistThemePref(newTheme);
  }, []);

  const setFontScale = useCallback(async (newScale: FontScale) => {
    setFontScaleState(newScale);
    impact(ImpactFeedbackStyle.Light);
    await persistFontScale(newScale);
  }, []);

  const currentColors = useMemo(() => getThemeColors(themeId), [themeId]);
  // La ventana nativa de Android sigue al tema que se pinta, también con
  // «Como el sistema» cuando el teléfono pasa de claro a oscuro.
  useEffect(() => {
    syncWindowBackground(currentColors.bg.black);
  }, [currentColors]);
  const currentTypography = useMemo(() => getTypography(fontScale), [fontScale]);

  const value = useMemo(
    () => ({
      themeId,
      themePref,
      fontScale,
      colors: currentColors,
      typography: currentTypography,
      setTheme,
      setFontScale,
    }),
    [themeId, themePref, fontScale, currentColors, currentTypography, setTheme, setFontScale]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextType {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
}
