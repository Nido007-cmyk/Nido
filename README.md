> **Language:** English · [Español](README.es.md)

<p align="center">
  <img src="assets/mascot-nido.png" alt="NIDO mascot" width="120">
</p>

<h1 align="center">NIDO</h1>

<p align="center"><b>Your agent, your world.</b><br>
A private AI assistant that runs entirely on your Android phone.</p>

<p align="center">
  <a href="https://github.com/Nido007-cmyk/Nido/releases/tag/v0.1.166-alpha"><img alt="Version: 0.1.166-alpha" src="https://img.shields.io/badge/version-0.1.166--alpha-3A563F"></a>
  <a href="https://github.com/Nido007-cmyk/Nido/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/Nido007-cmyk/Nido/actions/workflows/ci.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-green"></a>
  <img alt="Platform: Android" src="https://img.shields.io/badge/platform-Android-3A563F">
</p>

<p align="center">
  <img src="docs/visual/app-en.png" alt="Five screens of NIDO: the home screen with its mascot, a first-aid guide shown word for word, the offline map following a route, the wardrobe of the mascot, and the security check in Settings" width="820">
</p>
<p align="center"><sub>Screens of version 0.1.159 on an emulated Android, at phone size.</sub></p>

## What NIDO is

NIDO is a personal assistant that thinks on your phone, not on someone else's
server. The language model, your memory and your documents all stay on the
device, encrypted. There are no accounts, no cloud and no analytics.

**The model is for conversation. The help is not.**

> **Alpha software.** NIDO is an early alpha for testing and feedback. It has
> not had an independent security audit. Do not rely on it for high-stakes
> secrets yet. See [known limitations](docs/ALPHA_RELEASE_NOTES.md#known-limitations).

## Support NIDO

NIDO is free, and it stays free. One person builds it and pays for all of
it: the test devices, the compute that builds each offline map, the
accounts. If NIDO is useful to you, there are three ways to help it keep
going.

1. **Check a language.** NIDO speaks several languages and gets some of
   them wrong. If you are a native speaker, the language issues on this
   repo are open for reviewers.
2. **Test it and report what breaks.** Every report gets read, and most
   fixes in recent releases started as one.
3. **Chip in, if you can.** A few dollars a month covers map builds, test
   hardware and CI. Details and options are on the
   [support page](https://salvorapacks.com/apoyar-a-nido.html). Nothing is
   unlocked by donating, and donations are not tax-deductible. The app is
   the same either way.

## What it does today

- **Chats offline** with a small language model that runs on the phone
  (llama.cpp through `llama.rn`).
- **Uses the whole phone, when the phone has it**: on devices with a
  strong graphics chip the model runs on the GPU, with layers budgeted
  from the device's real memory, and phones whose Hexagon NPU can
  accelerate the catalog formats that declare it gain an experimental
  NPU option, off by default. On any other phone nothing changes and
  nothing extra is attempted.
- **Remembers for you**: facts, notes and reminders, stored in a database
  encrypted with SQLCipher. The key lives in the Android Keystore.
  Birthdays you tell it get a reminder every year. An 8:00 daily summary is
  available if you turn it on (it's off by default). You can ask in Spanish,
  English or Portuguese about something you saved in another of the three,
  and "forget my favorite color" deletes that one memory after you confirm.
  If you say the opposite of something it remembers, the last thing you
  said wins (0.1.128). "My memory" shows everything ("Show more") and where
  each fact came from. Settings › Backup › "Export memory" saves it as one
  JSON file encrypted with age to a key shown once, which the official age
  tool opens on any computer; "Import memory" brings it back (0.1.136,
  [how it works](docs/MEMORY_EXPORT.md)). It is also how your memory
  travels between the phone and NIDO PC: a full backup only restores on
  the platform that made it.
- **Acts on your requests**: reminders (once, or every day, week, month or
  year, with snooze and "done" on the notification), countdowns, notes,
  lists, calendar events and opening links. NIDO asks for your confirmation
  before it sends, saves or deletes anything outside the app. As soon as you
  ask, it also opens an installed app, the camera, the clock's alarms or a
  settings screen, sets an alarm in the clock, and handles the flashlight,
  the volume and the music; you can turn that off. It also tells you the
  battery, the free space and the phone's model, which changes nothing and
  works either way (0.1.157). Text you paste or share from another app is never
  taken as a command, and when a message holds more than one request, NIDO
  shows the command as a button and waits for your tap.
- **Answers everyday questions at once**, without the language model, in
  Spanish, English and Portuguese (0.1.157): the time in another city, dates
  and holidays, sunrise, sunset and the moon, arithmetic and percentages,
  units, capitals and countries, phrases for a trip in six languages, and
  where you are, what is nearby and how to get there with a downloaded map.
  When something needs the internet, like the weather or the news, it says
  so instead of making it up.
- **Answers from your documents**: import `.txt`, `.md`, `.csv`, `.json` or
  `.pdf` files, and images and scanned PDFs too, whose text NIDO reads on
  the phone itself in Spanish, English or Portuguese, and NIDO indexes them
  on the phone.
- **Knows things offline**: a built-in knowledge base plus an optional
  Wikipedia pack (about 50,000 articles) and nine guide packs written
  by NIDO (Essentials, NIDO Local (emergencies by country), Children and babies,
  Crisis and mental health, Living without utilities, Safe home,
  Disasters, Field and animals, Road and travel), with checked
  emergency numbers for 69 countries. All nine come inside the app since
  0.1.157. With multilingual search on, you
  can ask in Spanish, Portuguese or English, and answers show the articles
  they come from, with a line that counts which sentences come from them and
  which come from the model with no source; when nothing in the base really
  matches, no source is shown.
- **Emergency one tap away, answers you can hear and check** (0.1.117):
  an SOS button at the top of the chat opens the Emergency tab, whose red
  header puts the main emergency number first; every answer has a Listen
  button that reads it aloud with the phone's own voice, offline; and when
  every sentence of an answer is backed by its sources, a "Checked against
  the sources" strip says so (amber when unsupported sentences were
  removed). The sources show as a row of cards you can open. The strip and
  the source cards are shown only while that conversation is open; when you
  reopen it later, the line saying where each sentence came from is what
  stays.
- **Useful while you wait** (0.1.143): while the model downloads,
  the setup points you to the Emergency tab and the guide library,
  which already work with no model at all. The network check now
  lives under Settings → Diagnostics and advanced.
- **Clearer catalog, tidier answers** (0.1.143): every model is
  described in plain words in English, Spanish and Portuguese;
  Phi-3.5-mini is retired for new setups (if your phone has it, it
  keeps working, and if it left a download half done or an old file
  behind, its card is back so you can finish it or free the space);
  a source marker repeated in an answer is shown once; and
  Portuguese written with its own letters (ç, õ) is recognised
  exactly, so words like "tomatoes" or "Macao" no longer send a
  search down the wrong language.
- **Code shown as written, one name for messages** (0.1.144): code
  quoted in an answer keeps its indexes, indentation and spacing; the
  ongoing notice of NIDO messages says "NIDO messages" in your
  language (it said "NIDO P2P activo" in Spanish only).
- **No more ghost contacts on Wi-Fi, stricter pairing** (0.1.145): a
  contact who leaves the local Wi-Fi without closing the connection
  stops showing as connected within about three minutes;
  pairing no longer accepts a copy of your own QR, an unknown choice
  or a contact name it would have to cut short.
- **Audit fixes with their own checks** (0.1.147): an ambiguous number
  like "1.000" gets a question instead of a guess; the Emergency tab
  keeps checked numbers for 8 countries even if its pack fails; a
  damaged backup is refused before touching anything, and a restore that
  fails its check can be undone with one tap; long conversations open
  with their latest messages; a download Android stops halfway resumes;
  every control you tap is 48 points, checked on every screen.
- **A natural reading voice on the phone** (0.1.150): read aloud can
  use Kokoro, a neural voice that runs on the phone (about 177 MB, plus
  about half a megabyte per voice: Spanish, English and Brazilian
  Portuguese), downloaded once in Settings › Voice. The text never
  leaves the phone. If Kokoro doesn't fit in memory at that moment or
  fails, the system voice reads instead, from where Kokoro stopped.
- **Conversation mode** (0.1.150): tap the round button of the empty text
  box and talk to NIDO without touching the screen. It listens, stops when you
  finish speaking, answers out loud and listens again, never while it
  speaks. It ends when you tap End, say "stop", stay silent twice, leave
  the chat or the app, or when an answer needs a tap.
- **Map and compass, offline** (0.1.150): a screen with your position
  from the phone's GPS (satellites only), its accuracy and altitude,
  and a compass with true north; the position stays in memory, and
  nothing sends, saves or logs it on its own. The first downloadable
  map is Tucson, Arizona (OpenStreetMap data, drawn by NIDO, about
  266 MB), checked against the signed catalog before it opens. Works
  with TalkBack.
- **Gemma 4 E2B** (0.1.150): Google's smaller on-device model, for
  mid-range phones (6 GB of RAM or more), about 2.8 GB.
- **A full offline map** (0.1.151): street names, road shields,
  one-way arrows and coloured areas; help points with their own symbols
  and names, and a legend; places near you; search by name or kind, or
  press and hold a spot; routes on foot or by car along the streets,
  with step by step directions, re-routing and optional spoken steps.
  All of it is worked out on the phone: nothing sends your position, the
  destination or the route on its own, or saves them. No traffic
  information.
- **Downloads keep going when you switch apps** (0.1.151): a
  "Downloading in NIDO" notification while a model, pack or map
  downloads.
- **Read aloud in the language of the text** (0.1.151), and NIDO says
  why when the system voice reads instead of the NIDO voice.
- **Crisis help that understands more ways of saying it** (0.1.152):
  in Spanish, English and Portuguese, including a decision announced,
  a method named, chat spelling, or worry about someone else; and fewer
  false alarms on everyday sayings. Checked against a list of more than
  13,000 phrases on every change. Plus safer downloads of large models
  and safer restores.
- **The complete encyclopedia of Cuba, to download** (0.1.162): the full
  text of 23,149 Spanish Wikipedia articles about Cuba (not just the
  introductions) joins the catalog in Settings, in two variants, one
  of them for multilingual search; about 356 MB each, fully offline.
- **The Spanish guides speak the same way throughout, and the security
  updates are in** (0.1.166): 17 phrases that still used "vosotros" now
  use "tú" and "ustedes"; `npm audit` goes from 38 warnings to none.
- **NIDO tells you when there is a newer version, and EcuRed finds the
  right article** (0.1.165): "Look for a new version" in Settings asks
  only when you tap it; and a question about a person or a place now
  reaches its own article much more often.
- **22 maps of Cuba, and NIDO reads your papers better** (0.1.164):
  offline maps from Guanahacabibes to Guantánamo with streets, routes
  and help points, from 11 to 340 MB each; the nearest hospital is also
  looked for in the other maps on your phone; and a new reader for
  photos and scans gets far more words right. EcuRed, the Cuban
  encyclopedia, joins the catalog too: the introductions of 280,299
  articles in Spanish (CC BY-NC-SA 3.0), about 326 MB.
- **More exact reminders and doses, and more help in an emergency**
  (0.1.163): "two days before February 14" reminds you on the 12th, two
  different doses are two reminders, and NIDO recognizes more ways of
  asking for help.
- **A translator on the phone, faster answers, and Cuba inside** (0.1.161): two
  people can talk face to face through one phone, each in their own
  language, with an optional model that only translates; the chat
  starts answering much sooner; a strange smell at home with a
  headache now warns about gas and carbon monoxide, and turning
  purple while eating opens the choking guide; and the guides that
  come inside the app include Cuba, with more of Cuba in the catalog.
- **Your language, and the small things** (0.1.160): when you write in
  Spanish or Portuguese, NIDO tells the model to answer in your
  language, creative requests included, and a birthday message is
  written instead of searched. "Tell me what reminders I have" lists
  them, a question with a written answer stays instant when you ask for
  two sentences, and NIDO no longer closes during a long answer. Every
  screen was checked in the three languages: real names for the agent's
  skills, one name for each thing, guide counts per language and
  labels written the same way. New in the catalog: LFM3 1.7B for
  Brazilian Portuguese.
- **More help in a crisis, and answers you can steer** (0.1.159): more
  ways of saying a crisis, an overdose or a warning sign now reach the
  fixed safe text and its guide, in the three languages, and a sick dog
  or cat is no longer treated as a person. Stopping an answer takes
  about half as long, you can choose how creative chat answers are, and
  "Open the full guide" stays when you reopen a chat. Voice reads
  numbers, signs and medical units right; reminders read dates right;
  the map finds the zoo before a café named after it, and the chat can
  tell you which way is north. You can also hide the mascot.
- **A mascot you can dress, and a simpler app** (0.1.158): NIDO is now
  a small 3D character that breathes, looks around, waves and falls
  asleep, and you choose its clothes, its hat, its face, its colors and
  what it carries. The home screen fits on one screen, and writing takes
  a single line, with everything else in its "+". Emergency starts with
  the call button and what is happening; the Library starts with the
  guides, by topic and with a search box. The San Diego map now reaches
  Tijuana and Tecate, in one map.
- **Reminders that ring, and a first day that works** (0.1.157):
  reminders did not ring at their time from 0.1.99 on; now they do,
  with NIDO closed and after restarting the phone. The first-aid guides
  that come inside the app are installed again, getting started takes
  minutes instead of hours, dictation listens in NIDO's language, and
  what you write no longer reaches Android's system log. Your pairing
  code now makes the first connection post-quantum too.
- **Emergency at the first tap, and dictation you can stop** (0.1.157):
  the Emergency buttons answer in your language with one tap, and first
  aid finds its guide (of 1,261 questions in three languages, 136 got
  none before and 2 do now). A gas leak and an electric shock have their
  own answer, written from official sources. Dictation gets more words
  right in the three languages with the same model, says what it is
  doing and can be stopped, and there is a larger, more accurate model to
  download if the phone has 6 GB of memory. A reminder can be snoozed
  from its notification, and every question NIDO asks uses the same
  dialog, with a button that says what will happen.
- **No more freezing with maps, and a place to meet** (0.1.156):
  0.1.155 could freeze for minutes after adding a map. Checking a large
  file and working out a route now run in native code, off the thread
  that moves the screen, and the map and the chat redraw only what
  changes. Going somewhere starts with "Where do you want to go?", you
  can see a route without being there, and you can send a contact a
  point on the map, or where you are at that moment, to meet.
- **An attack on NIDO itself, and what it found, fixed** (0.1.155):
  limits a paired contact could go around, a block that did not
  close every door, and texts that froze the app. Each connection
  now checks a secret left by the previous one, so breaking today's
  signatures would not be enough to pose as a contact you already
  talked to. Also a San Diego map, a new navigation view, and maps
  that pass from phone to phone without internet.
- **Four crash fixes and a security hardening pass** (0.1.154):
  deleting a model frees the space its download had reserved, a
  model check can no longer bring back a deleted model, a key
  change cut short returns to the old key at once, and the
  startup cleanup leaves a dictation in progress alone.
- **The rest of the 19 December audit, fixed** (0.1.153): downloads
  that keep what they have, a steadier map, safer backups and key
  changes, reminders that keep their time, a reply in two languages
  read in each one, and crisis help that knows more forms of the
  words.
- **A full audit of what each feature does** (0.1.149): "I have an
  emergency" gets the fixed safe text with your region's number;
  overdue scheduled tasks run and Stop cuts them; a daily reminder
  keeps its time across summer time; read aloud reads the whole
  answer; shared packs over 150 KB arrive; the revoked list is
  encrypted and picker copies are deleted; the text size you pick
  applies everywhere and screen readers hear when an answer is ready;
  Wi-Fi, Bluetooth and negotiation texts are translated; a backup from
  NIDO for PC is named as such.
- **A full audit of the interface, screen by screen** (0.1.149): the
  buttons under an answer wrap instead of pushing Copy off screen;
  notices in the chat (deep research, stopped or cut-short answers,
  privacy) wrap instead of being cut; the compatibility note on
  catalog cards, the Counter-propose button, the Memory tabs, the
  Library segments and the Emergency tab label fit on a phone with
  large text; Telemetry, Evaluation and agent permissions show plain
  words in your language instead of internal names.
- **Interface fixes found on a real tablet** (0.1.148): a paired
  contact in NIDO messages no longer renders in a column one letter
  wide; the download progress line on catalog cards wraps instead of
  running together and off the edge; catalog cards name their kind
  (speech, vision, projector) in English, Spanish and Portuguese;
  the metadata row on catalog cards wraps instead of being cut off.
- **A new look, shared with NIDO for PC** (0.1.146): every screen uses
  one set of colors, type and controls; the "Match system" theme
  follows your phone's light or dark mode (the starting theme on a new
  install); interface emojis are NIDO icons; the smallest text is 12
  points and the controls you tap are at least 48.
- **Draft model for Qwen2.5-7B, experimental** (0.1.127): on phones with
  8 GB or more you can turn on Settings → AI Models → "Draft model for
  Qwen2.5-7B": Qwen2.5-0.5B proposes tokens and Qwen2.5-7B checks them in one
  go, so quality does not change. Off by default and with no speed promise:
  measured on a computer it was ×1.13 overall, ×2.28 on lists of numbers and
  about ×1 on normal prose (docs/perf/ESPECULATIVA_2026-11-28.md).
- **Ask about a photo, on the phone** (0.1.126): tap "+" in the chat, pick
  a photo and ask about it. On small phones with LFM2-VL-450M (about
  323 MB; Spanish and English), and with Gemma 4 E4B's vision part where
  Gemma 4 fits (all three languages). The photo is deleted once answered;
  the conversation keeps only your question.
- **Dictation with Whisper, on the phone** (0.1.125): download the Whisper
  voice model (about 148 MB, Spanish, English and Portuguese) in Settings →
  Voice and dictation works on any phone without internet, even without
  Android's recognizer; the audio is deleted as soon as the text is ready.
  If Whisper does not fit in memory at that moment or fails, the phone's
  Android recognizer takes over.
- **Adds signed packs from a file** (0.1.80): Settings → Knowledge base →
  "Add a pack from a file" adds a knowledge pack you have as a file, for
  example one published by SALVORA PACKS. Before anything is copied, the
  app verifies its Ed25519 signature against the keys built into the app
  (NIDO's and SALVORA PACKS' only, no third-party keys), checks the file's
  fingerprint against its signed manifest, and refuses any pack that
  fails. An added pack is labelled with who signed it and can be removed
  from the same screen.
- **Reads the guides as documents** (0.1.81): the guide library opens
  any guide of the packs installed on the device and shows it whole,
  from start to finish, as a document. Reading does not load the
  language model, so it works even on a phone with no model downloaded
  yet, and it never uses the network. A very long guide is shown
  shortened, with a note saying so; the guide stays stored in full in
  its pack.
- **Loads its models again on devices with little RAM** (0.1.82): the
  check that runs before a model loads was charging every model about
  0.29 GB for output scores the engine only produces for one
  position, so on a tablet with about 3.3 GB of RAM no model could
  pass the check, however much memory was freed. The charge is
  corrected; the check still refuses when memory is really short, for
  example with other apps open.
- **Lighter on memory: models load one at a time and only when
  needed** (0.1.83): the chat model and the search model used to
  start together, each checking the same free memory as if it were
  alone; they now start one after the other, and a refused load is
  recorded with the numbers the check saw. Opening the app loads
  only the search model, so the guides and search work straight
  away; the chat model loads the first time you send a message and
  unloads after three minutes without chat. On small devices the
  models also start with a smaller batch (and the Qwen3 model with
  a smaller context), a low battery, power saving or a hot device
  lowers the thread count, and when Android reports critical memory
  pressure the models unload instead of waiting to be closed.
- **The memory check charges what the load really costs, and
  refusals can be read in the app** (0.1.84): switching models no
  longer counts the outgoing model's memory as still used on the
  side of the check that decides; the context cache and the
  compute buffer are charged at the precision and batch size the
  load will actually use; and on devices with 4 GB of memory or
  less the check tries one short-answer context below the usual
  floor before refusing. The Execution Telemetry screen now lists
  every refused load with the numbers the check saw, and the
  records travel in its JSON and CSV exports.
- **The emergency step of the memory check uses the memory
  that is really free, and an orderly unload no longer counts
  as a crash** (0.1.85): on devices with 4 GB of memory or
  less, the short-answer context of last resort is priced
  against the free memory Android reports at that moment,
  without the watermark and margin the normal steps subtract;
  unloading a model in good order (idle timeout, system
  pressure, switching models) no longer degrades the crash
  guard as if the app had crashed; and a refusal judged
  without the live memory reading now says so in its telemetry
  record. Every normal step keeps the stricter count, and the
  2 GB system headroom is unchanged.
- **Guides from a verified imported pack are answered as
  written, and the model badge is the verdict of the real
  load** (0.1.86): a pack that came in through the signed
  import door and verified is now served word for word from
  the chat, without loading the language model, under the
  same rule as the built-in packs, so asking about one of its
  guides no longer sends the question to the model with
  memory at its tightest; the compatibility badge of each
  model is judged with the same specification and planner
  verdict as the load itself (on a tablet like the owner's
  the 1.5B model now shows red, because even its cheapest
  emergency plan does not fit there); importing a pack asks
  for its signed manifest with a second picker instead of
  refusing when the first selection missed it; and the guide
  library can be opened from Settings in normal use. A
  suspected double counting in the crash guard was tested
  with a regression and does not exist; the guard is
  unchanged.
- **A stricter judge, and retrieval that stays in your language** (0.1.97): after a photo showed an invented, dangerous line served under a sealed guide, 943 adversarial cases in the three languages found 285 ways to fool the grounding judge or the search; this release fixes all but a declared residue of 108 that a deterministic judge cannot separate from a faithful translation. Quantities are now judged with their units, a number attributed to the wrong owner is caught, and a Spanish question no longer pulls sources in other languages by a shared prefix.
- **The audit fixes** (0.1.98): a date that belongs to another event in the same note (the vaccine's date given as the check-up's, or one parent's birthday given as the other's) is no longer shown as backed by the source, in Spanish, English and Portuguese; a faithful Spanish dose such as "Tome 5 ml dos veces al día" is no longer withdrawn as if it were Portuguese; your own documents are no longer dropped by 0.1.97's new search gate; and each answer starts from the model's own sampling settings instead of inheriting the previous answer's.
- **A judge that also compares meaning** (0.1.99): the grounding judge now compares the meaning of each answer sentence against its sources, with the search model that ships in the app, on the phone and with no machine translation, so it also catches an invention that shares no words with its source, a prohibition that lost its negation in another language, and the invented half of a half-faithful sentence; of the 108 failures declared in 0.1.97, 4 remain, declared in the release notes next to this claim.
- **No Google code in the APK** (0.1.96): Firebase and Google
  Play Services are out entirely, not compiled in inert; a census
  inside the build fails it if a Google trace ever returns, and
  notifications run on NIDO's own module. The pre-release sweep
  also closed three ways the grounding judge could be fooled and
  a missing piece of the Portuguese self-harm answer.
- **Works from the first second, offline** (0.1.95): a fresh
  install carries the first-aid guides and the checked
  emergency numbers for 69 countries inside the APK, so the
  setup wizard's Emergency entry shows your country's
  numbers before anything is downloaded and with no model.
  The panic erase now destroys the database key before
  anything else.
- **The model loads only when a turn needs it, and
  numbers no longer overflow the context** (0.1.94): a
  question a guide or a fixed answer covers no longer
  waits for the model to load, and is answered even when
  the model does not fit in memory. The context budget
  now counts each digit as the tokenizer does: a table
  question at a 2,048-token context used to get an
  answer cut at 143 tokens, and at 4,096 the engine
  refused the prompt; both now answer whole.
- **The health and emergency gate decides by meaning**
  (0.1.93): a question with no sources that the gate
  does not recognise as health or emergency is answered
  by the model from memory, and the gate was a word
  list. On 45 health and emergency questions it had
  never seen, the list recognised 4. A small classifier
  on the question's search vector now adds to it: with
  the multilingual search model the two together
  recognise 40 of 45, with the default English one 26 of
  45, and neither closed any of 50 everyday questions.
  A message about wanting to die or to hurt oneself
  always gets a fixed text with support lines, never a
  model. Read-aloud no longer reads a model's reasoning,
  and a renamed pack can no longer take the place of a
  catalog pack.
- **Sums get worked out, and a cut answer always says
  so** (0.1.92): on Qwen3-0.6B, a question that is a
  calculation (two or more figures and a «how many» or
  «what time») now lets the model reason before it
  answers, on that turn only; measured with the real
  model file and the app's own prompt, correct answers
  went from 16 of 60 to 41 of 60, and if the reasoning
  leaves no answer the turn is answered directly as
  before. The «answer was cut» fact is now read from the
  engine's own stop signal instead of counting streamed
  pieces, which undercounted and could leave an answer
  stopped by the limit without its note. A model marked
  «too heavy» that still has a partly downloaded file
  says so and offers to delete it, and one model whose
  check fails no longer blanks the state of the others.
- **Downloads settle, heavy models stop offering, and
  the last line reads whole** (0.1.91): a download
  retried after a failure now settles with that one
  download: the card offers «Select and use», because
  the presence check retries its file hash once when
  the calculation itself stumbles (a real mismatch is
  never retried into trust) and the card says why when
  a finished download cannot show as installed; a
  model marked «too heavy for this device» no longer
  offers a download or retry button, since that red
  mark is the load check's own verdict; and the guide
  reader, the guide library, CPR practice and the
  emergency country sheet now keep their bottom edge
  inside the safe area, so the last line of a long
  guide is no longer cut in half by the system bar;
  and the «ran low on space» note under a model's
  answer now appears only when a generation really
  used up its whole token budget, not whenever the
  turn was merely assigned less than the default.
- **The model answers again, and its answers finish**
  (0.1.90): a question no guide covers is generated by the
  loaded model instead of refused (the refusal now guards
  only health and emergency questions without evidence);
  the context budget shrinks its generation reserve before
  giving up, so a short story no longer dies with a
  technical error on a small context window; and the
  default answer length doubles, so a five step
  explanation or a short email comes out whole instead of
  closing early.
- **A smell of gas gets the gas guide, and two screens stop
  stepping on themselves** (0.1.89): the last release made
  the word for word road run, and on the owner's tablet it
  served a guide word for word for the gas question, with
  the pack's name on it and no model in between, but it was
  the carbon monoxide neighbour instead of the gas leak
  guide: measured against the owner's real pack, the pack's
  own keyword ranking puts the carbon monoxide fragment
  first on a coverage tie, and that guide's own text says
  its gas cannot be smelled. The choice now reads the sign
  in the question: when a question says you can smell, see
  or hear something, a guide that states its danger cannot
  be smelled, seen or heard loses the tie to a guide that
  does not say that, in Spanish, English and Portuguese,
  and when the first short list holds only the wrong
  neighbour the app checks the wider list before serving
  anything. The guide reader's header now sits below the
  system status bar, clear of the clock and the battery
  icons. And the NIDO screen's tabs size themselves to
  their labels, so the long tab word stays on one line; on
  a narrow phone the row scrolls instead of wrapping.
- **Talks to another NIDO over Bluetooth**: encrypted messages between two
  paired phones, with no internet and no server. To pair, you paste the
  other phone's code (the text of its QR); a contact shows as verified only
  after you both compare fingerprints, in person or on a call, and tap
  Verify. New and experimental since 0.1.76: when a contact is out of
  range, a message can reach them through another contact you both have,
  in a sealed envelope the carrier can't read or change; carrying other
  people's messages is off unless you turn it on
  ([how it works](docs/RELAY.md)). Before first use you accept a short
  terms card; you can block a contact (nothing of theirs reaches you and
  nothing is sent to them) or report one by email, with no messages
  attached.
- **Has an Emergency tab**: your country's emergency numbers, checked
  against official sources (69 countries in the NIDO Local pack), each with
  its source and date. "Call" opens the dialer with the number typed in.
  Six guides (CPR, bleeding, choking, burns, earthquake, hurricane) answer
  at one tap, and a box lets you say what is happening. First aid
  questions are answered with the NIDO Essentials guide exactly as written,
  with no AI model in between, even when you ask for a short version (you
  get the start of the guide as written). Describing carbon monoxide
  symptoms near a heater, generator or stove gets a fixed warning to get
  outside and call for help. When a
  newer version of the pack exists, the one you have keeps working offline
  and the app says an update is available. "Practise CPR" (0.1.76) is a
  training tool for a cushion or a manikin, never for a person: a beep at
  110 per minute, 30:2 with the guide read aloud, and an optional camera
  meter for your rate ([why practice only](docs/CPR_PRACTICE.md)).
- **Has maps, GPS and a compass with no connection**: Map and compass (side
  menu) shows a map pack you downloaded once, your position from the phone's
  GPS by satellite only and the compass heading, all without the network.
  Your position is not sent or saved, unless you send it to a contact
  yourself. Map data © OpenStreetMap contributors
  (ODbL). Packs appear in that screen as they are published
  ([how it works](docs/MAPS.md)).
- **Can be set up over USB, with no internet on the phone**: a computer sends
  the models and packs over a cable, and NIDO checks each one against its own
  signed catalogue ([how to](docs/USB_SETUP.md)).
- **Five sections one tap away**: Chat, Emergency, Library, NIDO and
  Settings, in a bottom bar. Settings is grouped and has a search box.
- **Shows its network use**: every download the app makes, and every local
  Wi-Fi connection to another NIDO, is logged and visible in Settings ›
  Security and privacy; the log is kept across restarts.
- **Measures itself, on the phone**: the Execution Telemetry screen (Settings › Diagnostics) shows generation
  speed, time to first word, how long request routing takes and how many
  commands the router missed and sent to the model, recorded locally and
  never sent anywhere. Optionally (off by default) it can keep the missed
  phrases on the phone so you can review them. Its evaluation also records,
  for every answer, battery level, battery temperature, Android's thermal
  status and the charge drawn while on battery.

- **Lets you report an answer**: every answer has "Report", which opens your
  email app with a draft (the question, the answer and the app version).
  You read it, delete anything you want, and send it yourself. NIDO sends
  nothing; once the draft opens, the answer is marked as reported on your
  phone.

The interface is available in English, Spanish and Portuguese. With
TalkBack, every button, switch and text field says what it is and its
name, and options you pick (language, theme, text size) say which one is
selected. On tablets and unfolded foldables the screens sit in a centered
reading column instead of stretching across the whole width.

## Install

1. Download `app-release.apk` from the
   [v0.1.166-alpha release](https://github.com/Nido007-cmyk/Nido/releases/tag/v0.1.166-alpha).
2. Check it against the `app-release.apk.sha256` file published next to it.
3. Install it on an Android phone (arm64).
4. On first launch NIDO downloads its language model, between about 0.4
   and 1.1 GB depending on your phone's memory and language. That is the
   only download it needs. After it, NIDO works offline and only goes
   back to the internet when you choose to download something more:
   another chat model, the voice or photo models, or a knowledge pack.
   It doesn't look for updates on its own: in Settings, **Look for a
   new version** asks when you tap it (so does starting a download
   there) and tells you if there is a newer one. An update is a new
   APK you install. The emergency numbers and the first-aid guides already work
   before that first download, offline.

## NIDO on your computer

NIDO also lives on Windows, with the same promise: fully offline,
private, no accounts, and room for the larger models a computer can
carry. Get the newest Windows version from the
[releases page of the PC repository](https://github.com/Nido007-cmyk/Nido008/releases).

## Privacy and security

- Data at rest is encrypted with SQLCipher; the key is held by the Android
  Keystore and Android cloud backup is disabled.
- If the key cannot be read, NIDO stops instead of opening data unencrypted.
- Content that comes from outside (a contact's message, a file, a note) is
  treated as data, never as instructions, and actions that write or send
  something after reading it ask for confirmation.
- Optional hardware vault: the database key can be tied to your fingerprint
  or PIN in the phone's secure hardware, with a strict mode that closes NIDO
  after a short time in the background.
- Messages between two NIDOs (Bluetooth, or local Wi-Fi as a backup route)
  are end-to-end encrypted with keys exchanged by QR code (X25519 key
  agreement, Ed25519 signatures, XSalsa20-Poly1305). Since 0.1.49, on by
  default between two NIDOs that support them: the first messages are
  sealed so nobody nearby can see who is calling ("Private hello"), every
  message gets its own key (Double Ratchet, as in Signal) and each
  connection adds ML-KEM-768 against future quantum computers. The pairing QR
  also carries the fingerprint of a post-quantum signature key (ML-DSA-65),
  checked on every connection; if it does not match, NIDO does not connect.
  With an older
  NIDO on the other side, the connection falls back to what that phone
  supports. Messages are padded to fixed sizes. The handshake is checked
  with formal verification (`formal/`).
- Disappearing messages in NIDO-to-NIDO chats, an optional panic button
  (off by default: you hold it for 3 seconds and it erases everything; the
  database key is destroyed first, so what the flash memory keeps is
  unreadable ciphertext), and an incognito keyboard (the keyboard is asked
  not to learn from what you type).
- Screenshots are blocked, other apps' overlays are hidden while NIDO is on
  screen (Android 12+), and erasing all data asks for your fingerprint or PIN.

[Privacy policy](PRIVACY.md) · [terms of use](TERMS.md). More detail: [privacy hardening](docs/PRIVACY.md) · [crypto architecture](docs/CRYPTO_ARCHITECTURE.md) ·
[threat model](docs/THREAT_MODEL_SUMMARY.md) · [audit reports](docs/security/README.md) · [reporting a vulnerability](SECURITY.md)

## Status

Alpha, December 2026. The project has more than 10,000 automated tests and
runs type checking and the test suite on every change. What automated tests
cannot cover is behaviour on real hardware, so the headline flows are also
exercised on physical Galaxy tablets: chat and agent tools, memory,
reminders and notifications, backup and recovery, and two-device NIDO
messages, including in airplane mode. Bluetooth still varies by phone
model.

Known limitations of the current release, including what a backup can and
cannot restore, are listed in the
[release notes](docs/ALPHA_RELEASE_NOTES.md). Changes per version are in the
[changelog](CHANGELOG.md).

## Build from source

NIDO does not run in Expo Go: it uses native modules. You need the Android
SDK, NDK and a JDK, or an EAS build.

```bash
npm install
npx expo prebuild -p android --clean
npx expo run:android --device
```

Checks that do not need a device:

```bash
npm run typecheck
npm test
```

The full build guide, including release APKs and signing, is in
[AGENTS.md](AGENTS.md).

## Project layout

```
src/
  agent/      Agent: memory, tools, loop, safety policy
  p2p/        NIDO-to-NIDO messaging over Bluetooth
  privacy/    Key management and network log
  security/   Encrypted database, backup, biometric gate
  inference/  On-device language model engine
  rag/        Document indexing and retrieval
  models/     Model catalog and verified downloads
  ui/         Screens and components
  i18n/       English, Spanish and Portuguese texts
modules/      Native Android modules
docs/         Documentation (see docs/README.md)
```

## Contributing

Bug reports and feedback from testers are the most useful contribution right
now. Please use the issue templates. Phrases NIDO misunderstood have their own
template: [Phrases NIDO missed](https://github.com/Nido007-cmyk/Nido/issues/new?template=router_miss.yml).
NIDO never sends those phrases by itself: you review and copy the optional
on-device list, remove anything personal, and paste only what you choose to
share. You can also email the list yourself, from your own mail app, to
arsrs91@gmail.com. For code, read [CONTRIBUTING.md](CONTRIBUTING.md) and the
[code of conduct](CODE_OF_CONDUCT.md) first.

Do you speak a language NIDO doesn't yet? The translation campaign needs
native-speaker reviewers, and it starts at
[issue #95](https://github.com/Nido007-cmyk/Nido/issues/95), which lists every
open language.

## Credits and license

NIDO is released under the [MIT License](LICENSE).

It started as a fork of [BOAR](https://github.com/rferrari/boar-app) by the
aoair contributors, also MIT. BOAR's offline inference and retrieval
foundation is reused; the agent, the encrypted storage, the safety policy
and the Bluetooth protocol are NIDO's own work.
[ATTRIBUTION.md](ATTRIBUTION.md) lists what came from where.

AI models are downloaded separately and keep their own licenses
(Apache-2.0, MIT, the LFM Open License v1.0 for LFM2.5). Knowledge packs
keep theirs too: CC BY-SA 4.0 for Wikipedia text, some of which ships
inside the app, and CC BY 4.0 for NIDO's own guide packs, which
all ship inside the app since 0.1.157. The
open-source packages compiled into the app are listed with their license
texts in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). All of it is also
readable inside the app, in About → Licenses.
