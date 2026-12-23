/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * NIDO internal icon system — registry.
 *
 * Maps the 40 frozen icon names (frozen-v1, FINAL APPROVED 2026-09-28)
 * and the shared-UI glyphs (v2, vector source in tokens/nido.icons.json,
 * the same file NIDO PC uses) to their production PNG assets.
 *
 * Assets are two-layer white-on-transparent PNGs at @1x/@2x/@3x/@4x (the
 * v2 ones rendered by scripts/render-icons.mjs); `NidoIcon` tints them at runtime with
 * the theme's `icon.ink` / `icon.gold` tokens. `require()` paths MUST stay
 * string literals — Metro statically analyzes them.
 *
 * Zero new dependencies. Do not add a vector library here.
 */
import type { ImageRequireSource } from "react-native";

export const ICON_NAMES = [
  "new-chat",
  "memory",
  "knowledge",
  "activity",
  "models",
  "pairing",
  "security",
  "appearance",
  "chat",
  "devices",
  "deep-research",
  "ideas",
  "telemetry",
  "compass",
  "wizard",
  "back",
  "close",
  "search",
  "send",
  "stop",
  "play",
  "pause",
  "add",
  "delete",
  "check",
  "menu",
  "download",
  "refresh",
  "copy",
  "external",
  "mic",
  "settings",
  "language",
  "warning",
  "error",
  "success",
  "info",
  "chev-up",
  "chev-down",
  "chev-right",
  // UI común (v2): tokens/nido.icons.json, pintados con scripts/render-icons.mjs
  "agenda",
  "backup",
  "bell",
  "bolt",
  "choking",
  "clock",
  "drop",
  "earthquake",
  "edit",
  "emergency",
  "eye",
  "eye-off",
  "flag",
  "flame",
  "flask",
  "heart-pulse",
  "hurricane",
  "library",
  "link",
  "lock",
  "loop",
  "map",
  "moon",
  "more",
  "nest",
  "phone",
  "photo",
  "share",
  "shirt",
  "snowflake",
  "speaker",
  "summary",
  "sun",
  "swap",
  "theme-system",
  "thinking",
  "thumb-down",
  "thumb-up",
  "upload",
  "user",
  "voice",
] as const;

export type IconName = (typeof ICON_NAMES)[number];

/** Icons carrying a gold accent layer: the 13 of frozen-v1 plus the v2 ones whose twoTone is true. */
export const TWO_TONE_ICONS: ReadonlySet<IconName> = new Set<IconName>([
  "new-chat",
  "memory",
  "knowledge",
  "activity",
  "models",
  "pairing",
  "security",
  "chat",
  "devices",
  "deep-research",
  "ideas",
  "telemetry",
  "wizard",
  // UI común (v2)
  "agenda",
  "choking",
  "drop",
  "earthquake",
  "emergency",
  "flame",
  "flask",
  "heart-pulse",
  "hurricane",
  "lock",
  "map",
  "nest",
  "photo",
  "shirt",
  "summary",
  "thinking",
]);

const INK: Record<IconName, ImageRequireSource> = {
  "new-chat": require("../../../../assets/icons/ink/nido-new-chat.png"),
  "memory": require("../../../../assets/icons/ink/nido-memory.png"),
  "knowledge": require("../../../../assets/icons/ink/nido-knowledge.png"),
  "activity": require("../../../../assets/icons/ink/nido-activity.png"),
  "models": require("../../../../assets/icons/ink/nido-models.png"),
  "pairing": require("../../../../assets/icons/ink/nido-pairing.png"),
  "security": require("../../../../assets/icons/ink/nido-security.png"),
  "appearance": require("../../../../assets/icons/ink/nido-appearance.png"),
  "chat": require("../../../../assets/icons/ink/nido-chat.png"),
  "devices": require("../../../../assets/icons/ink/nido-devices.png"),
  "deep-research": require("../../../../assets/icons/ink/nido-deep-research.png"),
  "ideas": require("../../../../assets/icons/ink/nido-ideas.png"),
  "telemetry": require("../../../../assets/icons/ink/nido-telemetry.png"),
  "compass": require("../../../../assets/icons/ink/nido-compass.png"),
  "wizard": require("../../../../assets/icons/ink/nido-wizard.png"),
  "back": require("../../../../assets/icons/ink/nido-back.png"),
  "close": require("../../../../assets/icons/ink/nido-close.png"),
  "search": require("../../../../assets/icons/ink/nido-search.png"),
  "send": require("../../../../assets/icons/ink/nido-send.png"),
  "stop": require("../../../../assets/icons/ink/nido-stop.png"),
  "play": require("../../../../assets/icons/ink/nido-play.png"),
  "pause": require("../../../../assets/icons/ink/nido-pause.png"),
  "add": require("../../../../assets/icons/ink/nido-add.png"),
  "delete": require("../../../../assets/icons/ink/nido-delete.png"),
  "check": require("../../../../assets/icons/ink/nido-check.png"),
  "menu": require("../../../../assets/icons/ink/nido-menu.png"),
  "download": require("../../../../assets/icons/ink/nido-download.png"),
  "refresh": require("../../../../assets/icons/ink/nido-refresh.png"),
  "copy": require("../../../../assets/icons/ink/nido-copy.png"),
  "external": require("../../../../assets/icons/ink/nido-external.png"),
  "mic": require("../../../../assets/icons/ink/nido-mic.png"),
  "settings": require("../../../../assets/icons/ink/nido-settings.png"),
  "language": require("../../../../assets/icons/ink/nido-language.png"),
  "warning": require("../../../../assets/icons/ink/nido-warning.png"),
  "error": require("../../../../assets/icons/ink/nido-error.png"),
  "success": require("../../../../assets/icons/ink/nido-success.png"),
  "info": require("../../../../assets/icons/ink/nido-info.png"),
  "chev-up": require("../../../../assets/icons/ink/nido-chev-up.png"),
  "chev-down": require("../../../../assets/icons/ink/nido-chev-down.png"),
  "chev-right": require("../../../../assets/icons/ink/nido-chev-right.png"),
  "agenda": require("../../../../assets/icons/ink/nido-agenda.png"),
  "backup": require("../../../../assets/icons/ink/nido-backup.png"),
  "bell": require("../../../../assets/icons/ink/nido-bell.png"),
  "bolt": require("../../../../assets/icons/ink/nido-bolt.png"),
  "choking": require("../../../../assets/icons/ink/nido-choking.png"),
  "clock": require("../../../../assets/icons/ink/nido-clock.png"),
  "drop": require("../../../../assets/icons/ink/nido-drop.png"),
  "earthquake": require("../../../../assets/icons/ink/nido-earthquake.png"),
  "edit": require("../../../../assets/icons/ink/nido-edit.png"),
  "emergency": require("../../../../assets/icons/ink/nido-emergency.png"),
  "eye": require("../../../../assets/icons/ink/nido-eye.png"),
  "eye-off": require("../../../../assets/icons/ink/nido-eye-off.png"),
  "flag": require("../../../../assets/icons/ink/nido-flag.png"),
  "flame": require("../../../../assets/icons/ink/nido-flame.png"),
  "flask": require("../../../../assets/icons/ink/nido-flask.png"),
  "heart-pulse": require("../../../../assets/icons/ink/nido-heart-pulse.png"),
  "hurricane": require("../../../../assets/icons/ink/nido-hurricane.png"),
  "library": require("../../../../assets/icons/ink/nido-library.png"),
  "link": require("../../../../assets/icons/ink/nido-link.png"),
  "lock": require("../../../../assets/icons/ink/nido-lock.png"),
  "loop": require("../../../../assets/icons/ink/nido-loop.png"),
  "map": require("../../../../assets/icons/ink/nido-map.png"),
  "moon": require("../../../../assets/icons/ink/nido-moon.png"),
  "more": require("../../../../assets/icons/ink/nido-more.png"),
  "nest": require("../../../../assets/icons/ink/nido-nest.png"),
  "phone": require("../../../../assets/icons/ink/nido-phone.png"),
  "photo": require("../../../../assets/icons/ink/nido-photo.png"),
  "share": require("../../../../assets/icons/ink/nido-share.png"),
  "shirt": require("../../../../assets/icons/ink/nido-shirt.png"),
  "snowflake": require("../../../../assets/icons/ink/nido-snowflake.png"),
  "speaker": require("../../../../assets/icons/ink/nido-speaker.png"),
  "summary": require("../../../../assets/icons/ink/nido-summary.png"),
  "sun": require("../../../../assets/icons/ink/nido-sun.png"),
  "swap": require("../../../../assets/icons/ink/nido-swap.png"),
  "theme-system": require("../../../../assets/icons/ink/nido-theme-system.png"),
  "thinking": require("../../../../assets/icons/ink/nido-thinking.png"),
  "thumb-down": require("../../../../assets/icons/ink/nido-thumb-down.png"),
  "thumb-up": require("../../../../assets/icons/ink/nido-thumb-up.png"),
  "upload": require("../../../../assets/icons/ink/nido-upload.png"),
  "user": require("../../../../assets/icons/ink/nido-user.png"),
  "voice": require("../../../../assets/icons/ink/nido-voice.png"),
};

const GOLD: Record<IconName, ImageRequireSource> = {
  "new-chat": require("../../../../assets/icons/gold/nido-new-chat.png"),
  "memory": require("../../../../assets/icons/gold/nido-memory.png"),
  "knowledge": require("../../../../assets/icons/gold/nido-knowledge.png"),
  "activity": require("../../../../assets/icons/gold/nido-activity.png"),
  "models": require("../../../../assets/icons/gold/nido-models.png"),
  "pairing": require("../../../../assets/icons/gold/nido-pairing.png"),
  "security": require("../../../../assets/icons/gold/nido-security.png"),
  "chat": require("../../../../assets/icons/gold/nido-chat.png"),
  "devices": require("../../../../assets/icons/gold/nido-devices.png"),
  "deep-research": require("../../../../assets/icons/gold/nido-deep-research.png"),
  "ideas": require("../../../../assets/icons/gold/nido-ideas.png"),
  "telemetry": require("../../../../assets/icons/gold/nido-telemetry.png"),
  "wizard": require("../../../../assets/icons/gold/nido-wizard.png"),
  // UI común (v2): la capa oro de los glifos con acento.
  "agenda": require("../../../../assets/icons/gold/nido-agenda.png"),
  "choking": require("../../../../assets/icons/gold/nido-choking.png"),
  "drop": require("../../../../assets/icons/gold/nido-drop.png"),
  "earthquake": require("../../../../assets/icons/gold/nido-earthquake.png"),
  "emergency": require("../../../../assets/icons/gold/nido-emergency.png"),
  "flame": require("../../../../assets/icons/gold/nido-flame.png"),
  "flask": require("../../../../assets/icons/gold/nido-flask.png"),
  "heart-pulse": require("../../../../assets/icons/gold/nido-heart-pulse.png"),
  "hurricane": require("../../../../assets/icons/gold/nido-hurricane.png"),
  "lock": require("../../../../assets/icons/gold/nido-lock.png"),
  "map": require("../../../../assets/icons/gold/nido-map.png"),
  "nest": require("../../../../assets/icons/gold/nido-nest.png"),
  "photo": require("../../../../assets/icons/gold/nido-photo.png"),
  "shirt": require("../../../../assets/icons/gold/nido-shirt.png"),
  "summary": require("../../../../assets/icons/gold/nido-summary.png"),
  "thinking": require("../../../../assets/icons/gold/nido-thinking.png"),
} as Record<IconName, ImageRequireSource>;

export function hasGoldLayer(name: IconName): boolean {
  return TWO_TONE_ICONS.has(name);
}

/** Type guard: true when a string is a registered icon name. */
const NAME_SET: ReadonlySet<string> = new Set<string>(ICON_NAMES);
export function isIconName(value: string): value is IconName {
  return NAME_SET.has(value);
}

export function iconInkSource(name: IconName): ImageRequireSource {
  return INK[name];
}

export function iconGoldSource(name: IconName): ImageRequireSource | undefined {
  return hasGoldLayer(name) ? GOLD[name] : undefined;
}
