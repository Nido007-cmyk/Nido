> **Language:** English · [Español](es/DECISIONS.md)

# Decisions

Product decisions that shape NIDO for years, with the reason and what would
make us revisit them. A decision changes only through a PR that updates this
file (and the [constitution](NIDO_CONSTITUTION.md) when it touches a firm
rule).

## 2026-10-29

### D1. NIDO has a constitution, and CI enforces its firm rules

- **Decision:** adopt [NIDO's constitution](NIDO_CONSTITUTION.md), version 1.
  Each firm rule is tied to tests and evaluation cases
  (`docs/constitution-rules.json`, checked by `scripts/check-constitution.mjs`).
- **Why:** a small on-device model makes more mistakes than a large cloud one;
  the behaviours where a mistake can hurt someone need fixed rules with
  tests, and everything else needs a written order of priorities.
- **Revisit when:** a real failure shows a rule is missing or wrong.

### D2. First aid guides are never rewritten by a model, not even to shorten them

- **Decision:** when someone asks to summarize a NIDO Essentials guide, NIDO
  shows the start of the guide as written, up to its first numbered steps,
  and says the full guide is the reference (0.1.60).
- **Why:** in 0.1.58 the model dropped a "not" in the aspirin rule. A
  "summary" is the same risk.
- **Revisit when:** never for first aid. Other packs can be summarized by the
  model with sources, as today.

### D3. The daily summary is opt-in

- **Decision:** the 8:00 summary is off unless the person turns it on (0.1.60).
- **Why:** NIDO's notifications are the ones the person asks for
  (constitution §9). Before, it was scheduled as soon as notifications were
  allowed.
- **Revisit when:** never by default; it can be offered once during setup.

### D4. Messages travel only between paired contacts

- **Decision:** NIDO messaging, and any future relaying of messages through
  other phones (mesh), works only between contacts paired with their code.
  Never for any nearby phone. Any relaying, if it is ever built, only goes
  through contacts whose fingerprint was verified (see D12).
- **Why:** meshes open to strangers expose who talks to whom. bitchat's own
  whitepaper calls metadata its weakest point (a sender ID that never
  rotates, announcements in clear). Bridgefy was broken twice, the second time
  after adopting libsignal: impersonation, man-in-the-middle, reading private
  messages ([USENIX Security 2022](https://www.usenix.org/conference/usenixsecurity22/presentation/albrecht)).
- **Revisit when:** an open mesh design with rotating identifiers has passed an
  external audit.

### D5. No relay server

- **Decision:** NIDO does not use an intermediate server for messages. A
  relay could only come later as an optional, replaceable component that sees
  only encrypted data and meets the layers in
  [METADATA_PRIVACY.md](METADATA_PRIVACY.md) first, decided by changing the
  constitution on purpose.
- **Why:** "no servers" is NIDO's central promise; a relay also needs someone
  to run and pay for it, and it sees timing and sizes.
- **Revisit when:** the mesh (D4) is not enough for real users and the
  metadata layers exist.

### D6. Register as a verified Android developer before 2027

- **Decision:** register NIDO (`team.nido.app`, NIDO's own signing key) in the
  Android Developer Console with a full distribution account, before Google's
  global rollout, which starts in January 2027, reaches direct downloads.
- **Why:** since September 30, 2026, certified phones in Brazil, Indonesia,
  Singapore and Thailand only install apps from verified developers through
  the participating stores; direct downloads such as NIDO's GitHub APK
  aren't covered yet. The global rollout begins in January 2027 in
  partnership with seven app distributors (Google Play, Galaxy Store, Honor,
  Oppo, Xiaomi, Transsion and Vivo), and over several months it gradually
  expands to all countries and all installation sources
  ([November 2026 announcement](https://developer.android.com/blog/posts/android-developer-verification-2027)).
  Google recommends registering apps distributed outside Google Play now
  ([FAQ](https://developer.android.com/developer-verification/guides/faq),
  [registration for apps on open-source platforms](https://developer.android.com/developer-verification/guides/open-source-app-registration)).
  Without it, people would need a one-time 24-hour "advanced flow" or `adb`
  to install NIDO, which nobody does in an emergency. A free "limited
  distribution" account covers up to 50 devices (Google raised it from 20 in
  November 2026), which is enough for testing but not for public downloads.
- **Cost:** a one-time $25 fee and identity verification by the owner.
- **Revisit when:** Google changes the rules.

### D7. Ask for a free external security audit after the two-phone tests

- **Decision:** apply to the
  [Open Technology Fund Security Lab](https://www.opentech.fund/labs/security-lab/),
  which funds security audits for internet freedom tools, once private hello
  and the new key per message have been tested on two physical phones.
- **Why:** an external audit is what lets NIDO say more than "end-to-end
  encrypted, no servers". Auditing code that changes the next week is worth
  less.
- **Revisit when:** the application is answered.

### D8. Distribution order: GitHub now, F-Droid next, Google Play after

- **Decision:** keep the signed APK on GitHub; prepare F-Droid (it asks for
  free software built from source with no proprietary libraries; NIDO is
  MIT-licensed and its builds are checked as reproducible in CI, and its
  dependencies still have to be checked against that rule); Google Play once there
  are at least 12 testers for the closed test new personal accounts need.
- **Why:** F-Droid matches NIDO's audience and principles; Play reaches more
  people but asks for a 14-day closed test with 12 testers first.
- **Revisit when:** F-Droid's review raises a blocker (for example, how it
  treats downloading models and packs).
- **Amended by D13 (2026-11-06):** the Google Play leg of this decision is
  cancelled. NIDO will not be published on Google Play; see D13.
- **Corrected 2026-11-29 (0.1.130):** the words "its builds are checked as
  reproducible in CI" above overstate what the check proves today. The two
  CI builds of a commit do come out identical to each other, but the
  comparison against the published APK does not pass: `librnllama.so`
  differs (measured on the 0.1.129 audit: 12.97 MB in the CI builds against
  14.48 MB in the published APK, which carries the good one). Until a
  comparison run against a published release comes out green, NIDO does
  not claim byte-for-byte reproducibility of the published APK; the hunt
  continues on `repro/**` branches, which run the same workflow.
- **Updated 2026-11-29 (0.1.131):** the comparison has since passed. The
  reproducible-build run over the published 0.1.130 commit (run
  46317313371) closed green on both of its steps: the two independent
  builds are identical to each other, and the build matches the
  published v0.1.130-alpha APK byte for byte. Byte-for-byte
  reproducibility of the published APK is claimed for 0.1.130, the
  release it was measured on; every new release keeps starting the same
  check against its own APK.

### D9. The hardware vault stays an offer, not the default

- **Decision:** keep the hardware vault (the database key wrapped by a
  Keystore key that needs the fingerprint or PIN) off by default, offered on
  the main screen since 0.1.51 (asked by the owner's security audit of
  2026-10-29).
- **Why:** the vault needs a screen lock, and Android deletes its key if the
  screen lock is removed: from then on the data only come back from a
  backup. Turning it on silently would put people's data one settings change
  away from loss, without them having chosen it. Many phones and tablets
  used in families have no screen lock at all, and there the vault can't be
  turned on. Without the vault the database is still encrypted with a random
  256-bit key kept in the Android Keystore.
- **Update, same day:** turning the vault on now requires a backup from the
  last 30 days (the app records when a backup is made). It still can't be on
  silently by default: wrapping the key with a Keystore key that needs the
  fingerprint or PIN requires the person to authenticate, so the vault is
  always a step the person takes.
- **Revisit when:** Android lets an authentication-bound key wrap data
  without a prompt, or NIDO's setup gets a first-run security step.

### D10. "Private hello only" stays off by default

- **Decision:** keep the strict initiator mode (Settings → Security →
  "Private hello only") off by default.
- **Why:** private hello is already on by default since 0.1.49, and the
  phone remembers which contacts support it. The public key still goes in
  clear only with a contact on a NIDO older than 0.1.49, or one paired before
  0.1.49 that has not connected since 0.1.45. The strict mode only adds
  refusing those contacts. Turning it on for everyone would cut those
  people off with no warning, and NIDO is meant to work when it matters.
- **Revisit when:** the two-phone tests of private hello have passed (see
  D7). After that, turning it on by default can be tied to a warning that
  names which contacts would be cut off.

### D11. Known limits from the 2026-10-29 audit, kept and stated

- **Short pastes count as typed.** Android doesn't tell an app that text was
  pasted. NIDO treats a block of 24 or more characters with spaces as pasted
  (and fences it from the router), so pasting a few words at a time looks
  like typing. Every action that sends, saves or deletes something outside
  the app still asks for confirmation (firm rule R4); what a short paste
  could do straight away is the short closed list of rule R4 (open an
  installed app, the camera, the clock's alarms or a settings screen; read the
  battery, the free space and the phone's model; set an alarm in the clock; the
  flashlight, the volume and the music). Lowering the threshold would fence real typing from gesture keyboards.
- ~~Voice dictation~~ and ~~the key rotation file~~: closed the same day
  (see D12).
- **Revisit when:** Android or React Native expose a paste event.

### D12. Lessons from Signal's and Briar's audits

The owner's research on every public audit of Signal and Briar (October 29,
2026) matched their findings with NIDO's. Decided and done:

- **A contact is verified only when the two people compared fingerprints.**
  NIDO's pairing code is text and can arrive over any channel, but until
  0.1.62 every contact was saved and shown as "verified". Briar left this
  open for remote contacts (OTF-005, 2024 retest), and in a 2016 study 75 %
  of Signal users believed they had verified when they hadn't. Now a contact
  is "not verified" until someone taps Verify after comparing the
  fingerprint shown in the other phone's "My code", and existing contacts
  start as "not verified". Pairing doesn't change; only what the app claims.
- **Voice dictation only uses an on-device recognizer by default.** Briar's
  only High finding (Cure53, 2017) was one channel leaving the perimeter
  (RSS DNS outside Tor). "Prefer offline" is now "on-device or nothing",
  unless the person turns that off in Settings › Voice.
- **The key rotation file is encrypted** with a key kept in the Android
  Keystore (through SecureStore). Signal Desktop kept its database key in a
  plain `config.json` for six years (2018–2024).
- **Pack offers have a quota:** at most 3 unaccepted offers per contact and
  10 in total, forgotten after 30 minutes (Briar's denial of service by a
  malicious contact, ETH 2023).
- **Checked, nothing to fix today:** screen capture is blocked (FLAG_SECURE)
  and touches under another app's overlay are ignored
  (`filterTouchesWhenObscured`, plus hidden overlays on Android 12+), the
  only exported component is the quick-settings tile (protected by a system
  permission), and nothing opened from outside NIDO can wipe or send
  anything.
- **Still open, stated:** the size of a backup shows roughly how much data
  it holds.
- ~~The PDF text was extracted by a native library before NIDO could measure
  it.~~ Closed: NIDO's own module (`modules/nido-pdf-text`) parses with
  temp-file buffers, refuses more than 3,000 pages and stops reading as soon
  as the text passes what still fits in the import limit, even in the middle
  of one huge page.
- **Session clones, checked the same day:** the flaw found in Signal's Sesame
  (Cremers, Jacomme and Naska, USENIX 2023) was that an old session became
  the active one again when it decrypted a message, so a clone with old
  state could come back. NIDO doesn't have that path: it keeps at most one
  live session and one candidate per contact, a candidate only exists after
  a handshake signed with the identity key, and when it is promoted the old
  session is gone for good (`src/p2p/messenger.ts`, `handleFrame`; test
  "una sesión sustituida no se reactiva nunca"). Sessions aren't stored on
  disk: a new connection always needs a new signed handshake. What no
  session design fixes is a clone that also has the identity key; detecting
  that (the paper's second proposal) would need a protocol change and is
  for the external audit (D7).
- **Revisit when:** remote contact introductions are ever considered: they
  need a real path to full verification first, and nothing that trusts the
  introducer (Briar's CVE-2023-33983).

### D13. No Google Play: GitHub and free download platforms only

- **Decision (2026-11-06):** NIDO will not be published on Google Play.
  Distribution stays on GitHub releases, with F-Droid next under D8 as
  amended, and other free download platforms as they fit. The Google Play
  leg of D8 is cancelled, and
  [PLAY_STORE_READINESS.md](archive/PLAY_STORE_READINESS.md) is archived
  with this decision, kept for the record only.
- **Why:** the channels NIDO ships through need no store account, no
  closed test and no third-party approval between a release and the
  people it is built for. That is the distribution form of the same rule
  the app itself follows: no gatekeeper who can switch it off.
- **Revisit when:** the owner decides otherwise.
