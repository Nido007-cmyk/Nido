# Play Console working papers

These files are the house's prepared answers for a future Google Play
submission of NIDO. They are **working papers, not decisions**: nothing
here has been submitted anywhere, no Play account exists, and the app
keeps shipping through GitHub exactly as before. Each answer is written
against what the code actually does, with the file that proves it, so
the day the owner decides to submit, the console forms can be filled
by copying from here instead of from memory.

Prepared in the «nivel Play» close-out, tanda 2 (2026-12-07), on top of
the census in `PREPARACION-PLAY-STORE.md` (house paper, kept outside
this repo) and tanda 1 (16 KB alignment gate, permission census in CI,
AAB measured per release).

| Console form | File |
|---|---|
| Foreground service declarations | [fgs-declarations.md](fgs-declarations.md) |
| Data safety | [data-safety.md](data-safety.md) |
| Content rating (IARC) | [content-rating-iarc.md](content-rating-iarc.md) |
| Target audience | [target-audience.md](target-audience.md) |
| App access | [app-access.md](app-access.md) |
| Ads declaration | [ads.md](ads.md) |
| Health declaration | [health.md](health.md) |
| Intellectual property dossier | [ip-dossier.md](ip-dossier.md) |
| Privacy policy (published text) | [`PRIVACY.md`](../../PRIVACY.md) at the repo root, served at https://nido007-cmyk.github.io/Nido/ |

Owner decisions that stay open (recorded in the census, not taken
here): Play signing key, target audience as a decision (this folder
carries the house recommendation, marked as such), donations in the
About screen, the public contact email, and the dictation fallback.

## Store listing assets

Prepared in tanda 2 and kept with the fastlane metadata, ready to
upload the day the account exists:

- Feature graphic (1024×500):
  `fastlane/metadata/android/en-US/images/featureGraphic.png`
- Phone screenshots (1080×1920), rendered from the app's real screens
  (chat home, emergency quick guides, About) with the official icon
  and no personal data:
  `fastlane/metadata/android/en-US/images/phoneScreenshots/`

Still open for the account day: the two foreground-service demo
videos (answer keep-alive and the friend relay), recorded on a real
device.
