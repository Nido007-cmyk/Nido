# Data safety (Play Console)

Answers for Play Console → App content → Data safety. Governing fact,
proven in code and stated in `PRIVACY.md`: NIDO has **no servers of
its own, no accounts, no analytics and no advertising**, and nothing
the user does in the app is transmitted to the developer or to any
third party by the app. Under Play's definitions, data that is only
ever processed on the device is **not "collected"**, and nothing is
"shared".

## Form answers

- **Does your app collect or share any of the required user data
  types?** → **No.**
- **Data collected:** none, of every type (location, personal info,
  financial info, health info, messages, photos, audio, files,
  calendar, contacts, app activity, web browsing, device IDs).
- **Data shared:** none.
- **Security practices:**
  - *Data is encrypted in transit:* the only network traffic is
    user-initiated downloads (models and knowledge packs) over HTTPS,
    and NIDO messages, which are end-to-end encrypted between the
    phones of users who have paired with each other (`src/p2p/`).
  - *Users can request data deletion:* all app data lives on the
    device; the app has a built-in "clear all data" that wipes it,
    and uninstalling removes everything. There is no server copy to
    delete. Android cloud backup is disabled (`allowBackup=false`,
    see `ATTRIBUTION.md`).
  - *Independent security review:* No (honest answer; the code is
    public under MIT for anyone to audit).

## Why each permission is not "collection" (evidence)

- **Contacts** (`READ_CONTACTS`): searched by name on the device, at
  the user's request, to find who to call or write to. Single reader
  (`src/agent/tools/handlers.ts`, `searchPhoneContacts`), results
  capped at 5, never transmitted. Census entry in
  `scripts/permissions-census.json`, guard test
  `src/agent/tools/contactsAccess.test.ts`.
- **Calendar** (`READ/WRITE_CALENDAR`): read and written on the
  device by the calendar tool only when the user asks.
- **Camera** (`CAMERA`): used by the CPR guide module
  (`modules/nido-cpr`) on the device.
- **Location:** accessed on the device, never collected. Offline maps
  (2026-12-16, `modules/nido-geo`, `src/maps/useGeo.ts`) read the GPS
  receiver by satellite only, and only while the Map and compass screen
  is open and the app is in the foreground. The position lives in memory:
  it is not stored or logged, and nothing sends it off the device except
  the user's own tap on "Send my location" (2026-12-21), which puts it in
  one end-to-end encrypted message to one paired contact. The developer
  receives nothing, and Play does not count as collection what is
  unreadable to anyone but sender and recipient, nor as sharing a transfer
  the user starts and expects, so the answers above stay the same.
  `ACCESS_FINE_LOCATION` and
  `ACCESS_COARSE_LOCATION` are declared for every API level for that; on
  API ≤ 30 the same permission is also the legacy Bluetooth discovery
  requirement, and scanning on API 31+ stays `neverForLocation`.
- **Messages between users:** the relay (`src/p2p/`) moves messages
  between phones whose owners paired with each other (by code), over
  Bluetooth or local Wi-Fi, end-to-end encrypted. With NIDO messages, a
  message that cannot go directly can travel sealed through a mutual
  paired friend's phone, which stores it without being able to read
  it; carrying other people's envelopes is a separate setting, off by
  default. No server sees them; the developer receives nothing.

## The two nuances the census (§4) orders written down

1. **Dictation.** Since 0.1.125 dictation uses Whisper first: when
   the user has downloaded the Whisper base model (whisper.cpp through
   `whisper.rn`, `src/voice/whisperDictation.ts`), the audio is
   recorded to a temporary file and transcribed on the phone, and the
   file is deleted after the session. Without that model, or if it
   does not fit in memory or fails, voice input falls back to the
   Android speech recognizer (`modules/voice-input`,
   `android.speech.SpeechRecognizer`, prefer-offline flag), and by
   default only an on-device recognizer is accepted (Settings › Voice
   › "On-device recognition only"). NIDO itself never transmits the
   audio. If the user turns that setting off and the phone only has a
   network recognizer, that system service may send the audio under
   its own policy; if the console or a reviewer requires that declared
   as the app collecting audio, the fallback answer is: *Voice or sound
   recordings — collected by the system speech service at the user's
   request, not shared, processed ephemerally, not stored by the
   app.*
2. **Downloads reveal the user's IP to the file host.** When the user
   chooses to download a model or a pack, the hosting service (GitHub)
   necessarily sees the requesting IP, as with any download. That is
   not data the app collects or receives, and it is disclosed in
   `PRIVACY.md`.
