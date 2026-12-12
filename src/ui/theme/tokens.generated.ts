/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/*
 * GENERADO por scripts/build-tokens.mjs desde tokens/nido.tokens.json.
 * No se edita a mano: se cambia el JSON (en los dos repos) y se regenera.
 */

export const TOKENS_SHA256 = "2f72135abf92946044941b7569ab1ccd37d70cc495702acf21212349bab03675";

export const nidoTokens = {
  "light": {
    "bgPage": "#F6F4EF",
    "bgSurface": "#FFFFFF",
    "bgRaised": "#EFECE5",
    "bgSunken": "#E9E5DC",
    "textPrimary": "#15201A",
    "textSecondary": "#4B564E",
    "textTertiary": "#5A645C",
    "textOnAccent": "#FFFFFF",
    "textOnDanger": "#FFFFFF",
    "accent": "#1E5B45",
    "accentText": "#174A38",
    "accentSoft": "#DCEBE3",
    "borderSubtle": "#EFECE5",
    "borderDefault": "#E4E0D7",
    "borderElevated": "#D3CEC3",
    "borderStrong": "#7E857E",
    "warningIcon": "#A47224",
    "warningText": "#8A5A12",
    "warningSoft": "#F7EBD3",
    "danger": "#B42318",
    "dangerText": "#912018",
    "dangerSoft": "#FBE6E2",
    "focusRing": "#1E5B45",
    "iconInk": "#1A201A",
    "iconGold": "#A87F2B",
    "accentGold": "#A87F2B",
    "buttonPrimaryBg": "#1E5B45",
    "buttonPrimaryText": "#FFFFFF",
    "buttonDangerBg": "#B42318",
    "buttonDangerText": "#FFFFFF",
    "fieldBorder": "#7E857E",
    "fieldBg": "#FFFFFF",
    "cardBg": "#FFFFFF",
    "cardBorder": "#E4E0D7",
    "divider": "#EFECE5"
  },
  "dark": {
    "bgPage": "#0E1411",
    "bgSurface": "#172019",
    "bgRaised": "#1F2A23",
    "bgSunken": "#121A15",
    "textPrimary": "#EEF1EC",
    "textSecondary": "#AEB8B0",
    "textTertiary": "#A6B0A8",
    "textOnAccent": "#0E1411",
    "textOnDanger": "#FFFFFF",
    "accent": "#7CC4A2",
    "accentText": "#9AD6B8",
    "accentSoft": "#1E3A2E",
    "borderSubtle": "#222C25",
    "borderDefault": "#2A362E",
    "borderElevated": "#3A473E",
    "borderStrong": "#6E7A71",
    "warningIcon": "#E3B868",
    "warningText": "#E3B868",
    "warningSoft": "#33260F",
    "danger": "#D43B2D",
    "dangerText": "#FF8A7A",
    "dangerSoft": "#3A1C18",
    "focusRing": "#7CC4A2",
    "iconInk": "#F7F5F0",
    "iconGold": "#E8C56B",
    "accentGold": "#E8C56B",
    "buttonPrimaryBg": "#7CC4A2",
    "buttonPrimaryText": "#0E1411",
    "buttonDangerBg": "#D43B2D",
    "buttonDangerText": "#FFFFFF",
    "fieldBorder": "#6E7A71",
    "fieldBg": "#172019",
    "cardBg": "#172019",
    "cardBorder": "#2A362E",
    "divider": "#222C25"
  },
  "type": {
    "family.sans": "Atkinson Hyperlegible Next",
    "family.serif": "Source Serif 4",
    "caption": {
      "size": 12,
      "line": 16,
      "weight": 500,
      "family": "sans"
    },
    "label": {
      "size": 13,
      "line": 18,
      "weight": 600,
      "family": "sans"
    },
    "body": {
      "size": 15,
      "line": 22,
      "weight": 400,
      "family": "sans",
      "pc": {
        "size": 16,
        "line": 24
      }
    },
    "bodyLg": {
      "size": 17,
      "line": 26,
      "weight": 400,
      "family": "sans"
    },
    "title": {
      "size": 20,
      "line": 26,
      "weight": 700,
      "family": "sans"
    },
    "titleLg": {
      "size": 24,
      "line": 30,
      "weight": 600,
      "family": "serif"
    },
    "display": {
      "size": 28,
      "line": 34,
      "weight": 600,
      "family": "serif"
    },
    "mono": {
      "size": 13,
      "line": 18,
      "weight": 400,
      "family": "mono"
    },
    "minSize": 12
  },
  "space": {
    "1": 4,
    "2": 8,
    "3": 12,
    "4": 16,
    "5": 20,
    "6": 24,
    "8": 32,
    "12": 48,
    "screen.mobile": 16,
    "screen.pc": 24
  },
  "radius": {
    "sm": 8,
    "md": 12,
    "lg": 16,
    "xl": 20,
    "pill": 9999
  },
  "elevation": {
    "flat": {
      "y": 0,
      "blur": 0,
      "opacity": 0
    },
    "raised": {
      "y": 2,
      "blur": 8,
      "opacity": 0.06
    },
    "overlay": {
      "y": 12,
      "blur": 32,
      "opacity": 0.14
    },
    "darkShadows": false
  },
  "motion": {
    "fast": 120,
    "base": 200,
    "slow": 240,
    "reduced": 150,
    "curve": "ease-out",
    "curveBezier": [
      0,
      0,
      0.58,
      1
    ],
    "distanceMin": 8,
    "distanceMax": 16
  },
  "touch": {
    "mobile": 48,
    "pc": 40,
    "pcNarrow": 44
  }
} as const;

export type NidoThemeTokens = typeof nidoTokens.light;
