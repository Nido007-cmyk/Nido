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
    and the local relay, which is end-to-end encrypted between the
    user's own paired devices (`src/p2p/`).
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
- **Location:** never accessed. There is no location API call in the
  code; `ACCESS_FINE_LOCATION` exists only as the legacy Bluetooth
  discovery requirement on API ≤ 30 (`maxSdkVersion=30`) and scanning
  is declared `neverForLocation` (census, tanda 1).
- **Messages between users:** the relay (`src/p2p/`) moves messages
  directly between the user's own paired phones over Bluetooth/local
  Wi-Fi, end-to-end encrypted. No server sees them; the developer
  receives nothing.

## The two nuances the census (§4) orders written down

1. **Dictation.** Voice input uses the Android system speech service
   (`modules/voice-input`, `android.speech.SpeechRecognizer`, with the
   prefer-offline flag; see `ATTRIBUTION.md`). NIDO itself never
   stores or transmits the audio; the transcription happens through
   the **device's** recognition service, whose on-device vs. server
   behaviour depends on the device maker. If the console or a reviewer
   requires this declared as the app collecting audio, the fallback
   answer is: *Voice or sound recordings — collected by the system
   speech service at the user's request, not shared, processed
   ephemerally, not stored by the app.* A fully on-device dictation
   path (downloadable Whisper model) exists in the project and is the
   owner's pending decision; this sheet does not choose for him.
2. **Downloads reveal the user's IP to the file host.** When the user
   chooses to download a model or a pack, the hosting service (GitHub)
   necessarily sees the requesting IP, as with any download. That is
   not data the app collects or receives, and it is disclosed in
   `PRIVACY.md`.
