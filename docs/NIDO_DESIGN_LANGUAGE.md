> **Language:** English · [Español](es/NIDO_DESIGN_LANGUAGE.md)

# NIDO Design Language

**Status:** v1, describes the shared UI of NIDO for Android and NIDO PC as it is in the code (December 2026).
**Rule:** the UI *represents* NIDO's rules. It never weakens the Policy Engine, consent, minimum disclosure or local-first to simplify a screen.

Both apps share one visual system. The source of truth is two files kept identical in both repositories:

- `tokens/nido.tokens.json`: colors, type, spacing, radii, elevation, motion and touch sizes. `scripts/build-tokens.mjs` generates `src/ui/theme/tokens.generated.ts` (Android) and the CSS variables of NIDO PC. A SHA-256 fingerprint in the tests of both repositories fails if the two copies drift apart.
- `tokens/nido.icons.json`: the glyphs added for the shared UI, also fingerprinted in both repositories.

A value is changed in the JSON (in both repositories) and regenerated. Generated files are never edited by hand.

---

## 1. Principles

1. **Calm before clever.** A screen is a quiet room, not a cockpit. Nothing pulses or begs for attention unless a person has to decide something.
2. **Private is visible, never noisy.** Where data goes is always one glance away, in plain words.
3. **Legible first.** The typeface, the minimum text size and every contrast pair are chosen so the app reads well for tired eyes, low vision and bright sunlight.
4. **One idea per card, one main action per screen.**
5. **The same NIDO on phone and computer.** Same colors, type, icons and components; only sizes adapt to touch or pointer.
6. **The agent is someone you talk to.** Home starts a conversation; it is not a control panel.

---

## 2. Themes

Three choices in Settings, the same on both apps:

| Choice | Theme id | What it is |
|---|---|---|
| Daylight | `daylight` | Light: warm paper background, pine green accent. |
| Night Garden | `nightgarden` | Dark: deep green-black background, mint accent. Shadows are off in dark (`elevation.darkShadows: false`); depth comes from lighter surfaces. |
| Match system | `system` | Follows the phone or computer between light and dark. **Default for new installs.** |

On Android the native window (seen while opening, rotating or switching apps) takes the page background of the theme in use, through `expo-system-ui`.

---

## 3. Color

All colors come from the tokens. Components never write a hex value; they ask the theme for a role.

### Roles

| Role | Daylight | Night Garden | Use |
|---|---|---|---|
| `bgPage` | `#F6F4EF` | `#0E1411` | Screen background |
| `bgSurface` | `#FFFFFF` | `#172019` | Cards, sheets, fields |
| `bgRaised` | `#EFECE5` | `#1F2A23` | Secondary surfaces, pressed rows |
| `bgSunken` | `#E9E5DC` | `#121A15` | Wells, tracks |
| `textPrimary` | `#15201A` | `#EEF1EC` | Main text |
| `textSecondary` | `#4B564E` | `#AEB8B0` | Supporting text |
| `textTertiary` | `#5A645C` | `#A6B0A8` | Hints, metadata |
| `accent` | `#1E5B45` | `#7CC4A2` | Primary actions, active states, focus |
| `accentText` | `#174A38` | `#9AD6B8` | Links and accent text |
| `accentSoft` | `#DCEBE3` | `#1E3A2E` | Tinted surface for selected or positive content |
| `accentGold` / `iconGold` | `#A87F2B` | `#E8C56B` | Fine accent only: the second tone of two-tone icons, thin highlights |
| `warningIcon` | `#A47224` | `#E3B868` | Warning glyphs |
| `warningText` | `#8A5A12` | `#E3B868` | Warning text |
| `warningSoft` | `#F7EBD3` | `#33260F` | Warning banners |
| `danger` | `#B42318` | `#D43B2D` | Destructive fills, emergency |
| `dangerText` | `#912018` | `#FF8A7A` | Error and danger text |
| `dangerSoft` | `#FBE6E2` | `#3A1C18` | Error banners |
| `borderDefault` | `#E4E0D7` | `#2A362E` | Card and divider lines |
| `borderStrong` / `fieldBorder` | `#7E857E` | `#6E7A71` | Field outlines, secondary buttons |

### Pairing rules

- Text on a filled button uses the button's own text role: `buttonPrimaryText` on `buttonPrimaryBg`, `buttonDangerText` on `buttonDangerBg`. Anything drawn on a danger fill uses `buttonDangerText`, never the primary text color.
- `accentGold` is never body text: in Daylight it measures 3.66:1 on white, enough for an icon stroke, not for words.
- Emergency red is the danger role (`emergencyRed()` in `src/ui/theme/emergencyRed.ts`), with white on top. It is reserved for emergencies and destructive actions.
- State is never color only: every status pairs its color with an icon and a word.

### Measured contrast (WCAG ratio)

| Pair | Daylight | Night Garden |
|---|---|---|
| textPrimary on bgPage | 15.2 | 16.4 |
| textSecondary on bgSurface | 7.7 | 8.2 |
| textTertiary on bgSurface | 6.2 | 7.5 |
| textTertiary on bgRaised | 5.2 | 6.7 |
| accentText on bgSurface | 10.1 | 10.1 |
| buttonPrimaryText on buttonPrimaryBg | 8.0 | 9.1 |
| buttonDangerText on buttonDangerBg | 6.6 | 4.7 |
| dangerText on bgSurface | 8.7 | 7.3 |
| warningText on bgSurface | 5.9 | 9.0 |
| fieldBorder on fieldBg (non-text) | 3.8 | 3.7 |

Every text pair passes AA (4.5:1); every outline and icon pair passes 3:1. The contrast tests of both repositories recompute these from the tokens, so a color change that breaks a pair fails the build.

---

## 4. Typography

- **Sans: Atkinson Hyperlegible Next**, for all interface text. Designed for low-vision readers: distinct letter shapes (I, l, 1; 0, O) at small sizes.
- **Serif: Source Serif 4**, for large titles and greetings only.
- Both fonts ship inside the apps under the SIL Open Font License (`assets/fonts/`). Nothing is downloaded at run time.

| Role | Size / line | Weight | Family |
|---|---|---|---|
| `display` | 28 / 34 | 600 | serif |
| `titleLg` | 24 / 30 | 600 | serif |
| `title` | 20 / 26 | 700 | sans |
| `bodyLg` | 17 / 26 | 400 | sans |
| `body` | 15 / 22 (PC: 16 / 24) | 400 | sans |
| `label` | 13 / 18 | 600 | sans |
| `caption` | 12 / 16 | 500 | sans |
| `mono` | 13 / 18 | 400 | mono |

- **No text below 12**, even with the compact text size. A test on each app checks every style.
- The app honors the system text scale and NIDO's own text size setting (compact, standard, large). Layouts scroll; critical actions never truncate.

---

## 5. Spacing, radii, elevation, touch

- **Spacing (4 pt base):** 4 · 8 · 12 · 16 · 20 · 24 · 32 · 48. Screen gutter 16 on phone, 24 on PC.
- **Radii:** `sm` 8 (chips, small controls) · `md` 12 (fields, buttons) · `lg` 16 (cards) · `xl` 20 (sheets, dialogs) · `pill` for pills and round buttons.
- **Elevation (light theme only):** `flat` none; `raised` y 2, blur 8, 6 %; `overlay` y 12, blur 32, 14 % for sheets and dialogs. Flat list rows are separated by `divider` lines, not shadows.
- **Touch targets:** 48 on phone for everything that can be pressed, including icon buttons and the chat composer buttons. On PC 40 with a pointer, 44 in narrow windows.
- **Focus:** on PC every focusable control shows a visible ring in `focusRing` for keyboard use. On Android a focused field takes the same color on its outline.

---

## 6. Motion

- Durations: `fast` 120 ms, `base` 200 ms, `slow` 240 ms; curve ease-out; distances 8 to 16.
- **Reduced motion:** when the system asks for it, loops stop and transitions become fades of 150 ms (`useReducedMotion` on Android, `prefers-reduced-motion` on PC).
- No decorative haptics.

---

## 7. Icons

- One family for both apps: 24 grid, 2 px rounded stroke in the current text color. Two-tone glyphs add a small accent in `iconGold`.
- On PC the SVG markup is used as is (`app/src/icons.tsx`); on Android it is rendered to white PNG layers (ink, and gold where present) by `scripts/render-icons.mjs` and tinted at run time (`NidoIcon`).
- The shared set adds 36 glyphs to the earlier frozen pack: agenda, backup, bell, bolt, choking, clock, drop, earthquake, edit, emergency, eye, eye-off, flame, flask, heart-pulse, hurricane, library, link, lock, loop, map, moon, more, nest, phone, share, snowflake, summary, sun, swap, theme-system, thinking, thumb-down, thumb-up, upload, user. On Android every two-tone glyph also needs its gold layer in the icon registry; a test checks it.
- Interface controls use icons, not emojis. On 12 December 2026 the owner chose icons for the last ones: the assistant tones are bolt, library, summary and settings, the theme picker uses sun and moon, and message votes use thumb-up and thumb-down. The only glyphs left are the mascot and the recording dot, listed in the icon hygiene test of NIDO for Android (`iconHygiene.test.ts`), which fails if a new one appears there. Language flags are content, not icons.
- Icon-only buttons always carry an accessible label.

---

## 8. Components

Both apps have the same kit with the same names (`src/ui/kit` on Android, `app/src/kit` on PC). Screens use the kit instead of drawing their own controls.

| Component | What it is |
|---|---|
| `Button` | Variants `primary` (accent fill), `secondary` (outline), `tertiary` (text only) and `danger` (danger fill). Optional icon and loading state. Height at least the touch size. |
| `IconButton` | Round icon-only button with accessible label and touch-size target. |
| `TopBar` | Screen title with back and actions. |
| `SegmentedControl` | Two to four exclusive options (theme, text size). |
| `Card` | `bgSurface` fill, `lg` radius, border or raised shadow, never both. No nested cards. |
| `ListRow` | Full-width row with icon, title, supporting text and trailing control. |
| `SectionHeader` | Small label that groups rows. |
| `TextField` | Field with label, hint and error text; outline in `fieldBorder`, focus in `focusRing`. |
| `Switch`, `Checkbox` | Binary settings. Capability permissions keep their three-tier list, never a bare switch. |
| `Chip`, `StatusPill` | Short labels and states, always with text. |
| `Banner` | Inline notice in info, warning or danger tones, with icon and words. |
| `Dialog` | Decision with explicit choices. Approval dialogs keep the three options that map to `ALLOW_ONCE`, `ALLOW_FOR_CONTACT` and `DENY`. |
| `Sheet` | Panel for a secondary task over the current screen. |
| `Toast` | Brief message in info, success or error tone. On PC it can carry one action and always has a dismiss button. |
| `EmptyState` | Icon, one sentence and at most one action. |
| `ProgressBar`, `Spinner`, `Skeleton` | Determinate progress, short waits and loading placeholders. |

---

## 9. Words on screen

- Texts are written for people: short sentences, plain words, no em-dashes. A test on each app fails if a locale string in Spanish, English or Portuguese contains one.
- Say what happened and what the person can do. Name exactly what was shared and with whom ("Shared: availability 6 to 7 PM").
- Technical names (encryption scheme, key types) appear only where the person asks how something works, never as reassurance on ordinary screens.
- Content from another person's NIDO is marked as coming from them and not verified.

---

## 10. Accessibility checklist

- Text contrast at least 4.5:1, outlines and icons at least 3:1, in both themes (tested).
- Touch targets 48 on phone; 40 or 44 on PC; visible focus ring.
- No text below 12; system text scale honored, and the text size chosen inside NIDO (compact, standard, large) too: fixed sizes in styles go through `scaledFont`.
- One documented cap: the bottom tab labels grow at most 1.4 times with the system text scale (`maxFontSizeMultiplier`), and shrink to fit before they would be cut. Five tabs share a 360 dp screen; past 1.4 the words cannot fit even at 12. Each tab keeps its spoken label at any scale.
- Text that must be read whole before acting (approval details, emergency numbers and their notes, error messages) is never cut to a number of lines.
- Every icon-only control and every status has a spoken label.
- State never by color alone.
- Reduced motion honored.

---

## 11. Related documents

- `docs/NIDO_VISUAL_IDENTITY_SYSTEM.md`: logo and brand marks.
- `docs/NIDO_AVATAR_SYSTEM.md`: the avatar and its poses.
- `docs/NIDO_INFORMATION_ARCHITECTURE.md`: screens and navigation.
