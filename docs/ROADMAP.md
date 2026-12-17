> **Language:** English · [Español](es/ROADMAP.md)

# NIDO: Public Roadmap

## Vision

A personal AI assistant designed to live on your device: private, local, and under your control.

No account required. No cloud dependency for core functionality. Personal data is stored encrypted on-device and is only shared when you explicitly choose to use features that require it, such as device-to-device communication or backup/export.

## Where we are

Alpha.

The foundation is working: on-device AI chat, encrypted memory, local tools, offline capabilities, and encrypted device-to-device communication.

Automated testing is extensive, but software tests are not a substitute for real hardware. Physical validation is a standing practice: the core flows (chat and agent tools, encrypted memory, reminders and notifications, backup and recovery, and NIDO messages between two devices, including airplane mode) are exercised on physical Galaxy tablets as releases come out. Broader device diversity is the remaining validation gap before NIDO is considered ready for a wider release.

We document what is verified, experimental, incomplete, or still awaiting physical validation. See the README and project documentation for current status.

## Roadmap

### Now: Proving the foundation

- Validate NIDO on real Android devices with every release
- NIDO messages between two devices, and offline messaging: verified on physical tablets, including airplane mode — keep it in the per-release routine
- Reminders, encrypted memory, backup and recovery: verified on physical hardware — keep regression-testing them
- Improve reliability and usability based on real-device testing
- Keep every UI surface honest: no simulated functionality and no fake success states
- Fix regressions before expanding the feature set

### Next: Deepening the product

- Improve on-device understanding of time, context and follow-through
- Faster first answer on low-end phones (shorter prompts, better reuse of the model's cache)
- Benchmark newer small models (Qwen3 and others) on real phones: quality, speed and battery
- Strengthen the NIDO-to-NIDO experience
- Friend-to-friend messages (0.1.76, experimental): test with three physical phones, then an outside review of the new cryptography
- CPR practice (0.1.76): check the beep, the voice and the camera rate meter on real phones
- Private hello (P2P v4) and P2P v5: on by default since 0.1.49; confirm on two physical phones
- New key per message + ML-KEM (P2P v5): on by default since 0.1.49; test on two phones
- Reproducible builds: keep the two-build check green on every release
- Draft model for Qwen2.5-7B (0.1.127): measure the speed change on a phone with 8 GB or more
- Ask about a photo (0.1.126): measure LFM2-VL-450M speed, memory and answer quality on the Tab A9+
- Dictation with Whisper (0.1.125): measure transcription speed and real memory on the Tab A9+ in airplane mode
- Kokoro reading voice and conversation mode (0.1.150): check the voice, the hand-over to the system voice and a full spoken conversation on the Tab A9+ in airplane mode
- Map and compass (0.1.150): check GPS, the compass and its calibration notice, the map gestures and the Tucson pack on the Tab A9+
- Gemma 4 E2B (0.1.150): measure loading, speed and memory on a phone with about 6 GB of RAM
- Offline routes (0.1.151): time loading the Tucson street network and a route on the Tab A9+, and follow a walking and a driving route with spoken steps
- Downloads in the background (0.1.151): leave the app during a map download on the Tab A9+ and check the notification and that it finishes
- Continue improving voice and local interaction
- Polish the experience across English, Spanish and Portuguese
- Improve accessibility and first-time-user experience (0.1.142: every button, switch and field is announced by TalkBack with its role, name and selected state, checked on every change; screens sit in a reading column on tablets and foldables)
- Expand automated and physical-device testing (evaluation v2: 47 cases on every change since 0.1.60; next, phone runs through the same path as the chat)

### Later: Growing the ecosystem

- Prepare NIDO for a broader public release
- Independent security audit (apply to the OTF Security Lab after the two-phone tests; see [DECISIONS.md](DECISIONS.md) D7)
- Register as a verified Android developer before Google's global rollout begins in January 2027 (D6)
- F-Droid distribution (D8, as amended by D13: no Google Play)
- Dedicated website and expanded public documentation
- Easier contribution workflows for the open-source community
- Explore additional fully local capabilities without compromising the offline-first architecture

## Principles that won't change

- Offline first. Core functionality must work without an internet connection.
- User control. Your data belongs to you and stays under your control.
- Local by default. Personal data is stored encrypted on-device unless you explicitly choose to share or export it.
- No fake features. If a capability isn't actually connected and working, the UI must not pretend that it is.
- No mandatory account. NIDO should not require an account to function.
- No tracking-based business model. NIDO will not depend on selling or profiling user activity.
- Open source. NIDO is MIT licensed and respects the attribution requirements of the projects it builds upon.

## Contributing

NIDO is being built in the open, and contributors are welcome.

We are especially interested in help with:

- Android and React Native
- On-device AI and local inference
- Privacy and application security
- Bluetooth and device-to-device communication
- Accessibility and UI/UX
- Testing on real Android hardware
- Documentation and translations

You don't need to build a major feature to contribute. Testing, bug reports, documentation improvements and small fixes are valuable too.

NIDO is still alpha software. If you want to help build a private, local-first personal AI assistant, you're welcome to join us.
