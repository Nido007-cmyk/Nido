/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * NIDO internal icon system v1 — UI glyph hygiene.
 *
 * After the icon migration, the audited UI surfaces must not render
 * emoji/symbol glyphs as icons, except the explicitly allowlisted ones:
 *
 * - KEEP per owner decision 2026-09-28: 🎭 tone, ⚡ energy/bolt,
 *   🐗 mascot, ● recording/telemetry dots, language flags, theme
 *   sun/moon. On 2026-12-12 the owner was asked again whether 🎭, ⚡,
 *   ☀️🌙 and ▲▼ should become icons now that bolt/sun/moon exist (v2);
 *   until he answers they stay, listed below.
 * - Emojis → icons lane 2026-12-12: 🧊/🔀/♻️ model residency became the
 *   v2 icons snowflake/swap/loop; ☑☐ became the kit Checkbox (or a drawn
 *   box); ▴▾ chev-up/chev-down; ◐ theme-system; ◉ memory; ○● step dots
 *   drawn as Views; ✓ beside names became the check icon.
 * - INTEGRITY lane 2026-09-28: ⏹/⏸ in ChatScreen message badges replaced
 *   with frozen NidoIcon stop/pause; ⏱ mapped to frozen NidoIcon warning
 *   (§4D glyph mapping closed 2026-10-05).
 * - Out of audited scope (owner to decide later): ▲▼ message feedback
 *   vote glyphs (ChatScreen), SystemMonitor (dead UI), dev-only screens.
 * - Box-drawing / arrows inside code comments are not UI.
 *
 * Locale strings (src/i18n/locales/*.json) are inventoried separately:
 * every glyph there must be in INTENTIONAL_LOCALE_GLYPHS (today only the
 * two owner keeps). The icon-in-a-string residue was emptied on
 * 2026-12-12: each surface now draws <NidoIcon> next to the text.
 *
 * If this test fails on a file you just edited, either map the glyph to a
 * registered icon (see iconRegistry.ts) or get owner sign-off and extend the
 * allowlist with the reason — never silently widen it.
 */
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(dirname(new URL(import.meta.url).pathname), "..", "..", "..", "..", "..");

const MIGRATED = [
  "src/ui/ChatHeader.tsx",
  "src/ui/Drawer.tsx",
  "src/ui/ChatScreen.tsx",
  "src/ui/chat/ChatMessageRow.tsx",
  "src/ui/chat/chatSend.ts",
  "src/ui/chat/ChatHome.tsx",
  "src/ui/chat/ChatComposer.tsx",
  "src/ui/CatalogItemCard.tsx",
  "src/ui/AccordionSection.tsx",
  "src/ui/ModelSetupScreen.tsx",
  "src/ui/MemorySettings.tsx",
  "src/ui/KnowledgeBaseScreen.tsx",
  "src/ui/PersonalDocumentsManager.tsx",
  "src/ui/components/SourceFootnotes.tsx",
  "src/ui/UsageStatsContent.tsx",
  "src/ui/ExecutionTelemetryScreen.tsx",
  "src/ui/PersonalitySettings.tsx",
  "src/ui/NidoScreen.tsx",
  "src/ui/nido/IdentityKeyLossView.tsx",
  "src/ui/nido/ConversationView.tsx",
  "src/ui/nido/ChatsTab.tsx",
  "src/ui/nido/ContactsTab.tsx",
  "src/ui/nido/LinkTab.tsx",
  "src/ui/nido/QrGrid.tsx",
  "src/ui/VoiceInputButton.tsx",
  "src/ui/VoiceSettings.tsx",
  "src/ui/PromptIdeasCarousel.tsx",
  "src/ui/components/ModelLoadErrorCard.tsx",
  "src/ui/SetupWizardScreen.tsx",
  // Emojis → icons lane 2026-12-12.
  "src/ui/EvaluationScreen.tsx",
  "src/ui/ProcessingIndicator.tsx",
  "src/ui/Toast.tsx",
  "src/ui/components/ReasoningPeek.tsx",
  "src/ui/NegotiationsTab.tsx",
  "src/ui/GuideOnboarding.tsx",
  "src/ui/components/MarkdownMessage.tsx",
  "src/ui/emergency/CprPractice.tsx",
  "src/ui/components/ThemeSelector.tsx",
  "src/ui/components/calm/MemoryChip.tsx",
  "src/ui/nido/nidoScreenModel.ts",
  "src/ui/NidoScreen.styles.ts",
];

// Glyphs allowed to remain, with the reason documented above.
const ALLOWLIST = new Set([
  "🎭", // tone selector — KEEP per owner decision (asked again 2026-12-12)
  "⚡", // energy/bolt — KEEP per owner decision (asked again 2026-12-12; a v2 bolt exists now)
  "🐗", // mascot header — brand identity, out of scope
  "●", // recording dot / telemetry pulse — decorative, not an icon
  "▲", "▼", // message feedback votes — owner decision pending (asked again 2026-12-12)
]);

// Emoji, technical symbols, dingbats, arrows and (since 2026-12-12) the
// geometric shapes block, where ● ○ ◐ ◉ ▲ ▼ ▴ ▾ ▶ ■ ◷ live. Before, that
// block was outside the pattern, so its allowlist entries never ran.
const GLYPH_RE =
  /[\u{1F000}-\u{1FAFF}\u2300-\u23FF\u25A0-\u25FF\u2600-\u27BF\u2B00-\u2BFF]\uFE0F?/u;

function stripComments(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:])\/\/.*$/gm, "$1");
}

describe("icon hygiene", () => {
  for (const rel of MIGRATED) {
    it(`${rel} has no non-allowlisted icon glyphs`, () => {
      const src = stripComments(readFileSync(join(SRC, rel), "utf8"));
      const bad: string[] = [];
      src.split("\n").forEach((line, i) => {
        for (const m of line.matchAll(new RegExp(GLYPH_RE, "gu"))) {
          const ch = m[0];
          if (ch === "️" || ALLOWLIST.has(ch)) continue;
          // Language flags + theme sun/moon live in i18n/theme, not these files,
          // but tolerate them if ever referenced here.
          if (/[\u{1F1E6}-\u{1F1FF}]/u.test(ch)) continue;
          bad.push(`L${i + 1}: ${ch}`);
        }
      });
      expect(bad).toEqual([]);
    });
  }

  it("AccordionSection still supports the kept tone/mascot glyphs", () => {
    const src = readFileSync(join(SRC, "src/ui/AccordionSection.tsx"), "utf8");
    expect(src).toContain("isIconName(icon)");
  });
});

/**
 * Locale-string glyph inventory (INTEGRITY lane 2026-09-28, emptied of
 * icon residue 2026-12-12).
 *
 * Every glyph found in en/es/pt.json must be INTENTIONAL. Today that is
 * only the two owner keeps, which the owner was asked about again on
 * 2026-12-12:
 * - "🎭" chatScreen.roleAssistant
 * - "⚡" processingIndicator.generating
 *
 * Icons never live inside a translated string: the surface draws a
 * <NidoIcon> next to the text. Language flags are content.
 *
 * The glyph-bearing keys must keep EN/ES/PT parity.
 */
const LOCALES = ["en", "es", "pt"] as const;

const INTENTIONAL_LOCALE_GLYPHS = new Set([
  "🎭", // roleAssistant — owner KEEP (pending his 2026-12-12 answer)
  "⚡", // processingIndicator.generating — owner KEEP (pending his 2026-12-12 answer)
]);

function localeGlyphMap(locale: string): Map<string, string[]> {
  const raw = JSON.parse(
    readFileSync(join(SRC, "src", "i18n", "locales", `${locale}.json`), "utf8")
  ) as unknown;
  const out = new Map<string, string[]>();
  const walk = (node: unknown, path: string): void => {
    if (typeof node === "string") {
      const glyphs = [...new Set([...node.matchAll(new RegExp(GLYPH_RE, "gu"))].map((m) => m[0]))]
        .filter((g) => g !== "️")
        .sort();
      if (glyphs.length > 0) out.set(path, glyphs);
      return;
    }
    if (node && typeof node === "object") {
      for (const [k, v] of Object.entries(node)) walk(v, path ? `${path}.${k}` : k);
    }
  };
  walk(raw, "");
  return out;
}

describe("locale glyph inventory", () => {
  it("every glyph in en/es/pt.json is an intentional owner keep", () => {
    const unknown: string[] = [];
    for (const locale of LOCALES) {
      for (const [path, glyphs] of localeGlyphMap(locale)) {
        for (const g of glyphs) {
          if (INTENTIONAL_LOCALE_GLYPHS.has(g)) continue;
          // Language flags are content (same tolerance as the .tsx audit).
          // Until 2026-12-12 this range started at U+0001 by mistake and
          // let every glyph through, so this check never failed.
          if (/[\u{1F1E6}-\u{1F1FF}]/u.test(g)) continue;
          unknown.push(`${locale}:${path} -> ${g}`);
        }
      }
    }
    expect(unknown).toEqual([]);
  });

  it("glyph-bearing keys keep EN/ES/PT parity", () => {
    const maps = LOCALES.map(localeGlyphMap);
    const keySets = maps.map((m) => new Set(m.keys()));
    expect([...keySets[1]].sort()).toEqual([...keySets[0]].sort());
    expect([...keySets[2]].sort()).toEqual([...keySets[0]].sort());
    for (const key of keySets[0]) {
      expect(maps[1].get(key)).toEqual(maps[0].get(key));
      expect(maps[2].get(key)).toEqual(maps[0].get(key));
    }
  });

  it("intentional allowlist is still honored (owner keeps did not regress)", () => {
    const en = localeGlyphMap("en");
    const flat = [...en.values()].flat();
    expect(flat).toContain("🎭");
    expect(flat).toContain("⚡");
  });
});
