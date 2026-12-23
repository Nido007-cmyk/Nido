# Conversation mode (hands free): design

In NIDO mobile the **Conversation** chip in the chat opens a mode where you
talk with NIDO without touching the screen. One tap opens it; from then on it
runs by itself: NIDO listens, the recording stops on its own when you finish
the sentence, the answer is generated like any other, NIDO reads it out loud
(with the Kokoro voice when it is downloaded and fits in memory, otherwise
with the system voice, see `docs/KOKORO_DESIGN.md`) and listens again.

## Pieces

| Piece | Where | What it does |
|---|---|---|
| End of sentence detector | `modules/voice-input/.../VoiceVad.kt` | Energy detector over 30 ms frames of the 16 kHz recording. It measures the background noise in the first frames (never above -40 dBFS, so someone who speaks from the first instant is not taken for noise), then follows it. A loud steady noise (a fan, a car engine) above that cap plus the margin used to pass entirely for speech and the recording only stopped at its 30 s limit: now 2 s of "speech" that never varies by more than 6 dB is taken for the background, the noise level rises to it, and if nobody spoke the listen ends at 8 s without transcribing. A frame is speech 12 dB above the noise and above -50 dBFS; speech starts after 150 ms of it in a row, so a click does not count. It returns SILENCE after 1.2 s of silence following speech and NO_SPEECH when nobody speaks for 8 s. Pure Kotlin with its JVM battery (`jvm-check/VoiceVadCheck.kt`, suite `check-voice-vad` in `scripts/check-native-cores.mjs`). |
| Recording that stops by itself | `VoiceInputModule.kt` (`startRecordingHandsFree`) | Same WAV recording as Whisper dictation, fed to the detector. On SILENCE or NO_SPEECH the thread closes the WAV and only then sends `onRecordSilence` or `onRecordNoSpeech`, so `stopRecording` hands the file over at once. |
| Listening | `src/voice/VoiceInput.ts` (`startListening(onEvent, { handsFree: true })`, `cancelListening`) | The same dictation as the microphone button: Whisper first, Android's recognizer as fallback. With Whisper, silence → transcribe; nobody spoke → the audio is deleted without transcribing and a `noSpeech` event is sent. With Android's recognizer, its "no speech" errors become `noSpeech`. `cancelListening` stops without transcribing and deletes the audio. |
| The loop | `src/voice/handsFree.ts` | Listen, think, speak, listen again, with a 300 ms pause so the speaker is quiet before the microphone opens. It never listens while it speaks. Pure: the screen gives it its pieces, the tests give it fakes. |
| The screen | `src/ui/chat/useHandsFree.ts`, `src/ui/ChatScreen.tsx`, `src/ui/chat/ChatComposer.tsx` | What you said goes into the box as dictation and is sent by the normal send path, with all its gates. While the mode is open the screen stays on, the chat's automatic read aloud steps aside (the mode reads the answer itself), and a banner says whether NIDO is listening, thinking or speaking, with an **End** button. |

## When it ends

- **End** button. If NIDO is thinking, it also stops that answer, like the
  stop button, so a late answer is not read aloud after the mode closed.
- A stop phrase that is the whole utterance (with "ok", "thanks" or "please"
  around it): "terminar", "parar", "basta", "adiós", "cerrar", "stop", "bye",
  "that's all", "end conversation", "tchau", "chega", "pode parar"… "para qué
  sirve esto" is a question, not a stop. Single words that are also ordinary
  answers do not stop it: "para", "sal", "fin", "cierra", "end" and "pare".
  The phrases of the three languages count together because what you say is
  not always in the app's language.
- Two listens in a row where nobody spoke (it says so out loud).
- An answer that needs a tap (call buttons, a chip to confirm): it reads the
  answer, says it needs a tap and closes.
- You stop the answer, the turn fails or leaves no answer, the microphone
  permission is missing, or the app goes to the background or the chat closes.

## Memory

Before each listen, if Whisper is downloaded but does not fit in memory at
that moment, the Kokoro voice is unloaded (it reopens to speak), so dictation
can use Whisper instead of the phone's recognizer.

## Privacy

It adds no network use: listening is the existing dictation and speaking is the
existing read aloud. The WAV of every listen is deleted after it, transcribed
or not.

## Tests

`src/voice/handsFree.test.ts` (loop, stop phrases, how a turn ended, wiring in
the chat), `src/voice/VoiceInput.whisper.test.ts` (listening that ends by
itself, no speech, cancel, Android fallback), `src/ui/chat/useHandsFree.component.test.tsx`
and `src/ui/chat/ChatComposer.handsFree.component.test.tsx` (chip, banner,
End, screen on, background), and the JVM battery of the detector.
