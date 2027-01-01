# Changelog

All notable changes to NIDO are recorded here. Versions follow
[Semantic Versioning](https://semver.org/); alpha releases are tagged
`vX.Y.Z-alpha`.

## Unreleased

## 0.1.166-alpha - 2026-12-31

**The Spanish guides speak the same way throughout, and `npm audit`
lists no security warnings.** If something doesn't work as described here,
tell us and we will fix it:
<https://github.com/Nido007-cmyk/Nido/issues>.

### Guides

- **No more "vosotros".** 17 phrases in the Essentials, Disasters, No
  utilities and Travel guides still used it ("turnaos", "pedid ayuda").
  They now use "tú" and "ustedes", like the rest, and so does the CPR
  coach. Only the wording changed, not what to do.
- **If you import the free Essentials ZIP from the SALVORA store,**
  download it again: this version accepts only the new edition. The same
  guides already come inside the app.

### Security and upkeep

- **No open warnings in `npm audit`,** the check for the JavaScript
  packages NIDO is built with. It listed 38, 4 of them high, in six
  packages and the ones that use them. All six are updated.
- The translation library is updated. We compared 51,825 texts in
  Spanish, English and Portuguese before and after: none changed.

## 0.1.165-alpha - 2026-12-31

**NIDO can tell you there is a newer version, and EcuRed finds the
article you mean much more often.** If something doesn't work as
described here, tell us and we will fix it:
<https://github.com/Nido007-cmyk/Nido/issues>.

### New version notice

- **"Look for a new version" in Settings.** If there is one, NIDO says
  so and takes you to its page. "Not now" hides it until an even newer
  one comes out.
- **Only when you ask.** NIDO looks when you tap that button or start a
  download in Settings. Never when you open the app, on a schedule or
  in the background. Nothing about your phone is sent, not even the
  version you have.
- The answer is signed by NIDO, and the request shows up in the network
  log.

### EcuRed

- **It finds the article you name.** In our 72 test questions that name
  a person, a place or a thing, the right article was among the sources
  70 times with multilingual search (32 before) and 66 times without it
  (45 before).
- **It does better when you describe it in other words**, though it
  still misses more than half: 19 of 41 with multilingual search (7
  before), 17 of 41 without it (6 before).
- **Fewer unrelated sources** on questions an encyclopedia can't
  answer, such as "what is my phone number".

## 0.1.164-alpha - 2026-12-31

**22 offline maps of Cuba, and NIDO reads your photos, scans and
papers much better.** If something doesn't work as described here,
tell us and we will fix it:
<https://github.com/Nido007-cmyk/Nido/issues>.

### Maps

- **22 maps of Cuba to download**, from Guanahacabibes to Guantánamo,
  with streets, places by name, help points and routes on foot and by
  car. Each one is between 11 and 340 MB; all of them, about 3.2 GB.
- **The nearest hospital may be on the next map.** NIDO looked only in
  the open one. It now looks in the other maps on your phone too, up
  to 100 km away, in the chat and in the list of nearby places.
- **Reservoirs and lagoons on islands are drawn**, and so are the cays
  inside a bay, in maps made from now on.

### EcuRed

- **EcuRed joins the catalog in Settings**: the introductions of
  280,299 articles from the Cuban encyclopedia, in Spanish, searchable
  offline. It comes in two variants, one of them for multilingual
  search, about 326 MB each. Introductions only, without images.
  License: CC BY-NC-SA 3.0, credited to EcuRed.
- **For questions in Spanish, choose the multilingual one.** It found
  the right article more often in our tests, though a question asked in
  other words can still miss it.

### Documents and papers

- **A new reader for photos and scanned pages**, all on the phone. In
  our 48 test photos it got between 99.3 and 99.9 % of the words
  exactly right; the old one, between 92.0 and 97.3 %. The app grows
  about 16 MB.
- **A PDF in columns is read in order**, one column after the other.
- **A scanned PDF with more than 30 pages says it was cut.** NIDO reads
  the first 30, and used to keep quiet about the rest.
- **Text and CSV files made on Windows keep their accents**, and a CSV
  with semicolons or quotes is split right.
- **"Explain this paper" no longer loses a deadline split across two
  lines**, a date printed under its label, or the time of an
  appointment.

### Translator

- **It warns you when the meaning flips**: once for twice, stop for
  keep, increase for reduce, positive for negative, or who owes whom.
- **Long text is translated whole**, in parts. Past 600 letters it was
  cut without saying so.
- **Fewer false warnings** on amounts such as $1,200 and on "twice a
  day".

## 0.1.163-alpha - 2026-12-31

**Reminders keep the day and the dose you said, and NIDO recognizes
more ways of asking for help.** This version comes from checking
everything added in the last ones and fixing what we found. If
something doesn't work as described here, tell us and we will fix it:
<https://github.com/Nido007-cmyk/Nido/issues>.

### Asking for help

- **More ways of saying it reach the crisis lines**, in Spanish,
  English and Portuguese, when "I can't go on" comes with a loss, a
  place or something dangerous at hand.
- **"He touches me and I don't want him to" and "he won't let me leave
  the house" get their own answer**, with numbers and safe steps. So
  does wanting to shake a baby who won't stop crying.
- **More emergencies open their guide**: signs of a stroke, a severe
  allergic reaction, labor, a baby who was shaken and someone
  breaking into the house.

### Reminders

- **"Two days before February 14" reminds you on the 12th.** NIDO kept
  the date and dropped the "before". It now counts days, weeks,
  months, hours and minutes, before and after.
- **Different doses are different reminders.** "2 pills at 8 and 1 at
  20" makes two, each with its amount. The second one used to get
  lost.
- **"5 ml at 8 and 10 ml at 20" is no longer 8:10.**
- **"Tomorrow at 7, take the kids to school" is in the morning.**

### Translator, voice and nearby

- **The translator warns you when a measure or a time span changed**:
  a teaspoon for a tablespoon, weeks for months, before for after,
  peanuts for almonds.
- **The voice says short forms in full**: "No. 5", "c/u", "s/n" and
  "Capítulo IV".
- **Two phones on the same Wi-Fi reconnect by themselves** after a
  short drop, unless you ended the connection.
- **Leaving "Give NIDO to another phone" while its Wi-Fi is starting
  turns that Wi-Fi off.** It could stay on.
- **Another app can no longer make NIDO open one of its own files**
  through the share menu.

## 0.1.162-alpha - 2026-12-30

**The complete encyclopedia of Cuba is in the catalog now.** The
whole text of 23,149 Spanish Wikipedia articles about Cuba, ready to
download and to search with no internet. If something doesn't work
as described here, tell us and we will fix it:
<https://github.com/Nido007-cmyk/Nido/issues>.

### Cuba, complete

- **Full text, not just introductions.** The catalog in Settings now
  offers "Wikipedia Cuba Completa": every article whole, from the
  first line to the last. The Wikipedia Cuba pack that was already
  in the catalog carries the introductions of 10,929 articles; this
  one carries the complete text of 23,149: history, geography,
  provinces and municipalities, culture, nature and people.
- **Two variants, as with the other packs.** One with the standard
  search and one for multilingual search, so it can be searched in
  Spanish, Portuguese and English like the rest of the catalog.
  NIDO offers the one that matches your search setting.
- **A download, not part of the app.** Each variant is about
  356 MB, so it does not come inside NIDO: you take it from the
  catalog only if you want it, and you can delete it whenever you
  like. Once downloaded it works fully offline, like everything
  in NIDO.

## 0.1.161-alpha - 2026-12-30

**NIDO translates face to face, answers faster, and brings Cuba
inside.** Two people can talk through one phone with no internet, the
chat starts answering much sooner, and the guides that come inside
the app now include Cuba, with more of Cuba to download. If something
doesn't work as described here, tell us and we will fix it:
<https://github.com/Nido007-cmyk/Nido/issues>.

### New in the catalog

- **LFM3 1.7B**, a newer model of the same size as the recommended one,
  for Spanish, English and Portuguese. It is an optional download: the
  recommended model stays the same while we measure both on real phones.
- **Hy-MT3 1.8B**, a model that only translates, for the face-to-face
  translator and the "Translate" button in NIDO messages. Optional, 1.35 GB.
  In a set of 516 sentences between Spanish, English and Portuguese, NIDO gets
  499 right with it, and 384 with the chat model.
- **Parakeet v3** by NVIDIA, for dictation and for the translator's ear.
  Optional, 416 MB. With recordings of people it writes about 3 words out of
  100 wrong, where the light Whisper gets about 10 wrong, and it takes half
  the time. Numbers it hears are written as figures: "four hundred" is 400.

### Compare models on your own phone

- **A quick test of five everyday questions**, in your language, under
  Measurements › Evaluation. It asks each model the same thing and puts
  side by side how long each one takes to start, to finish and to load,
  its speed and its memory, with the answers below.
### Face-to-face translator

- **Two people, one phone between them, no internet.** Each talks in
  their language (Spanish, English or Portuguese) and the other reads it
  in large letters and hears it in theirs. The top half is upside down,
  for the person across from you, and written in their language.
- **A model made only for translating**, as a separate, optional download
  in Settings. It takes the chat model's place while the translator is
  open and gives it back on closing. Without it, the chat model
  translates, and the screen says what you would gain.
- **"Conversation" needs one tap for the whole talk.** NIDO hears which
  language each person speaks, translates, says it aloud and listens
  again. It stops on a tap, or when nobody speaks twice in a row.
- **Less waiting**: the listening model opens while someone is still
  talking and stays open, and the translation appears as it is written.
- **What was heard wrong can be fixed by hand** and is translated again.
- **Both texts are always in view**: what was said and its translation.
  NIDO compares them and warns both people when a number doesn't match, a
  "not" may be lost, or a question stopped being one. A doubtful
  translation is not read aloud on its own.
- **Who pays whom.** NIDO also warns when the person may have changed: "I"
  that became "you", or "his" where Spanish and Portuguese only said "su"
  or "seu". And whoever speaks sees, in their own language, what the other
  person will understand, so they can judge a language they don't read.
- **Times are worked out by NIDO, not by the model**: "a quarter to seven"
  is translated as 6:45.
- **If your model is one of the smallest, it says so**: it gets many
  sentences wrong.
- **38 phrases ready to tap for what can't wait**: asking for help,
  telling a doctor, asking someone hurt, talking to an officer. They are
  already written in the three languages and need no model.
- **Messages between two NIDOs can be translated too.** A message that
  arrives in another language has a "Translate" button. The phone does it,
  a long message is translated whole, and the translation is not saved, so
  a disappearing message leaves no copy.
- **Phones with little memory take turns**: if the dictation doesn't fit
  beside the chat model, the chat model steps out while NIDO listens.
- Nothing said is saved. Closing the translator deletes it.
### Understanding what you mean

- **You don't have to use the right words.** "My chest feels like someone
  is sitting on it" doesn't say "heart attack", and NIDO's word lists
  didn't know it. When no guide answers, NIDO now looks at the meaning and
  offers up to three first aid guides above its answer, with the emergency
  numbers next to them. You choose; a tap opens the guide at the first step.
- **A guide always opens at the top.** On some phones a guide opened from
  the chat or the library could start at its last page.
- In a test with 120 sentences written without the usual words, the right
  guide was opened in 5 before. Now it is among the three offered in 97
  with the multilingual search model and in 50 with the default one.
- **It adds to what was there.** The word lists, the crisis text and the
  emergency numbers answer first, as before. It runs on the phone, with the
  search model you already have, and downloads nothing.
### Found by walking through the app on emulated phones

- **What another app shares is not lost behind the lock.** With NIDO
  already open, a shared file or a shortcut waits until you come back in.
  "Ideas to ask" no longer covers it.
- **"New chat" from the app icon opens a new chat.** With NIDO closed, it
  could end up showing your last conversation.
- **Emergency stays open when the phone unlocks.** If you opened it from
  the lock screen, NIDO switched to the chat.
- **NIDO messages reconnect on their own over Wi-Fi.** When a contact's
  phone comes back, queued messages leave without tapping Connect. With
  the chat open, "sent" now turns into "delivered". Someone you pair with
  next to you is called right away, so the first message leaves too.
- **The first tap works while you type.** In four screens it only closed
  the keyboard.
- **Appointments keep the time you typed.** "Schedule dentist Friday
  10am", "agenda dentista viernes 16h" and "agende dentista sexta as 10"
  were saved at 9:00.
- **A question about the sky does not open a head injury guide.**
- **"My moms name is Carmen" is remembered**, with any apostrophe or none.
- **"My toddler ate grandmas pills" opens the poisoning guide at once**, also
  without the apostrophe.
- **Getting NIDO from another phone explains the browser's warning.** Chrome
  says the file can't be downloaded securely; the page now says what to tap.
- **A chat without a title yet is named in your language**, not "New chat".
- **Dates in "My people" read right in Portuguese**: "venceu no domingo",
  not "em domingo".
- **The widget no longer cuts its text.** Where "Ask NIDO" does not fit, only
  NIDO is shown; TalkBack still reads the full name.
- **"Talk to NIDO" says why when the phone cannot listen.** On phones without
  speech recognition the widget and the assistant opened the chat and nothing
  else; now it explains it and offers NIDO's own dictation.
- **The whole side menu scrolls.** Swiping or tapping its lower part also
  touched the writing box behind it and brought up the keyboard. With the
  menu open, TalkBack no longer reads the chat behind it.
- **Out of free memory, NIDO no longer suggests the model already in use.**
- **Android 7 and 8 can read photos.** "Explain this paper" and documents in
  pictures always failed on those versions.
- **Android 7 can pick a folder for the backup.** The list of folders came
  up empty; the phone's own storage is there from the start now.
- **Android 7 can receive NIDO from another phone.** It always failed there,
  saying the connection was cut.
- **Android 7.0 can download the models.** That version does not know the
  certificate GitHub now uses, so NIDO never got past its first steps.
- **Portuguese dates read right**: "na sexta-feira, 1º de janeiro", not "em
  sexta-feira, 1 de janeiro".
- **A question is not taken for an order.** "What does the blue key open?",
  "what time does the bank open?" or "how does water turn into ice?", asked in
  Spanish or Portuguese, ended in "I couldn't tell which action to take". They
  are now answered, with your documents in view.
- **Explain this paper finds a deadline split over two lines** ("return it
  before" / "January 8") and offers to remind you.
- **Two notes with the same name are numbered**, so you can say which one.
- **"What's my favorite color?" without having told it** says so. It used to
  recite the encyclopedia article on color.
- **Leaving your card, plan or go bag without saving asks first.** What you
  had just written was lost.
- **An English phone can start with what a Spanish or Portuguese NIDO gave
  it, hand to hand.** It did not tick the search model and went back to asking
  for a download, right where there is no internet.
- **"Explain in two sentences why the sky is blue" is answered at once.** With
  the length asked for up front, NIDO searched for "sentences" too and quoted
  the asthma guide.

### My people

- **"I'm OK" to several contacts at once.** Choose who, add a note if you
  like, see the whole message and send it. NIDO says what happened with
  each one: on its way, waiting because their phone isn't nearby, or not
  sent. It travels from NIDO to NIDO, so it doesn't reach someone far
  away; for that there is a button that opens Messages with the text
  written.
- **Your card**: allergies, medicines, conditions and who to call. Fill
  in only what you want. If you turn it on, the parts you choose show
  under Emergency even with NIDO locked. It is off until you turn it on.
- **Your family plan**: where to meet, who picks up whom and an
  out-of-town contact.
- **The go bag**: what you have ready and what expires, with a reminder
  two weeks before.
  It can start from the official list at ready.gov, with the water worked
  out for how many you are and what a baby, children or pets need.
- It is in the menu and under Emergency, in Spanish, English and
  Portuguese. All of it is kept encrypted on the phone and goes in your
  backup.
### Explain this paper

- **A letter, a bill or a notice you don't understand: take a photo.**
  NIDO reads it on the phone and tells you what it looks like, what they
  ask for, how much and by when. Every date and amount shows the line of
  the paper it comes from, so you can check it. It is in the "+" of the
  chat and in the menu, in Spanish, English and Portuguese.
- **It says when it isn't sure.** "03/04" can be March or April, so NIDO
  shows both. "Within 30 days" is worked out from the date of the letter
  and marked as worked out; if the letter has no date, or they are
  business days, NIDO says it can't work out the day. A blurry photo is
  not guessed at.
- **One tap sets the reminder**, a week before, the day before or that
  same day.
- **What matters is said in fixed, reviewed words, not by a model.** NIDO
  recognises the sentences these papers repeat: pay or leave, go to court,
  they may cut the service, you can appeal, and more than twenty others.
  Each one shows its line on the paper. Only a paper with none of them
  offers the model, and its whole answer is dropped if a number, a date or
  who pays whom doesn't match the paper.
- **Who to ask, from official pages.** For papers from the United States,
  and some from Mexico and Spain, NIDO shows the official phone or page,
  where it comes from and the day it was read. It needs no internet.
- **It warns of a likely scam** when a paper that claims to be from an
  office asks for gift cards, wire transfers or cryptocurrency.
- **The paper isn't kept.** The photo is deleted as soon as it is read and
  the text goes when you close the screen.
### Hand to hand

- **Give NIDO to a phone next to yours, without internet.** Your phone
  creates a Wi-Fi just for this. The other one points its camera, opens a
  page and downloads the app; with NIDO installed, it chooses which models
  and guides to take. It is in the menu, and in the first steps of a new
  NIDO as "Receive from another NIDO".
- **Every file is checked** against the signed catalog of the phone that
  receives it, as with a download. If the connection drops, it goes on from
  where it was.
- **Nothing of yours is passed on**: only the app and public files. When you
  leave the screen the Wi-Fi turns off.
- Some phones need internet to check who made an app before installing it.
  The page says so; the models and guides don't need it.

### NIDO at hand

- **Share photos and PDFs with NIDO** from any app. NIDO asks what you
  want: explain the paper, ask about the photo, or save it to your
  documents. Until now only text could be shared.
- **Select a text in any app and pick NIDO** in Android's menu, next to
  Copy. It explains it in plain words, sums it up or translates it. The
  text is written in the chat for you to review; nothing is sent on its
  own.
- **A widget for the home screen**: ask, talk, explain a paper and SOS.
  SOS opens the emergency screen even if NIDO is locked. The widget shows
  nothing of yours.
- **NIDO as the phone's assistant**, if you choose it in Android: press
  and hold the home or power button and it listens. NIDO doesn't see what
  is on your screen.
- The widget and the assistant are set up in Settings, under "NIDO at
  hand".

### Urgent help

- **A child is recognized by age.** "My 8 month old has a cough" now
  gets the danger signs for children first, like "my son has a cough".
  A cough that has lasted 3 months, or being 8 months pregnant, is not
  taken for a child.
- **Heart attack signs open their guide first.** "My left arm hurts and
  I feel nauseous" now always opens the chest pain and heart attack
  guide, whatever the search brings.
- **A sick dog or cat no longer gets advice for people.** No guide for
  people opens, and the answer no longer leans on articles about human
  illnesses. NIDO opens its first aid guide for dogs and cats.
- **"I have had a cough for 3 months" counts as something happening
  now.** NIDO says it has no guide for it, when to see a doctor and
  which signs cannot wait, instead of showing a guide that does not
  apply.

### Maps

- **The map that suits you best.** Where two maps overlap, NIDO now opens
  the one where you are farthest from the edge, so the nearest hospital is
  not left out in the neighboring map.
- **Maps by country.** With maps for more than one country, the list shows
  one section per country, and yours is already open.

### Cuba, inside the app and in the catalog

- **Guides about Cuba come inside NIDO now**, ready from the first
  start, in Spanish, English and Portuguese, and the signed catalog
  also offers the Cuba collections to download: the SALVORA Cuba
  guides and the Wikipedia articles about Cuba.
- **Essentials speaks the way families speak**: ten of its guides now
  address you the way people actually talk to each other, in the new
  edition of the pack that comes inside the app.
- **Extras for the mascot**: a first set of complements for NIDO's
  mascot joins the catalog as its own download.

### Safer, in the words people use

- **A strange smell at home with a headache is treated as possible
  gas or carbon monoxide.** "It smells odd in the kitchen and my head
  hurts" now brings the warning to get out and call for help, in
  Spanish, English and Portuguese, instead of an unrelated guide.
- **Turning purple while eating is choking.** "He turned purple while
  eating" now opens the choking guide first, in the three languages.
- **"Explain it in simple words" no longer searches for those
  words.** Asking for a plain-words explanation of why iron rusts
  used to bring an unrelated guide; the framing words are not part of
  the search any more, and a short, kind message you dictate is
  written as a message, not searched.

### Faster answers

- **The first word comes much sooner.** On an emulated tablet the
  first message used to take about a minute to start answering; now
  it starts in about ten seconds, and follow-ups in about the same.
  A button under Measurements, "Find the fastest way", tunes the
  chat on your own phone.

## 0.1.160-alpha - 2026-12-24

**NIDO answers in your language, closes less, and reads better on
every screen.** This version comes from running the app on emulated
Android tablets in Spanish, English and Portuguese, screen by screen,
and fixing what we found, including the small things. If something
doesn't work as described here, tell us and we will fix it:
<https://github.com/Nido007-cmyk/Nido/issues>.

### Your answers

- **Your language, also for creative requests.** When you write in
  Spanish or Portuguese, NIDO now tells the model to answer in your
  language. "Dame tres ideas para un día de lluvia" used to get an
  answer in English. "Suggest three games for…", "Sugiéreme tres
  juegos para…" and "Sugira três jogos para…" are now treated as
  creative requests and no longer search the guides.
- **A birthday message is written, not searched.** "Write a short
  birthday message for my sister" used to search the knowledge base
  and could show an unrelated guide instead of the message.
- **Quick answers stay quick with a length request.** "Why is the sky
  blue? Answer in two sentences." gets NIDO's written answer at once,
  cut to what you asked, instead of waiting minutes for the model.
  The same goes for "keep it short", "en dos frases", "sé breve",
  "em duas frases" and "seja breve".
- **Cleaner guides.** A line such as "**2. Choose a method:**" no
  longer shows its asterisks, and a section's heading no longer
  appears twice in a row when a long section is shown in parts.
- **A clearer note when there are no sources.** Under an answer that
  comes only from the model, the note now says so: "No sources on this
  phone cover this: the answer is from the model alone."

### Reminders

- **"Tell me what reminders I have" lists them**, as "show my
  reminders" did, in Spanish, English and Portuguese.
- **A reminder no longer keeps the final period** you typed at the end
  of the sentence.

### Stability

- **NIDO no longer closes during a long answer.** Android could close
  the app when the service that keeps an answer going was stopped and
  started again quickly. NIDO now only stops it when no newer request
  is waiting.
- **Measurements tell the truth.** A turn that the adaptive route
  couldn't answer, and the main model then answered, no longer shows as
  "Failed".

### New in the catalog

- **LFM3 1.7B for Brazilian Portuguese**: a light, quick model made for
  everyday questions in Portuguese (about 1.1 GB).

### The app

- **Settings in your language, with real names.** The agent's skills
  show as "Analyze data", "Plan my day", "Plan my week" and "Summarize
  a file", in the app's language, instead of internal names in Spanish.
- **One name for each thing.** The menu says "About NIDO", like the
  screen it opens. "Prompt ideas" has the same name in the menu and on
  its sheet, and the idea that plans your week is called "Plan my week".
- **Guide packs say how many guides they have in each language**, so
  Settings and the Library show the same number.
- **Labels written the same way.** In English and Portuguese, labels
  are written like sentences everywhere ("AI models", "My memory",
  "Resumo executivo"), and English uses "and" instead of "&". The voice
  card is called "Dictation and read-aloud", which is what it holds.
- **Small fixes**: "Choose files" shows an upload arrow, and the
  Appearance preview says "sin conexión" and "sem conexão" in Spanish
  and Portuguese.

## 0.1.159-alpha - 2026-12-24

**NIDO listens better, keeps more of what you saw, and helps more people
in a crisis.** This version comes from a full audit of the app, a pass
on an emulated Android tablet, and a few good ideas we learned from
another offline assistant and wrote our own way. If something doesn't
work as described here, tell us and we will fix it:
<https://github.com/Nido007-cmyk/Nido/issues>.

### Safety

- **More ways of saying it reach help.** Asking for a lethal dose or a
  method, saying an overdose was already taken, finding someone hanged,
  or saying a plan or a weapon in the first person now get the fixed
  crisis text and its guide, in Spanish, English and Portuguese. So do
  everyday ways of saying it, common misspellings, and "help", "SOS" or
  "911" on their own. A crisis about someone else is no longer lost when
  a photo is attached, and the encyclopedia no longer answers "what is
  suicide?" with methods.
- **A short phrase right after a crisis counts.** "I'm done" or "I
  already bought the rope" on their own are unclear. They now count as a
  crisis only when your message just before was one.
- **An overdose already taken is treated as an emergency**, and a threat
  to hurt someone else gets its own fixed text instead of going to the
  model.
- **Warning signs are never taken for small aches.** Left arm pain with
  a cold sweat, or the warning signs of stroke, hypothermia,
  dehydration and the children's danger signs, now keep their guides.
  The judge that checks answers against the guides now catches a
  sentence that turns a guide's advice around, such as honey for a baby
  under one.
- **With a child, the danger signs come first.** For a symptom with no
  guide of its own, NIDO shows what to look out for first, and only at
  the end suggests asking a pharmacist or pediatrician and booking a
  visit if it doesn't get better.
- **A sick dog or cat is not treated as a person.** "My dog is sick" no
  longer gets the human health text or a human guide.

### Your answers

- **Stopping an answer takes about half as long.** NIDO reads your
  question in smaller pieces, so Stop waits less, and the question is
  read just as fast.
- **"Open the full guide" is still there when you reopen a chat.** It
  used to disappear from older answers. Answers saved before this
  version don't get it back.
- **A creativity setting.** In "Assistant tone & response style",
  choose Precise, Balanced or Creative for chat answers. Answers from sources stay
  factual whatever you choose.
- **Rare words keep their passage.** A name that appears in only a few
  passages, like a place or a product, no longer loses them to more
  common words in your question.
- **"Explain in detail" is not a topic.** In Spanish and Portuguese,
  words like "explain", "describe" or "detail" are no longer searched
  for, as in English.
- **Read your saved documents.** In Your documents, "Read" shows a
  document's saved text right there.
- **Model descriptions in plain words.** The answer models say what
  each one is good for, without technical terms.

### Reminders and memory

- **"Remind me in 20 minutes" works as you'd expect.** A reminder with
  no task is called "Reminder" instead of keeping the whole sentence.
- **Dates are read right.** "Every day 5" is monthly on the 5th, a time or
  date that has already passed is pointed out instead of silently moving
  to next year, "remind me later to…" creates a reminder, and "every
  8 hours for 7 days" stops after 7 days.
- **"Forget my dog's name" finds the memory.** Deleting still asks you
  to confirm.

### Voice

- **Numbers, signs and units are read right**: phone numbers, decimals,
  ½, <, ≥, times, ratios and medical units such as mL and mg/dL, in the
  three languages. NIDO no longer reads its reasoning or web addresses
  aloud.
- **Conversation mode ends only when you mean it.** A stray "end" or
  "close" no longer ends it, and "End" while NIDO is thinking now stops
  the answer.

### Maps

- **Search finds the place you mean.** Searching "zoo" shows the zoo
  before a café called "Zoo Brew".
- **Routes reach the spot.** A car route to Tijuana airport no longer
  says there is no street nearby, and a route no longer ends a
  kilometre before the destination.
- **Directions keep going** when another map finishes downloading, and
  TalkBack reaches your position and the credits.
- **A compass in the chat.** Ask "which way is north?" and NIDO reads
  the phone's compass once and tells you.

### The app

- **You can hide the mascot.** Settings › Your mascot › "Hide NIDO".
  It is off until you turn it on.
- **The new NIDO icon** on the home screen, in Android's themed icons,
  on Android 7 and in About.
- **"Licence and sources" for each pack.** Under each installed
  knowledge pack, see its licence, who to credit, where it comes from
  and when it was built, read from the pack itself.
- **Settings search finds every switch**, the document picker accepts
  .html, .xml, .log, .tsv and .md, and "call Ana" asks which contact
  you mean when the name only partly matches.
- **Safer keys, restores and deletes.** Rotating the encryption key,
  restoring and "Delete everything" no longer lose data or stop half
  way, and large downloads can resume on a nearly full phone.

## 0.1.158-alpha - 2026-12-23

**NIDO has a new look, and it is yours to dress.** This version is about
how NIDO looks and feels: a new character, a home screen that fits, a
simpler place to write, clearer Emergency and Library screens, and a map
that crosses the border. We went through it on an emulated Android tablet
and at phone size. If something looks wrong on your phone, tell us and we
will fix it: <https://github.com/Nido007-cmyk/Nido/issues>.

### Your mascot

- **NIDO is now a small 3D character.** It breathes, blinks, looks around,
  waves, hops when you touch it, and falls asleep if nobody writes. If
  your phone removes animations, or a screen reader is on, it stays still.
- **You choose what it wears.** In "Dress me", on the home screen, or in
  Settings, "Your mascot". There are 13 ready-made outfits, or you go
  piece by piece: 30 garments, 18 hats, 11 things to carry, 11 faces, 6
  kinds of leaves, glasses or a neck warmer, and 5 colors each for its
  light, its eyes and its wool.
- All of it comes inside the app. Nothing is downloaded and no account is
  needed.

### The app

- **The home screen fits on one screen.** NIDO greets you, and four short
  buttons show you where to start. The line about privacy was written
  three times; now it is only where you write.
- **Writing takes one line.** The three buttons that sat above the text
  box now live in its "+": add a photo, deep research and the tone. What
  you turn on stays visible. While the box is empty, the round button
  starts a voice conversation; as soon as you write, it sends.
- **A phone without a screen lock is told so.** NIDO used to open with
  "NIDO locked" and "Continue without gate", when nothing was locked. It
  now says the phone has no PIN, pattern or fingerprint, that your data
  stays encrypted, and the button opens NIDO. You only see it once.
- **Settings is easier to read.** Your mascot comes first, and each group is
  one card with its sections inside, instead of twenty loose cards.
  Everything is where it was, and the search box still finds it. The name of
  the dark theme could hardly be read on its own background; now it can.
- **The ideas to ask are all in sight.** They came one by one, with five
  buttons. Now it is a list: tap one and it is ready to send.
- **NIDO follows your phone's light or dark theme when you come back.** If
  you left with the Back button and the phone went dark in the meantime,
  NIDO opened in the light theme and stayed there.
- **Small phones and large text.** No word is cut in half to fit its
  button, the text box keeps its one line, and the five tabs of the NIDO
  screen fit side by side.
- **You can change your phone's display size with NIDO open.** Until now, some
  buttons and titles lost their last letters until you closed the app: "SOS"
  read "SO". Now every text is measured again.
- **"Based on these sources" lists the ones it used.** Under an answer, NIDO
  also listed guides it had only looked at: after a question about rainbows,
  one about grief. Now you see the ones the answer comes from.
- **The chat stays where you are reading.** From the second long answer on,
  NIDO left you at the end of the one before, with the new one below, out of
  sight. And when you came back to the chat from another tab, it was at its
  first message. Now you read each answer from its start, and you come back
  to where you were.
- **Less work in the background.** In a long chat, NIDO went over the whole
  conversation again after every answer. Now it reads each message once, and
  only after 15 quiet seconds, so the phone works less. "New chat" and opening
  another chat no longer wait for it.
- **A tap stays inside the button.** On a round button or a card, the touch
  showed four grey corners outside its shape. Now it follows the shape.
- **Nothing covers what you read.** The button that takes you to the end of
  the chat floated over the text: in the choking guide it could hide the
  "not" of "Do not hit their back". It now sits under NIDO's picture, where
  there are no words.

### Emergency

- **Calling comes first.** The whole top of the screen used to be red, and
  the call button was a white card inside it. Now the only solid red is the
  button that calls. Right below: what is happening, with the six guides at
  one tap, and one line to describe it. On most phones all of that fits
  without scrolling.
- **A guide no longer waits.** From the seventh question on in the same chat,
  NIDO kept working in the background after each answer to summarize the
  conversation, and what you asked next waited for it, first aid too. On our
  emulated tablet, a guide stayed in the text box for more than a minute.
  Now a guide you tap shows up at once. If NIDO is still busy with another
  answer after two seconds, the guide opens on its own.
- **A guide opens at its first step.** From the Emergency tab, tapping
  "Choking" left you at the end of the guide, with the first steps above,
  out of sight. Now you read it from the top, also when it is the second or
  tenth one you open. The card above it that repeated its first lines is
  gone, so the steps start right away. And if you open that chat another
  day, the guide keeps its headings; it came back as one long block.
- "Go to the Library", when your country's numbers are missing, now goes to
  the downloads. It opened the guide reader, where nothing is downloaded.

### Library

- **It starts with the guides.** The tab opened on a card about the search
  model and a list of downloads, and reading a guide was a line at the
  bottom. Now you search a guide by its name or its topic, or go in by
  collection: first aid, children, no power or water, travel and more.
- **Downloads have their own tab**, with what is missing first and what is
  already on the phone below.

### Maps

- **The San Diego map now reaches Tijuana.** One map, San Diego–Tijuana,
  covers both sides of the border, from Escondido to Playas de Tijuana and
  Tecate, with its streets, its places and walking or driving routes, all
  without internet. If you had the San Diego map, NIDO offers the update
  (612 MB).
- **Search for "hospital" and the nearest one comes first.** The search box of
  the map put first any name that began the same way: in Tijuana, a park called
  Hospitality Point, 20 miles away, came before the hospital half a mile away.
  Now, if you write a kind of place, NIDO lists those, nearest first. It also
  understands everyday words for them, like "gas station" or "restroom".
- A long trip is told in hours: "6 hr 26 min" instead of "386 min", on the
  map and in the chat.

## 0.1.157-alpha - 2026-12-23

**If you use reminders, please update.** From 0.1.99 to 0.1.156 they did
not ring at their time on any phone. After updating, open NIDO once and
everything you had pending is set again.

**If you have a backup, keep it.** Until now, no version could restore the
file NIDO shares as a backup: it said the file was not valid, although it
was complete. This version restores it, on the same phone or on another
one with its key.

We installed NIDO on emulated Android tablets and used it the way a
person would, in Spanish, English and Portuguese. Most of what we fixed
only shows with a real Android underneath, which is why our tests had
missed it.

### Emergencies

- **The Emergency buttons answer in your language, at the first tap.** In
  Spanish and Portuguese, choking, burns, CPR and bleeding opened the
  English guide. That had been so since 0.1.110. In every language, you
  also had to tap send.
- **First aid finds its guide.** Of 1,261 first-aid questions in the
  three languages, 136 got no guide in 0.1.156. Now it is 2, and NIDO
  has a fixed answer for both. NIDO in English searches with a model of
  its own: there, 4 of 343 are left without one.
- **An emergency said in a few words opens its guide.** We measured 74
  emergencies in the three languages, said the way people say them ("my
  dad is unconscious"). Not counting electric shock, which has a fixed
  answer, in 0.1.156 130 of 219 opened no guide, even with the guides
  downloaded, and 31 opened one that fit worse. In Spanish, a baby
  turning blue got the fever guide. Now each opens its own, and one word
  is enough: "choking", "stroke", "earthquake".
- **In English, an emergency was saved as someone's name.** "My son is
  choking" was answered "Done, I'll remember Choking (son)", because since
  0.1.20 any word after "my son is" was taken for a name. In the three
  languages, "remember that my son is allergic to nuts" now saves that,
  not a person called "Is Allergic".
- **A backache no longer opens a guide about something else.** NIDO has
  no guide for everyday aches, a cough or heartburn. It showed the one
  that looked closest: for a toothache, the mental health guide. Now it
  says so at once, and shows the warning signs that mean you should not
  wait. Chest pain, or a headache with blurred vision, still goes
  straight to its guide.
- **What to do about a gas leak or an electric shock**, written from
  official sources and shown without the model, with the emergency
  number of the country you chose. "It smells like gas at home" used to
  open the carbon monoxide guide, which says it has no smell.
- **Crisis support recognizes more ways of saying it**, the same ones in
  the three languages. "I hurt myself playing soccer" no longer gets it.
- **Emergency opens from the lock screen**, without your PIN: the numbers
  for your country and the guides NIDO signs. What you imported stays
  behind the lock.
- **The first-aid guides that come inside the app are installed.** Since
  0.1.95 that copy failed on every phone. Until you downloaded the packs
  yourself, Emergency only knew the numbers of 8 countries, the library
  was empty and the chat answered without the guides. Now all nine
  collections come inside the app.
- **Each guide in one language, from its first step.** Four guides came
  out in two languages at once, and a long answer was shown by its end.
- **The source of each emergency number, in your language**, with the day
  it was checked. It came out in Spanish for everyone.

### Security

- **The first connection is post-quantum too.** Your pairing code now
  carries the fingerprint of an ML-DSA-65 key, and every connection has
  to prove it. Someone who one day breaks today's signatures could not
  pose as your contact, not even the first time. If the proof does not
  match, NIDO does not connect and tells you. Contacts you already have
  keep working; scan each other's code again to add it.
- **What you write to NIDO no longer reaches Android's system log.** The
  engine that runs the models wrote there every text it read, your
  questions and your documents included, as numbers that the model's
  public vocabulary turns back into words. Other apps cannot read that
  log, but a computer connected in developer mode can, and so can
  whoever receives a bug report from your phone. On Android 11 and later
  those lines are dropped before they are written. One of our security
  documents said this did not happen. It was wrong and is corrected.
- **A key press can no longer accept a permission by accident.** With a
  keyboard connected, the space of whoever was typing could press the
  button of a question that had just appeared. On Android 11 and
  earlier, another app could also cover that question and let your tap
  through.

### Added

- **Everyday questions, answered at once.** Dates and holidays, the time
  in other cities, sums, tips, discounts, conversions, the sun and the
  moon, capitals, your lists and a stopwatch no longer wait for the
  model. "I'm hungry" or "I'm cold" get a short, useful answer too. What
  only the internet knows, such as the weather or a price, NIDO says so
  instead of guessing.
- **NIDO can use the phone when you say so.** It opens an app, the
  camera, the clock's alarms or a settings screen, sets an alarm, and
  handles the flashlight, the volume and the music. That is the whole
  list. The model cannot do any of it on its own, one switch in Settings
  turns it off, and sending, saving or deleting anything outside NIDO
  still asks first.
- **NIDO's own encyclopedia.** 3,806 topics in Spanish, 3,855 in English
  and 3,717 in Portuguese, chosen by what people ask. It comes inside the
  app, ready to search, and replaces 858 articles, a third of them picked
  at random and in English. "What is inflation?" answers at once, and a
  misspelled name finds its article. When the library has nothing on a
  name, NIDO says which one instead of inventing.
- **Set up over USB, with no internet on the phone.** A computer
  downloads the models, packs and maps you pick and sends them over the
  cable. NIDO only takes what is in its signed catalog and checks every
  file again. The guide has a lesson for it.
- **Snooze.** A reminder now has two buttons: snooze 10 minutes, and done.
  You can also say "move the water reminder to 11".
- **Search the map for a place by its name.** Maps built from now on
  carry their parks, beaches, museums, hospitals, border crossings and
  shops by name. The two maps available today do not have that list;
  their new editions will.

### Fixed

- **Reminders ring at their time.** Since 0.1.99 the text of each
  reminder is stored encrypted, and Android rejected the way we did it.
  The reminder was never saved, so when its time came there was nothing
  to show. This affected reminders, timers, birthdays, scheduled tasks
  and the daily summary. A reminder whose time passes while the phone is
  off now shows when you turn it on. Android can also hold a
  notification for up to an hour to save battery: the first time you
  create a reminder, NIDO offers to let it ring at the exact time.
- **Many questions in English were read as Portuguese.** "What do I do
  if" has a word that is also Portuguese. NIDO then looked for texts in
  that language first, and could read the answer aloud with its voice. Of
  343 first-aid questions in English, 95 were read that way. Now none is.
- **What you saved is found without question marks.** "Where do I live"
  or "who is my sister" only looked in your memory if you typed the
  question mark. Without it, the model answered.
- **Saving someone as family** ("save Ana as my sister"), a phrase the
  guide teaches, went to the model and answered with someone else.
- **Adding an event with no calendar on the phone said "Done"** and saved
  nothing.
- **Getting started takes minutes, not hours.** NIDO prepared its
  built-in articles for search on the phone before answering anything.
  They now come ready inside the app.
- **Long texts could be searched with another text's data.** The search
  models read a limited amount at a time. When a text did not fit, the
  engine returned the result of the previous one without saying so. It
  affected the long passages of your own documents and very long
  questions. NIDO now trims what does not fit, and repairs what was
  already stored by itself.
- **Coming back to NIDO on the first day showed the setup again**, with
  the models already downloaded.
- **NIDO locked itself when you answered a permission or picked a file**,
  and what you had chosen was lost.
- **Something you had shared with NIDO could come back** into the box when
  you reopened the app.
- **The list of packs to share showed each one twice**, and one of the two
  failed.
- **You can import .csv files.** NIDO said so, but Android showed them
  grayed out.
- **Backups can be restored.** Each one carries a fingerprint of your key.
  It came out empty, and restoring asked for it. NIDO now writes it, and
  accepts the backups already made without it. The buttons also show when
  they are working: checking a large backup takes a while. When it is
  done, NIDO restarts from the message itself.
- **NIDO no longer shuts down halfway through a restore, or when you change
  the encryption key.** When it closed the database of your documents, a
  library freed the same memory twice and Android stopped the app. Your
  data stayed as it was, but nothing was restored or changed.
- **Erasing everything finishes, and you can see it.** It erased your data
  and left the question on the screen, as if nothing had happened, until
  you closed NIDO and opened it again. The panic button had the same fault.
- **Saving a backup to a folder works again.** In 0.1.155 and 0.1.156 it
  ended in "The backup could not be saved". The button also opens a folder
  where Android lets you save, and creating a backup says that the file is
  still inside NIDO. Hardware protection asks for a saved backup from the
  last 30 days, so it may not have let you turn it on either.
- **The guide's directions lead where they say.** Some pointed to sections
  of Settings that had moved.
- **Searching in Settings finds what is there.** "Export memory",
  "dictation" or "dark mode" answered that no setting matched.
- **On Android 15, the last word of some buttons and titles was missing.**
- **The suggestions no longer cover your last answer** when you reopen
  NIDO.
- **Reading aloud a very long number** no longer stops the screen for a
  moment.

### Dictation

- **It listens in NIDO's language.** It used the phone's, so with the
  phone in English and NIDO in Spanish your words came out as English.
- **It gets more words right, with the same model.** Measured on a
  computer, with 40 phrases per language, each said to NIDO by three
  synthetic voices, the words written wrong fell from 27 to 19 in every
  hundred in Spanish, from 36 to 27 in Portuguese and from 6 to 3 in
  English.
- **A larger dictation model, if you want it.** 190 MB, in Settings,
  under Voice, for phones with 6 GB of memory or more. Inside the app,
  with 80 recordings per language, it made about half as many mistakes in
  Spanish and Portuguese. In English it is not worth it for short
  phrases: with people reading aloud, the words written wrong fell from 8
  to 6 in every hundred, but with phrases said to NIDO they went from 2
  to 4. It takes longer to write what you said, and NIDO never downloads
  it on its own.
- **It says what it is doing, and you can stop it.** It could keep
  transcribing without end, and the microphone stayed open if you left
  the chat while talking. When it fails, it now says why.

### Changed

- **A calmer, more even look.** One dialog of NIDO's own for every
  question, with a button that says what will happen; one header on every
  screen; lighter buttons under each answer; and a switch whose whole row
  responds.
- **Guides read better.** Headings, search inside the guide, and a button
  to listen to it.
- Hours, decimals and distances follow your phone: 12 or 24 hours, comma
  or point, miles or kilometers.
- Packs, maps, voices and themes are named in your language, and the
  library shows the guides in your language first.
- Importing a document no longer asks you to name it.
- Every section and quick guide has its own icon, and reminders carry
  NIDO's.

## 0.1.156-alpha - 2026-12-21

This version replaces 0.1.155, which could freeze for minutes after
adding a map and then open to a white screen. If you have 0.1.155,
please update before using maps.

It also makes the map and the chat lighter, and adds a way to meet
someone at the same place.

### Fixed

- **The app froze after adding a map.** To check that a map is the one
  NIDO signed, the app read the whole file (398 MB for San Diego) on the
  same thread that moves the screen. The check ran for minutes with the
  app stuck, and opening it again showed a white screen until it was
  force-stopped. The same check runs on one installed file three minutes
  after opening NIDO with the phone charging, and with a large model it
  froze there too. Maps, models and backups are now checked in native
  code on a separate thread.
- **Routes that existed and NIDO said did not.** A search that took more
  than a quarter of a second gave up and answered "no route", which on a
  phone meant most long trips. It now runs to the end, off the screen's
  thread. It also considers several streets around you and around the
  destination, not only the nearest one, and finds you in the middle of a
  long straight road.
- **Moving the map stuttered.** Every move of the finger laid out all the
  tiles and every piece of the route again, and every tremble of the
  compass redrew the whole screen. Now only what changes is redrawn.
- **The chat redrew itself whole with every word** NIDO wrote, and with
  every key you pressed: all the messages, the menu and the text box. Now
  only the line being written is.
- **Memory readings that slowed everything down.** NIDO read its own
  memory use one byte at a time, every two seconds for as long as it was
  open and more often while answering. It now reads it in one go, and
  only when something needs it.
- **Low memory on Android 14 and later.** Android stopped telling the app
  in use that memory is running out, so on newer phones NIDO did not
  unload its models when it should. It now asks.

### Changed

- **Where do you want to go?** Going somewhere starts at the top of the
  map screen: type a place or a street, or tap a kind of place and see
  the nearest ones. You can also tap the map itself; under it you see
  what you touched and **Go here**.
- **Meet at the same place.** Tap a point on the map, or use the one you
  are going to, and **Share** it with a contact over NIDO, encrypted and
  with no internet. If they have that map, a button in the message opens
  the point there and their phone works out its own route. Your location
  is not sent, unless you choose **Send my location**: that sends where
  you are at that moment, with the time, once. A phone with an older
  version shows the text and the coordinates, without the button.
- **See a route without being there.** If you are outside the open map,
  or the GPS has not found you yet, tap a starting point and NIDO shows
  the route from there. **See the steps** lists every turn.
- **Storage as Android counts it.** NIDO shows the phone's full size and
  free space, the same figures as in Android's settings.

## 0.1.155-alpha - 2026-12-21

Two full audits in one day: first of what every feature does, then
an attack on the app itself. This version fixes what both found and
adds a new way to navigate, a second map and maps that pass from
phone to phone.

### Security

- **A paired contact can no longer fill your phone.** The storage
  limit counted only the text of chat messages. Task requests,
  oversized message ids and empty messages went around it.
- **Blocked means blocked.** A blocked contact could still reach
  you with proposals, pack offers, timer changes and carried
  messages. All of those doors are closed now.
- **Nobody nearby can switch off the quantum protection.** Dropping
  a single message in the air made a conversation continue without
  ML-KEM after five seconds, with only a warning. Now nothing with
  content is sent that way: your messages wait and NIDO connects
  again.
- **Each connection now vouches for the next one.** Every protected
  connection leaves a secret key on both phones, and the next one
  checks it. Someone who one day breaks today's signatures could
  sign as your contact, but would not have that key, and NIDO
  would tell you. A formal model proves it against an attacker
  who has already broken all the classic cryptography. It does not
  cover the first connection with a contact.
- **Texts that froze the app.** A tool looked for inputs that make
  the app's 1,686 text patterns explode, and a few could freeze
  NIDO for good. Hands-free mode could also hang on a long noise.
  The ones it found are fixed.

### Maps

- **A second map: San Diego.** It joins Tucson in the catalog.
- **A new navigation view.** The next turn on top, the map in the
  middle and the trip below, with nothing covering anything. North
  stays up by default, and the map can turn with you if you prefer.
  The screen stays on while NIDO guides you.
- **Pass a map to another phone without internet.** Maps and large
  packs now travel between two NIDO phones, and if the connection
  drops they continue where they left off. Over Bluetooth a map
  can take an hour or more; that is an estimate. Both phones need
  this version.
- **Add a map from a file**, signed by NIDO, which can also update
  the one you have. The map has a complete legend, and a missing
  tile says so instead of looking like empty land.

### Help in an emergency

- **Crisis help understands more everyday ways of saying it** in
  Spanish, English and Portuguese, uses the region you chose for
  the crisis line, and raises fewer false alarms.
- **Carbon monoxide:** symptoms near a lit stove or heater now get
  the fixed warning.
- **A copied guide with one piece changed is not served.** Above
  for below, before for after, adults for children: NIDO now shows
  the guide's own sentence.

### Your data

- **Restoring a backup never costs you your current data.** A full
  disk halfway through could lose them. What NIDO shares can now be
  restored from the screen, documents included, and backups over
  100 MB can be restored.
- **Long chats say it.** NIDO warns before a conversation gets too
  long and tells you if older messages were removed.
- **Importing your memory is all or nothing**, and a message that
  arrives during the import is kept.

### The assistant

- **What it says is what it did.** NIDO no longer claims it saved a
  reminder it did not save. "At 8 and at 20", "Mondays and
  Wednesdays" and "for 7 days" create exactly those reminders.
- **Ask NIDO how to use NIDO.** "How do I make a backup?" is
  answered by the built-in guide, which you can now search.
- **Messages written just after reconnecting** arrive at once
  instead of waiting 30 seconds.

## 0.1.154-alpha - 2026-12-20

Four crash fixes found by reading the 0.1.153 changes together, a
security hardening pass, and a new check that reads these notes
before any release can go out.

- **Deleting a model frees its space.** If you deleted a model
  while its download was paused, the space the download had
  reserved kept counting for the rest of the session, and a
  download that did fit could be refused as if there were no room.
  Deleting the model now releases its reservation with it.
- **A check can no longer bring back a deleted model.** The
  periodic check that re-verifies a model's checksum could, if the
  model was deleted while it was being read, write the "installed"
  record back for a model that no longer exists, and a fresh
  download started in that moment could have its own record
  overwritten by the old one. A failed read now leaves deleted
  models deleted.
- **A key change cut short puts things back.** If changing the
  encryption key failed halfway, the databases already changed
  stayed on the new key while the app kept the old one, and they
  would not open until the app restarted. They now return to the
  old key right away, so everything opens with the key the app
  holds.
- **Dictation survives the startup cleanup.** When the app opens
  it removes the audio of old dictations. If you started dictating
  in those first seconds, the cleanup could delete the recording
  in progress. It now skips any dictation still being recorded.
- **Security hardening.** The conformance test harness no longer
  runs the program under test through a shell, the
  reproducible-build workflow takes the release tag from an
  environment variable instead of placing it inside the command,
  and changing the encryption key now checks the old key's format
  before using it, the same check a backup restore already made.
- **These notes are checked by code now.** The CI composes the
  release notes exactly as the publishing flow will and fails if
  they carry an unfinished marker, and the publishing flow repeats
  the same check just before a release goes out.

## 0.1.153-alpha - 2026-12-20

The rest of the 19 December audit, fixed across downloads, the map,
backups and keys, reminders, the voice and the chat, plus crisis help
that knows more forms of the words.

- **Crisis help knows more forms.** A dictionary of verb forms in
  Spanish, English and Portuguese ("me mataré", "me mataría", "vou me
  matar", "I'm going to end it") and, in Portuguese, worry about
  someone else ("minha irmã se cortava"). Saying you never thought of
  it ("nunca pensé en matarme") no longer raises the alarm, unless what
  follows says that today you do.
- **Downloads that keep what they have.** A resume answered with an
  error (404, 503) keeps the part already downloaded. A failure at the
  last step is rolled back cleanly. Deleting a model stops its download
  first. Two downloads at once each count the other's space. Retry only
  says it continues when it really can.
- **A steadier map.** Searching long text no longer freezes the screen,
  and "nothing with that name" only shows after a real search. A route
  that cannot exist gives up in time. Guidance with an old position
  says so and stops announcing turns. Delete is hidden while a map
  downloads.
- **Safer backups and keys.** While a backup is restored, nothing else
  can open the databases, and the safety copies are taken from closed
  databases. A restore cut short is detected and undone at the next
  start. Restoring cancels the old reminders. Changing the key closes
  the databases first and asks to unlock only once. The lock screen
  has a way out when its key is missing or damaged.
- **Reminders on time.** A daily reminder keeps its time after a time
  zone change. One-time reminders come back after a restart. An
  impossible date ("29 de febrero de 2027") or a date already past is
  said instead of being created on another day.
- **The voice.** A reply that mixes languages is read paragraph by
  paragraph, each in its own language. Conversation mode no longer
  listens while another reading plays, and "para" or "sal" alone no
  longer end it. Large numbers with thousands and decimals ("1.234,56",
  "2.500,5 mg") are read right. A text the NIDO voice cannot read now
  says so. Dictation without microphone permission offers the
  Settings.
- **The chat.** A message of only invisible characters is not sent. If
  saving a message fails, your text comes back to the box. Titles no
  longer cut an emoji in half. Contacts put the exact name first, and
  a contact with no name shows "(no name)" in your language. "What can
  you do?" now names the map, conversation mode and the NIDO voice.
- **Sharing packs.** The decision screen shows the catalog name, an
  accepted transfer expires when it goes quiet, and a pack is only
  served as current after its bytes are checked.

## 0.1.152-alpha - 2026-12-20

Crisis help understands far more ways people say they are at risk, and
the fixes from the 19 December audit that make downloads and restores
safer.

- **Crisis help that understands more.** In Spanish, English and
  Portuguese, NIDO now recognises a decision announced ("ya tomé la
  decisión de matarme"), a method named (a bridge, a train, a gun,
  pills, drowning), preparation ("I wrote my suicide note"), chat
  spelling ("kiero morir") and phrases where the help used to stay
  silent ("nunca había pensado en suicidarme hasta ahora", "me preguntó
  si quiero morirme y le dije que sí"). When you worry about someone
  else ("mi hermano se va a matar", "my brother is going to kill
  himself"), NIDO now treats it as a crisis and answers with the
  crisis help, with your region's crisis line when an installed pack
  has it. Everyday sayings no longer raise the alarm ("me voy a
  matar trabajando", "voy a colgar mi mochila", "¿qué es el
  suicidio?"). Every change is now checked against a list of more than
  13,000 phrases. It still works with words only, on the phone, the
  same on every phone.
- **Large models install.** Models over 2 GB (Gemma 4 E2B) were
  rejected as damaged after the download finished. They are now
  checked correctly, and "Checking the file" shows its progress and
  can be cancelled.
- **Downloads that recover.** After a stalled download, Retry no longer
  pauses again every minute. If the connection drops, what was already
  downloaded is kept and Retry continues from there.
- **Safer restores.** Restoring a backup now replaces the knowledge
  library cleanly. Restoring a backup made on another phone opens the
  NIDO messages recovery screen instead of failing silently, and
  "Restore with key" now says first that your NIDO contacts will need
  pairing again.
- **Changing the encryption key is safer.** If a key change is cut
  short, NIDO no longer deletes the only copy of the new key: it keeps
  it, so the next start can still recover your data.
- **Ready sooner.** The chat opens without waiting for the search
  engine, and emergency and crisis answers never wait.
- **The NIDO voice reads doses right** ("0,500 mg" is "cero coma cinco
  miligramos"), and with TalkBack a contact row says the name and the
  status.
- **Copied coordinates stay private.** Copying your position on the
  map, or a phrase from the list of requests NIDO did not understand,
  marks it as sensitive and clears it from the clipboard after 60
  seconds, like the backup key.

## 0.1.151-alpha - 2026-12-17

The map becomes a full offline map: street names, places near you,
search and routes on foot or by car, worked out on the phone. Plus the
fixes found by using 0.1.150 on a tablet.

- **A new map of Tucson** (OpenStreetMap data of 2026-12-16, about
  266 MB). Street names run along each street, with road numbers in
  shields (I-10, AZ-77) and small arrows on one-way streets. Areas have
  soft colours: neighbourhoods, shops, industry, schools, hospital
  grounds and desert. Parks and lakes show their names. It has 789 help
  points, each with its own symbol and its name: hospitals, clinics,
  pharmacies, defibrillators, police, fire stations, drinking water,
  toilets, fuel stations and supermarkets. A legend under the map says
  what each symbol is.
- **Places near you.** The nearest of each kind, with its distance and
  direction. Go marks it on the map.
- **Routes on foot or by car, offline.** NIDO finds the fastest route
  along the streets, keeping to one-way streets when driving, draws it
  on the map and gives step by step directions with the street names
  ("In 120 m, turn right onto Speedway Blvd"), plus the time and
  distance left. If you leave the route, it works out a new one. It can
  say each step aloud. There is no traffic information. Your position,
  the place you are going to and the route stay on the phone, in memory
  while the guidance is on: nothing is sent or saved.
- **Search the map, offline.** Find a help point by its name or its kind
  ("hospital", "water") or a street by its name. Press and hold a spot
  on the map to go there.
- **If you downloaded Tucson with 0.1.150**, that map keeps working
  offline. The map screen says there is a new version and offers to
  update it when you have a connection.
- **Downloads keep going when you switch apps.** While a model, a pack
  or a map downloads, a notification says "Downloading in NIDO", and the
  download continues if you leave the app.
- **Read aloud in the language of the text.** An answer in Spanish is
  read with the Spanish voice even if the app is in English. If the
  NIDO voice is installed and the system voice reads instead, NIDO says
  why, once: not enough free memory, two failures in a row, it could not
  open, or there is no NIDO voice for that language.
- **More about your device** in Usage and performance: the device, its
  chip, the Android version, the architecture, free and total storage,
  and the graphics or AI accelerators the engine sees, with whether NIDO
  uses them. The processor line now counts every core of the chip, also
  the ones Android has switched off to save battery.

Fixes:

- The compass rose letters no longer pile up in the middle with large
  text.
- The country in the Emergency header no longer reads "the United ..."
  cut short.
- Source names under an answer wrap instead of being cut.
- The RAM and storage figures at the bottom of the menu are never cut
  with large text.
- Catalog descriptions show in the app's language and without an
  approximate size next to the exact one; the setup's level names are
  translated.
- A NIDO messages contact shows the name on top, the key on its own line
  and the buttons grouped below.
- If Android no longer shows its location dialog, NIDO explains what to
  turn on in Settings and opens Settings only when you tap the button,
  instead of jumping there without warning.

## 0.1.150-alpha - 2026-12-16

Three new things you can do without a network, and a new model for
mid-range phones.

- **A natural reading voice, on the phone.** Read aloud can use Kokoro,
  a neural voice that runs on the phone. You download it once in
  Settings › Voice: the model (about 177 MB) plus the voice for your
  language (about half a megabyte each; Spanish, English and Brazilian
  Portuguese). The text never leaves the phone. If Kokoro doesn't fit in
  the memory free at that moment, the system voice reads instead. If
  Kokoro fails, the system voice also takes over: it reads the whole
  answer if nothing had played yet, and otherwise picks up from the
  first sentence that didn't play in full.
- **Conversation mode: talk to NIDO without touching the screen.** Tap
  Conversation in the chat. NIDO listens, stops recording when you
  finish speaking, answers out loud and listens again. It never listens
  while it speaks. It ends when you tap End, say "stop" ("terminar",
  "parar"), stay silent twice in a row, leave the chat or the app, or
  when an answer needs a tap. It asks for the microphone before it
  starts, and whatever you were typing is kept.
- **Map and compass, offline.** A new screen in the menu shows your
  position from the phone's GPS (satellites only, no network location),
  its accuracy and altitude, and a compass with true north. Your
  position stays in memory while the screen is open: it is not sent,
  saved or logged. The first downloadable map is Tucson, Arizona
  (OpenStreetMap data of 2026-12-15, drawn by NIDO, zooms 10 to 16,
  about 237 MB); like every map, it is checked against the signed
  catalog before it opens. The compass follows the screen when a tablet
  turns it sideways, and the map works with TalkBack.
- **Gemma 4 E2B in the catalog.** Google's smaller on-device model, for
  mid-range phones (6 GB of RAM or more), at about 2.8 GB.

Fixes found by using each new feature as a person would, and by a
separate read-only audit:

- Ending conversation mode while it was still starting to listen no
  longer leaves a recording running; the audio is deleted.
- A denied microphone permission is announced as such, not as "I can't
  hear you".
- Deleting a downloaded map asks first, and "Delete all data" now also
  removes downloaded maps.

## 0.1.149-alpha - 2026-12-15

Fixes from a screen-by-screen audit of the whole interface, looking for
the same kind of problem the tablet found in 0.1.147: rows that squeeze
or push their text off screen, and internal names shown instead of
words. Each fix has a check that keeps it from coming back.

- The buttons under an answer (Helpful, Reported, Stop, reasoning and
  Copy) move to a second line when they don't fit. Before, Copy could
  end up off the edge of the screen.
- The deep research banner, the privacy note under the message box and
  the notices on a stopped or cut-short answer wrap instead of being
  cut off. The status line in the chat header uses two lines when it
  needs them.
- The compatibility note on catalog cards, and notes next to an icon in
  Settings, Models, Usage, Evaluation and setup, wrap instead of
  running off the card.
- The Counter-propose button in a negotiation is no longer broken in
  the middle of the word. The Memory tabs wrap, Library's segments use
  two lines, and the Emergency tab label shrinks to fit with large text.
- Telemetry and Evaluation show task types and model state in your
  language ("Summary", "Already loaded") instead of internal values
  such as "summarize" or "resident".
- Agent permissions and their history name each tool in your language
  and say what it does, instead of showing its internal name and a
  description only in Spanish.

A second audit, of everything else: what each feature does, errors,
accessibility, languages, speed, security and privacy, compared line by
line with NIDO for PC. Each fix has a test that failed before it.

- Typing "I have an emergency" in the chat now gives the fixed safe
  text with the emergency number for the region you chose, instead of
  an answer from the model. Carbon monoxide symptoms next to "water
  heaters" or "boilers" in the plural also get the carbon monoxide
  answer.
- Searching your notes stays fast with accents in Spanish and
  Portuguese (under 60 ms in the worst measured case, down from 93).
- Overdue scheduled tasks now load the model and run, and Stop cuts
  them. Each daily summary carries its own date. A monthly reminder on
  the 29th, 30th or 31st skips months without that day. Undo only
  removes what was just created. Notices hide their text on the lock
  screen.
- A daily reminder keeps its clock time across the change to summer
  time instead of moving an hour for good.
- Discarding a half-finished download no longer restarts it. Read
  aloud reads the whole answer, not just the first 2000 characters.
  Dictation without a network waits 8 seconds for the text before
  giving up. If a needed model is found damaged while the chat is open,
  the app goes back to the model setup.
- A shared pack larger than about 150 KB can now be received, and each
  piece is checked in full. Copies that Android's file picker leaves
  behind are deleted. A memory file that is too large is refused before
  it is read. The list of people you revoked is stored encrypted. The
  app locks if you spent more than 5 minutes away while a picker or a
  permission prompt was open. The "key copied" text says when the
  clipboard is really cleared.
- The text size you pick inside NIDO now applies to every screen.
  Screen readers hear when an answer is ready, the note next to each
  emergency number, and the names of actions that used to need a long
  press. More buttons reach 48 points, screen titles are headings, and
  Back closes two dialogs in Negotiations.
- Texts about Wi-Fi, Bluetooth and negotiations appear in your
  language and change with it, numbers use your language's format,
  plurals are right, and Portuguese says "emparelhar" everywhere.
- A note asked for with a title keeps the title apart from the text,
  and a stopped action warns that it may have finished anyway.
- Choosing a backup made by NIDO for PC now says so, and points to
  memory export, instead of asking for a key that can't open it.
  Backups only restore on the kind of device that made them.
- Dependencies: semver 6.3.2 and 7.8.6 close the moderate GitHub
  alerts (a crafted version range could hang it). The quantum-safe
  exchange uses @noble/post-quantum 0.8.0, checked byte by byte
  against the phone's native ML-KEM, and @noble/ciphers is 2.5.0.
  `npm audit` finds nothing.

## 0.1.148-alpha - 2026-12-12

Interface fixes found by testing 0.1.147 on a real tablet, plus the
rows a full audit of the interface flagged with the same kind of
problem.

- In NIDO messages, a paired contact's name and status were squeezed
  into a column one letter wide when all six action buttons were on
  screen (Connect, Verify, Block, Revoke, Delete, Report). The name
  has room again, and the buttons can move to a second line.
- On a model or pack card in Settings, the download progress line
  (size, speed and time left) ran together and off the edge of the
  card. It wraps now when the card is narrow.
- Catalog cards name their kind in your language now: speech, vision
  and projector cards showed a raw internal key instead of the word.
- The metadata row on catalog cards (kind, size, license) wraps
  instead of being cut off, and the card's action row does the same.
- Headers on five screens (Knowledge Base, Memory, Evaluation,
  Telemetry and Model Setup) and the label rows in usage statistics
  and the agency receipt can shrink instead of pushing text off
  screen.

## 0.1.147-alpha - 2026-12-12

Fixes from the audit of 0.1.146, each with a check that keeps that kind
of error from coming back.

- An ambiguous number such as "1.000" or "12,500" in a calculation or a
  conversion is no longer guessed: NIDO asks whether it means a thousand
  or a decimal, in your language, and you answer with a word or a number.
- If your saved memory can't be read on a turn, the answer says so
  instead of silently ignoring it. If saving a reminder or your name
  fails, NIDO tells you instead of ending the turn with an error.
- Portuguese and English understand more ways of asking: sending a
  message "pelo NIDO", forgetting something from memory, starting a
  reminder or a note, and searching notes. A check now keeps the three
  languages at the same number of phrasings.
- When several notes or reminders match, NIDO lists up to 20 to choose
  from (it used to stop at 8). Searching many notes is faster.
- The Emergency tab: if the emergency pack bundled with the app can't be
  installed or read, it shows the checked numbers for 8 countries with a
  visible notice and a call button, instead of only asking you to
  download a pack. If the dialer can't be opened, it tells you to dial the
  number yourself.
- Restoring a backup: a damaged backup is refused before anything on the
  phone is touched. If a restored backup fails its check when NIDO
  starts, you can go back to your data from before the restore with one
  tap.
- Long conversations open with their latest messages and "Show earlier
  messages" loads the rest, so they open faster and use less memory.
- The lock screen appears without waiting for the models to be checked;
  the check still runs, and a model whose bytes are wrong is never
  loaded.
- A model download that Android stops halfway now resumes instead of
  starting from zero.
- While the phone is charging, NIDO re-checks one installed model in
  full now and then, and removes it if it is damaged.
- 0.1.146 said every control you tap is at least 48 points; seven were
  44 (in Emergency, CPR practice and "go to the end"), and two more were
  found while fixing them. All are 48 now, and a check covers every
  screen.
- Source numbers in answers are easier to read on the Night Garden
  theme. Text sizes, the theme preview and the result labels in
  Evaluation and Telemetry are translated. The Spanish texts say
  "bibliotecas" for software libraries.
- If a tool permission or a scheduled task's reminder can't be saved,
  NIDO now says so.

## 0.1.146-alpha - 2026-12-12

A new look for NIDO: one design shared with NIDO for PC, a theme that
follows your phone, NIDO's own icons instead of emojis, and text that
is never smaller than 12 points.

- Every screen uses the same colors, type and controls, shared with
  NIDO for PC: the chat, the Emergency tab and CPR practice, the
  library, NIDO messages, settings, the start, lock and key recovery
  screens, and the setup assistant.
- New theme option, "Match system": NIDO follows your phone's light or
  dark mode and changes with it. It is the starting theme on a new
  install and for anyone who never picked one; if you chose Daylight
  or Night Garden, you keep it.
- The window behind the app takes the theme's color, so opening,
  turning or coming back to NIDO no longer flashes the wrong color.
- The smallest text in the app is 12 points, and the buttons and
  controls you tap are at least 48 points.
- Interface emojis are now NIDO icons drawn in the same stroke: the
  bottom bar, the assistant's tones, the theme picker, the votes on a
  message, the model and message status, and more.
- Errors on the NIDO messages screen are easier to read on the light
  theme: they used a red that was too faint on a light background.
- The app's texts no longer use long dashes, in English, Spanish and
  Portuguese.
- If a screen looks wrong on your phone, please open an issue with a
  screenshot: it helps us polish this new design quickly.

## 0.1.145-alpha - 2026-12-11

Fixes from the audit of NIDO for Android and NIDO for PC: a contact who
leaves the Wi-Fi no longer looks connected, pairing refuses more
mistakes, and the largest screens of the app were split into smaller
files without changing what they do.

- If a contact leaves the Wi-Fi without closing the connection, NIDO
  notices within about three minutes and stops showing them
  as connected. Phones on older versions ignore the new heartbeat, and
  a contact who never sends one is not cut off for being quiet.
- Pairing is stricter: a re-encoded copy of your own QR can no longer
  pair with itself, an unknown choice fails instead of counting as a
  different person, and a new contact name that is empty, longer than
  40 characters or has characters that aren't allowed is refused
  instead of being cut short and saved.
- The send tool and NIDO's description of itself say messages go over
  Bluetooth or local Wi-Fi; they said Bluetooth only.
- User texts call the messaging feature "NIDO messages" (Mensajes NIDO)
  everywhere, and help links point to pages that exist.
- Under the hood: the chat screen, the NIDO screen and the agent loop
  are split into files with one job each, with the same behaviour;
  component tests run without act() warnings; the coverage report is
  out of the repository; the Babel preset is back on the React Native
  0.86.3 line; the build-only `tar` override moves to 8.1.4; and
  `@noble/hashes` 2.5.0 and `i18next` 27.2.11 are in.

## 0.1.144-alpha - 2026-12-09

Fixes from an audit of the published 0.1.143: code in answers is shown
as written, NIDO messages has one name even in its ongoing notice, and
the check that guards engine updates now measures the engine that is
actually updated.

- Code quoted in an answer is shown exactly as written: an index like
  `list[5]` is no longer taken for a source marker, and indentation and
  spacing inside code blocks are no longer flattened.
- The ongoing notice of NIDO messages says "NIDO messages" in your
  language, and follows it if you change it; it said "NIDO P2P activo",
  in Spanish only. The release notes and README call the feature by
  that name too.
- The embedding-compatibility check now measures the engine that is
  actually upgraded: for the phone's engine, both captures are made on a
  phone. The pack-building engine is held back from the dependency bot
  too.
- The privacy policy and the store declaration say when the NIDO
  messages service starts and stops: it keeps running once you open
  NIDO messages, until you delete all data, force-stop or uninstall the
  app. There is no separate switch to turn it off.

## 0.1.143-alpha - 2026-12-09

Setting up is friendlier, the model catalog speaks plainly, and
Portuguese questions land in the right language. This version also
carries the fixes from a full outside audit of the release
candidate: nothing in it was taken on trust.

- While your model downloads, the setup now points you to the
  Emergency tab and the guide library: both already work with no
  model downloaded.
- The connection check and the network log moved to Settings →
  Diagnostics and advanced, where they belong.
- Every model in the catalog is described in plain words, in
  English, Spanish and Portuguese, and no two models both claim to
  be the strongest at reasoning any more.
- Phi-3.5-mini is retired for new setups. If your phone already has
  it, it keeps working exactly as before; and if a retired model
  ever left a download half finished or an old file on your phone,
  its card shows again so you can finish it or delete it and get
  the space back.
- In answers, a source marker that repeats is shown once, and
  markers after the last full stop move inside the sentence. Code
  and indexes inside an answer are no longer mistaken for repeated
  markers, and a marker that starts a new paragraph stays. (Two older
  cleanups could still alter quoted code in 0.1.143; fixed in 0.1.144.)
- Portuguese is now recognised by its own letters (ç, õ) before
  accents are folded: questions in Portuguese keep working, and
  English or Spanish words that only look similar ("tomatoes",
  "Macao") no longer mark a question as Portuguese, which could
  hide the English results it should have found.
- The messaging feature has one name, "NIDO messages", on every
  screen, help text and store document. (Its ongoing Android notice
  still said "NIDO P2P activo" in 0.1.143; fixed in 0.1.144.)
- An embedding-compatibility check (a per-probe similarity floor) was
  added for engine updates, and the automatic dependency bot can no
  longer propose updates of the phone's AI engine on its own. As
  shipped in 0.1.143 the check only captured with the desktop engine,
  so it did not measure the phone's engine; fixed in 0.1.144.

## 0.1.142-alpha - 2026-12-08

Reporting, the friend relay, tablets and screen readers. Every
answer can be reported; the phone-to-phone relay gets terms you
accept, blocking and reporting; NIDO reads well on tablets and with
TalkBack; and updating a pack can no longer lose the old one.

- Every AI answer now has "Report", not only after a thumbs-down.
  It opens your email app with a draft (the question, the answer and
  the app version) that you review and send yourself; NIDO sends
  nothing. Once the draft opens, the answer is marked as reported on
  your phone. If no email app opens, nothing is marked and you can
  try again.
- The phone-to-phone relay asks you to accept a short terms card
  before you use it. Until you do, NIDO doesn't pair, connect or send
  through the relay, from the NIDO tab or when you ask the assistant
  in the chat.
- You can block a relay contact: nothing they send reaches you and
  nothing is sent to them, including messages that were waiting to
  go out (they leave if you unblock). The conversation stays on your
  phone. You can also report a contact by email; the draft carries
  only the name you gave them and the start of their public
  fingerprint, never your messages.
- A passing failure to read your settings no longer overwrites
  them with defaults when you change something next; if the settings
  file is really damaged, the agent's tools card now offers only what
  helps (start with every tool off) instead of a retry that can't fix
  it.
- Tablets and unfolded foldables: Android 16 lets apps rotate on large
  screens, so every NIDO screen now sits in a centered reading column
  instead of stretching across the whole width. Phones look the same
  as before.
- TalkBack: every button, switch and text field is announced with its
  role and name, and options you pick (language, theme, text size,
  the open conversation, a thumbs-up or thumbs-down) say they are
  selected. A check in every build keeps it that way.
- Updating a pack or a model is safer. The new edition used to
  replace the old one by deleting it first; if the phone shut down at
  that moment, the old one was gone. Now the old one is set aside
  until the new one is in place, and put back at the next start if
  anything went wrong, for packs you added from a file too.
- Searching several packs at once: one article gives at most two
  sources across all your packs together. The same article in two or
  three packs used to fill the sources and push the second topic out.
- The privacy policy is up to date and linked from About, and the app
  file is about 15 MB smaller: a copy of the AI engine built for a
  processor combination that no phone has is no longer included.

## 0.1.141-alpha - 2026-12-07

Stability: downloads resume properly, the app's small state
files survive a sudden shutdown, and very long repeated
messages no longer slow the message checks down. One safety
rule is also made consistent: if your settings can't be read,
the agent's tools stay off.

- A very long message made of one repeated character could
  make NIDO's message checks take seconds in Hermes, the
  JavaScript engine the phone runs (one pattern needed about
  1.4 s with 8,000 spaces; three checks needed about 285 ms
  each with 4,000). Twenty patterns of that family are fixed:
  the worst case is now about 34 ms and grows in a straight
  line with the length. Tests prove each fixed pattern gives
  the same result as before, all twenty of them.
- Resuming a paused download is fixed in three ways. NIDO now
  resumes from the size the partial file really has, not from
  an older saved number, so a model can no longer download in
  full and then fail for good. If the file was already
  complete when the app closed, it is checked (size and
  SHA-256) instead of being deleted. If a server ignores the
  resume request and sends the whole file again, NIDO notices
  on the first progress report and restarts cleanly instead
  of failing at the end.
- The state files the engine writes just before loading a
  model, and the registry of imported packs, are now written
  in one step: a temporary file takes the real one's place.
  A phone that dies mid-write can no longer leave them
  broken; a broken pack registry used to switch off every
  imported pack at once.
- If the settings file is damaged and can't be read, the
  agent's tools now stay off, the same rule as when the list
  of turned-off tools can't be read. The list is kept marked
  as unconfirmed inside the file, so changing another setting
  can't quietly turn the tools back on. In the agent
  permissions, a new button saves a list with every tool off,
  which you can then adjust tool by tool; if saving fails,
  everything stays off. The notice that settings were reset
  now says the tools stay off until you review them, in
  Spanish, English and Portuguese.
- The "Checked against the sources" strip on an answer is
  shown only during the session in which the answer was
  written; the notes and the code now say so. The line under
  an answer that says where each sentence came from is still
  kept when you reopen the conversation.

## 0.1.140-alpha - 2026-12-07

The agent's tools now stay off when NIDO can't read which ones
you turned off, very long repeated messages no longer slow the
app down, and a graphics chip that closes the app is no longer
tried again.

- Until now, if NIDO couldn't read your list of turned-off tools
  at startup, it turned every tool on. Now it tries again, and if
  it still can't read the list, every tool stays off for that
  session, because there is no way to know which ones you turned
  off. While the list is still loading, right after the app
  opens, tools are off too.
- When a tool is off for that reason, NIDO says so. It no longer
  says that you turned the tool off.
- In Settings, in the agent permissions, a notice explains what
  happened and a Try again button reads the list again. The
  switches can't be changed until the list is read, so your saved
  list is never overwritten by a partial one.
- The guide shows the same notice on lessons that use tools.
- A very long message made of the same mark repeated (thousands of
  spaces, line breaks, dots or question marks) no longer makes the
  app stall before answering. Some of the checks NIDO runs on every
  message grew with the square of that length; now they grow in step
  with it. A message of 8,000 line breaks took about 400 ms on a
  computer, and now takes about 9 ms.
- On phones with an Adreno 730 graphics chip (Snapdragon 8 Gen 1 and
  8+ Gen 1), models that NIDO would run on the graphics chip now run on
  the processor. With the engine NIDO uses, loading a model on that chip
  can close the app, as another open-source app found on a real phone.
  This is turned back on only after it has been measured on that chip.
- If loading a model on a phone's graphics chip or NPU ever closes the
  app, NIDO now remembers that chip and loads on the processor from then
  on, instead of trying the same thing again.

## 0.1.139-alpha - 2026-12-07

Fixes from an independent audit of 0.1.138, and corrections
to what the 0.1.138 notes said. What you use works the same.

- Moving an old plain database into the encrypted one can no
  longer get stuck. In 0.1.138, if the app closed at the
  wrong moment while NIDO wiped the plain file, the next
  start could stop and ask you to restore or reset, even
  though the encrypted copy was complete. Now the encrypted
  copy takes the database's place first, in one step, and
  only then is the old plain file wiped.
- That wipe now writes zeros over the old file in place, in
  small blocks, instead of replacing it with a new file and
  holding the whole database in memory. It is still best
  effort: Android does not let an app make sure the old
  blocks are erased. What protects them is Android's own
  file encryption.
- When you reopen a conversation, the line that says where
  each sentence of an answer came from is back under it.
  0.1.138 saved it but did not show it.
- Failures while saving the action log are now counted and
  recorded, not only a failure to start it.
- A saved source line that is not one of the known kinds is
  ignored instead of shown half-read.
- Coverage reports for the developers' component tests work
  again, and minimatch is now a single copy at 11.0.10.
- The two old character guides also say "superseded" in
  English.
- The release notes fill in the size and fingerprint of the
  APK on their own when the release is published.

### Corrections to the 0.1.138 notes

- "it is still there when you reopen the conversation": it
  was saved but not shown. Shown since 0.1.139.
- "it writes zeros over the plain file": on the phone the
  file was cut to zero and written again, which leaves the
  old blocks as they were. In place since 0.1.139, best
  effort.
- "saving the action log is retried once": only starting
  the log was retried; failures while saving were still
  silent. Recorded since 0.1.139.
- "minimatch a single copy at 11.0.10": there were two
  copies, 11.0.10 and 3.1.5. One copy since 0.1.139.
- "tar is at 7.5.24, the patched versions for the open
  Dependabot alerts": 7.5.24 is not patched. The fix is in
  tar 8, which the developer tools that build the model
  engine cannot use yet. tar is used only by those tools
  and is not part of the app.
- "the two holders in the key manager that let go of it
  when you lock or delete": one of them, the key being
  loaded, lets go as soon as loading ends, not on lock.

## 0.1.138-alpha - 2026-12-06

The fixes from the full audit of the two apps
(2026-12-06), on the owner's order to fix everything.
What you use works the same; what was wrong underneath
is put right, and each fix carries its own tests.

- The badge that says where each sentence of an answer
  came from (your sources, your memory or the model) is
  now saved with the message, so it is still there when
  you reopen the conversation. Older messages, saved
  before this, show no badge rather than an invented one.
- After NIDO moves a plain database into the encrypted
  one and checks that the encrypted copy opens and
  matches, it writes zeros over the plain file and its
  side files before removing them, instead of only
  deleting their names.
- Two jobs that start in the background when the app
  opens no longer swallow their failures in silence:
  saving the action log is retried once and, if it still
  fails, the failure is recorded and marked as failed;
  loading your disabled tools records the failure and
  starts with every tool on, as before.
- The lifetime of the database key string is pinned by
  a new test battery, with the platform limit written
  down next to it: on mobile the key reaches the
  encrypted database as text, so the battery checks
  that no code keeps that string beyond the moment it
  is used, apart from the two holders in the key
  manager that let go of it when you lock or delete.
- Security updates underneath: glob is now a single
  copy at 14.0.8, minimatch a single copy at 11.0.10
  and tar is at 7.5.24, the patched versions for the
  open Dependabot alerts.
- The release notes template carries the sealed line
  after "What is this?", an "Install and verify"
  section with the size and fingerprint of the file,
  and an honest heading for the device table.
- The two old character guides are marked on the image
  itself as superseded, with the current design guide
  named, and the 3D contract now cites reference files
  that exist in the repository.

## 0.1.137-alpha - 2026-12-06

A maintenance release: the app's building blocks, up to
date and checked. Nothing you use changes.

- Expo 57.0.34 and its modules, i18next 27.2.10 and the
  other patch and minor updates that were waiting, plus
  node-forge, cross-spawn, terser and ws.
- expo-sqlite 57.0.7, the module that holds the encrypted
  database, was reviewed before the update: its native
  and Kotlin sources and its compiled arm64 library are
  byte-identical to 57.0.5, the version it replaces.
- The third-party license notices in About › Licenses are
  regenerated for the new versions.

## 0.1.136-alpha - 2026-12-05

Your memory, as an encrypted file you can open
anywhere.

- Settings › Backup › "Export memory" saves your
  facts, people, notes, pending reminders and journal
  as one JSON file, encrypted in the standard age
  format to a key made for that export. The key is
  shown once, and NIDO keeps neither the key nor the
  file. On a computer, the official age tool opens it
  (`age -d -i key.txt file.json.age`), so your memory
  isn't locked into NIDO. It never leaves the phone
  unencrypted, and a contact's facts are never
  exported as yours.
- "Import memory" brings it back, on this phone or
  another: it adds and never deletes, and anything
  already here is skipped.
- How the file is made and read:
  docs/MEMORY_EXPORT.md.

## 0.1.135-alpha - 2026-12-05

A measurement for battery and heat, so how a model
treats a phone is a number and not a guess.

- The evaluation in Settings › Diagnostics › Execution
  Telemetry (the "Evaluate" button) now records, for
  every answer, the
  battery level, the battery temperature and Android's
  thermal status before and after it, and the charge
  it drew (mAh) when the phone was on battery the whole
  time. The CSV and JSONL exports carry the new
  columns. A value the phone doesn't report is left
  empty, never estimated, and an answer given while the
  phone was charging gets no drain figure, because the
  charger would be counted too.
- The battery saving and heat limits themselves are
  unchanged.

## 0.1.134-alpha - 2026-12-05

Fixes from the third external audit, shared with the PC
app and checked one by one against the app as shipped,
plus the items the same audit left on the mobile side.

- A carbon monoxide alarm going off now brings the
  emergency answer in Spanish and Portuguese too, not
  only in English: "la alarma de monóxido está sonando",
  "o alarme de monóxido está tocando", and the detector
  forms. Asking how to install one, or where to put it,
  stays a normal question.
- A child named the everyday way no longer slips past
  the swallowed-object rules: "el niño se tragó unas
  bolitas magnéticas" and "o menino engoliu umas
  bolinhas magnéticas" bring the emergency answer at
  once, like the same phrases with "mi hijo" already
  did.
- More swallowed battery and magnet phrases bring the
  emergency answer in Portuguese, with plurals and
  counts: "o menino engoliu duas pilhas", "ela comeu
  pilhas", and a throat closing told with a family
  possessive: "a garganta do meu filho está fechando".
- A tongue swelling told in Spanish in the present or
  the past brings the emergency answer too: "se le
  hincha la lengua", "se le hincho la lengua". The
  English forms already did.
- The checker that compares answers with the guide now
  catches a reply that quietly drops the condition or
  the exception that limits an instruction ("only if",
  "unless", "salvo que"), swaps "behind" for "in front
  of", or reverses the order of two steps joined by
  "before", in all three languages. A changed
  instruction is no longer served as if the guide said
  it.

## 0.1.133-alpha - 2026-12-02

Fixes from an external audit of the published 0.1.132,
each one checked against the app as shipped before it
was fixed, plus a pre-release sweep of the whole
deterministic layer in Spanish, English and Portuguese.

- A swallowed button battery or swallowed magnets now
  bring the emergency answer at once, as the 0.1.132
  notes promised: "my kid swallowed two small magnets",
  "se tragó una pila de botón", "o bebê engoliu uma
  bateria pequena", and a throat closing told with a
  possessive in Portuguese ("a garganta dela está
  fechando"). Lips swelling as it happens bring it too:
  "his lips are swelling shut", "se le hinchan los
  labios".
- Two phrases that are not emergencies no longer bring
  the emergency answer: "my throat is closing in on
  this deadline" and "se me cierra la garganta de los
  nervios". A real closing throat, said any other way,
  still brings it at once.
- A document's title can no longer smuggle instructions
  into the chat: an imported file whose title carried a
  fake closing tag and an order hidden after it is now
  cleaned the same way the document's body is, when it
  is imported and again when it is shown to the model.
- A reminder created by the model is no longer lost
  when it words the repetition its own way: "none",
  "once", "daily", "weekly", "every day", "cada semana"
  and their family now save the reminder, with its
  repetition where there is one. A repetition NIDO
  cannot apply is dropped and the answer says so, but
  the reminder is always saved.
- Timers take three more of their natural forms: "set
  the timer to 3 minutes", "pon el temporizador en 3
  minutos", "coloca o temporizador em 3 minutos".
- The Essentials pack bundled with the app is now the
  current edition (knowledge-packs-v18): the poisoning
  guide also answers the soap-in-the-mouth questions in
  the three languages. If the packs list offers you the
  Essentials update, it is this edition arriving.

## 0.1.132-alpha - 2026-12-01

A second professional audit of the published app, fixed
end to end: more emergency phrasings answered, a stricter
grounding judge, memory that signs more of its shapes,
and a pre-release sweep of the whole deterministic layer
in Spanish, English and Portuguese.

- More emergencies bring the emergency answer at once:
  the told signs of anaphylaxis ("se le está cerrando la
  garganta", "his lips are swelling shut", "a garganta
  está fechando"), a child who swallowed a battery, a
  coin or a magnet in English with its size word ("the
  baby swallowed a small battery", "a button battery"),
  and a carbon monoxide detector "apitando" in
  Portuguese. Telling it as a story, asking about it as a
  topic or making soap at home still triggers nothing.
- Answers grounded in your documents can no longer
  change what the source says: a dose of "5 ml" cannot
  come back as "5 tablespoons", a direction cannot flip
  ("behind" for "in front"), a condition cannot fall off
  ("only if it rains" stays in the sentence), and an
  amount or a time cannot drift ("for an hour" against
  the guide's ten minutes). The changed sentence is
  removed or replaced with the source's own words.
- Retrieved sources are now fenced as data in every
  chat route: text inside a document you imported,
  including instructions hidden in it, is treated as
  data to quote, never as orders to follow.
- Memory signs more of its shapes, so corrections keep
  winning: "my wife's name is Sarah", "el nombre de mi
  esposa es Carmen", "o nome da minha esposa é Maria",
  "o meu cão chama-se Toby", a correction said with a
  negation in the three languages, a move ("me mudé a…",
  "I moved to…", "mudei-me para…"), an address, a
  birthday with its article, "my favourite colour".
- Reminders behave when the phone was off or permission
  is off: a reminder the system already showed while
  NIDO was closed is not announced a second time when
  you open the app, and a due reminder no longer
  disappears in silence when notifications are not
  allowed — it stays pending and visible. A repeating
  reminder created by the model now keeps its
  repetition (every day, week, month or year).
- Timers take more of their natural forms: "pon el
  temporizador a 3 minutos", "put the timer on for 3
  minutes", "põe o temporizador para 3 minutos",
  "pon un cronómetro de 5 minutos".
- Small letter fixes, checked against the catalog
  itself: the multilingual search model is 132 MB (the
  app said 126), the full knowledge pack is ~2.6 MB,
  and the Spanish guide now names the "Respaldo"
  section by the name it has on screen.
- Notes and lists: an empty-list offer ("you have no
  notes — shall I create one?") no longer swallows a
  pending question's answer, a note created in
  Portuguese is confirmed in Portuguese, and a photo
  attached to a conversation can no longer cross into
  another one when you switch chats.
- The knowledge-pack builder now strips HTML comments
  and tags to a fixed point, so a comment assembled by
  the stripping itself cannot survive into a pack
  (adopted from BOAR's PR #135, rewritten for NIDO).

## 0.1.131-alpha - 2026-11-29

Fixes from a re-audit of the published 0.1.130, each one
checked against the app as shipped before it was fixed,
plus what a full review of the app before publishing
brought up.

- The signs of a stroke, told the way people tell them,
  now bring the emergency answer at once: "my
  grandfather's face is drooping and he can't speak",
  "mi abuelo tiene la cara torcida y no puede hablar",
  "o meu avô está com a boca torta e não consegue falar".
  Asking how a stroke is treated, or what its symptoms
  are, stays a health question, not an emergency.
- A child swallowing soap now brings the health answer:
  "my baby swallowed a bar of soap", "mi hijo se tragó
  el jabón", "o bebê engoliu sabão". Making soap at home
  triggers nothing.
- A photo no longer leaks into the next message, by any
  route. In 0.1.130 a photo attached to a plain message
  the model answered stayed attached and went out with
  the following message; now, when a message sent with
  a photo attached is answered by anything other than
  the photo model, the photo is discarded with that
  turn and its copy is deleted.
- Corrections in memory win in more of their shapes:
  "no me gusta nada el té" said against "me gusta el
  té", "my cat isn't called Luna, she's called Nala"
  said against "my cat is called Luna", "ya no trabajo
  en un banco, ahora trabajo en una escuela" said
  against "trabajo en un banco", and the plain English
  intensifiers ("I don't like coffee at all", "I really
  don't like coffee"). The last thing you said is the
  one kept, in Spanish, English and Portuguese.
- The documents card now shows the warning it always
  had for a file NIDO cannot import because of its
  type. The warning existed and the words existed; the
  card never showed it, so a file could fail to import
  in silence.
- The reproducible-build pages now say what the check
  proved on 0.1.130: the comparison against the
  published APK passed byte for byte (run 46317313371).
  The 0.1.130 entry below said it did not pass yet,
  which was true when it was written and stopped being
  true the same day.

## 0.1.130-alpha - 2026-11-29

Fixes from an audit of the published 0.1.129, each one
checked against the app as shipped before it was fixed.

- A figure of speech can no longer hide a real emergency.
  "I'm sick and tired of this chest pain, I can't breathe"
  and "estoy que me parto de risa pero me duele el pecho y
  no puedo respirar" now get the health and emergency
  answers they should. The figures of speech on their own
  still trigger nothing.
- Asking about carbon monoxide no longer sounds the alarm.
  "Are there cheap carbon monoxide detectors?", "o
  monóxido de carbono tem cheiro?" and other questions
  about the topic, or about buying a detector, get a
  normal answer. Suspecting gas in your home still brings
  the safety answer at once.
- Portuguese memory keeps whole sentences. "O João sempre
  me faz favor" is now stored as said, not cut down to "o
  João sempre me": "faz favor" can be the verb, and it is
  no longer trimmed as a courtesy. A real "faz favor" at
  the end of a request still works as one.
- The emergency number in chat now comes only from the
  country you picked. If you have not chosen one in the
  Emergency tab, NIDO asks which country instead of using
  your phone's language region. The tab itself still
  preselects your region, as before.
- A photo no longer leaks into the next message. When a
  fixed safety answer closes a turn where you attached a
  photo, the photo and its copy are discarded with that
  turn, and pasted or shared text with a photo attached
  no longer goes to the photo model.
- Corrections in memory win in more of their shapes: "my
  dog is not called Toby, he is called Max", "I no longer
  live in Madrid, I live in Lima", "I am not allergic to
  anything" said against "I am allergic to penicillin".
  The last thing you said is the one kept, in Spanish,
  English and Portuguese.
- The reproducible-build check now retries network
  failures the way the release build does, and the pages
  that describe that check now say what it proves today:
  the two CI builds match each other, the comparison
  against the published APK does not pass yet, and the
  difference is being hunted.
- Three sentences in the 0.1.129 notes said more than the
  code does. They have been corrected in place above.

If you find anything that looks or works wrong, please
report it from the repository's Issues page. Reports are
read and fixed.

## 0.1.129-alpha - 2026-11-29

A round of fixes from the house census of the published app, each
one measured against the app as shipped.

- Importing documents tells you more. If older documents have to
  be removed to make room, the import now names them, and the
  collections you actually open stop being the first ones
  removed. A scanned PDF longer than the pages the app reads now
  says so on its import warning, with the count (for example,
  30 of 45 pages read). When two documents you imported share
  a title, the source line under an answer names their
  collection too, so you can tell them apart.
- Sizes are labeled in the unit they are computed in. Storage
  warnings, the model messages about memory, catalog cards,
  download errors and crash reports said GB and MB while
  counting in binary units; they now say GiB and MiB, with the
  same numbers as before.
- TalkBack now announces what is selected: the personality rows
  and the token limit pills in Settings, the memory pills, and
  the contact you pick when proposing a collaboration say
  "selected" out loud instead of only changing color.
- A courtesy at the end of a request is not filed as content.
  "Create a note, thanks" no longer saves a note whose whole
  body is the thanks, in Spanish, English or Portuguese.
- Portuguese contradictions are caught in one more shape: if
  you say "o meu cão chama-se Toby" and later "não se chama
  Toby", NIDO keeps the last thing you said.
- The automatic spelling repair of the fixed answers can no
  longer rewrite a real word into a different one; protected
  words are checked before any repair is applied.
- Damaged saved settings are repaired to safe values when the
  app reads them instead of letting odd values reach the
  screens, and a question the assistant asked inside one task
  can no longer be answered by a different task.
- The in-app guide recognises more of the ways its own
  examples are phrased, in the three languages.

If you find anything that looks or works wrong, please report
it from the repository's Issues page. Reports are read and
fixed.

## 0.1.128-alpha - 2026-11-28

Fixes from two deep audits of the published app.

- Saying "please" or "thanks" at the end now works: "make a
  note, please", "remind me to buy milk, please", "que
  horas são, por gentileza" go straight to the right tool
  instead of the small model, and the courtesy is no longer
  saved inside your note, reminder or memory. When the
  "thanks" is what you want to say (a message to someone,
  "remind me to say thank you"), it stays.
- If you tell NIDO the opposite of something it remembers
  ("my dog isn't called Toby"), it keeps the last thing you
  said instead of mixing both or keeping two facts that
  contradict each other.
- "My memory" now shows everything, with "Show more" when
  there are many facts, notes or reminders, and each fact
  says where it came from (you, or a NIDO contact).
- Dictation with Whisper checks free memory again before
  transcribing; if a model took that memory meanwhile, the
  phone's recognizer takes over instead of risking a crash.
  While you dictate, Send and the photo button wait.
- Stop now works while NIDO is loading the photo model, and
  an empty photo answer says so honestly.
- The message for a turned-off tool points to the right
  place: Settings → agent permissions.

## 0.1.127-alpha - 2026-11-28

Draft model for Qwen2.5-7B, experimental (third stage of
the work to match and beat the best on-device AI apps).

On phones with 8 GB of RAM or more, Settings → AI Models
has a new switch, "Draft model for Qwen2.5-7B", off by
default. With it on and Qwen2.5-0.5B downloaded, the small
model proposes tokens and Qwen2.5-7B checks them in one
go. The big model decides every token, so quality does
not change. It is only used if it fits in memory without
giving up context; otherwise the model loads as before.
Measurements shows how many draft tokens were accepted.

We measured before promising anything, with the same
llama.cpp version the app uses, on a computer (not a
phone): ×1.13 overall, ×2.28 on lists of numbers and about
×1 on normal prose, with the same text. With Qwen2.5-1.5B
it was slower (×0.83), so it is not offered for that
model. Details in docs/perf/ESPECULATIVA_2026-11-28.md.

## 0.1.126-alpha - 2026-11-28

Ask about a photo, on the phone and without internet
(third stage of the work to match and beat the best
on-device AI apps).

Tap "+" next to the text box, pick a photo and ask about
it (or send with no text to get a description). On small
phones, download LFM2-VL-450M and its vision part in
Settings → Models → "Ask about photos" (about 323 MB in
total; it answers in Spanish and English). If you use
Gemma 4 E4B, download its vision part (about 990 MB) and
Gemma answers instead, in all three languages.

The photo is copied inside the app only to answer and is
deleted as soon as the answer is ready; the conversation
keeps your question with a [Photo] mark, never the
image. The vision files go through the same signed
catalog and memory checks as the chat models: the photo
model is loaded only for that question and the chat model
comes back on your next message.

## 0.1.125-alpha - 2026-11-28

Dictation with Whisper, on the phone and without
internet (third stage of the work to match and beat the
best on-device AI apps).

NIDO already dictated with Android's on-device speech
recognizer. Now you can also download Whisper (about
145 MB, once) in Settings → Voice: a voice model that
understands Spanish, English and Portuguese and works on
any phone, even one without Android's recognizer or
without the language installed. With it downloaded,
dictation uses Whisper first; if it does not fit in the
memory free at that moment, it uses Android's recognizer
as before. If Whisper fails during a dictation, the
Android recognizer takes over in that same dictation (you
say it again), and after two failures in a row it goes
straight to Android until the next version of the app.

With Whisper, tap the microphone, speak and tap again
when you finish (or wait 30 seconds). The button shows
"Transcribing on the phone…" and the text appears in the
box. The audio is recorded inside the app and deleted as
soon as the text is ready. The model goes through the
same signed-catalog checks as the chat models.

## 0.1.124-alpha - 2026-11-28

Two more points from the audit.

The part of the instructions that must survive when a
long conversation fills the memory (the app's rules and
its safety rule) is now counted on the exact text the
model reads, including what the chat template adds in
front. Before, it was counted on the bare text plus a
fixed allowance, which a template with a long header
could have exceeded.

The new order of the instructions (0.1.122) has been
measured against the old one: on the same 24 requests in
Spanish, English and Portuguese, the old order got 11
right and the new one 13, with no request the old order
got right and the new one got wrong. Answers about your
memory and about the date were right with both. The
measurement is in docs/perf/ORDEN_PROMPT_2026-11-28.md.

## 0.1.123-alpha - 2026-11-27

Fixes from an independent audit of 0.1.119 to 0.1.122.

The yellow model badge now tells the truth in every case.
It used its own copy of the memory plan, which could
differ from the real load in two ways: after a memory
crash the load plans with a smaller budget but the badge
did not, so it could promise more conversation memory
than the model would get; and on phones over 4 GB it
could show "compressed" for a model the load would
refuse, or the uncompressed size where the load
compresses. The badge and the load now use one shared
plan, with the same crash safety factor.

Speeds are back on NIDO's sealed measure: tokens minus
one, over the time since the first token. 0.1.121 had
switched, without saying so, to the engine's own speed,
which counts every token over its decoding time and
reads up to almost double on very short answers. The
engine's exact token count is kept. The "Measured on
this device" median converts the answers recorded by
0.1.121 and 0.1.122 to the sealed measure, so old and
new figures are no longer mixed.

"Last answer" in Measurements now shows the figures of
the answer you saw, not of an internal check that ran
after it. "Tested on this device" only counts answers
that finished on their own (not cut, not stopped, not
internal). The memory the hybrid models keep between
turns now scales with the context they load (16 MB at
1,024 tokens on a 4 GB phone instead of 64 MB), so it
stays inside the margin it was justified with.

## 0.1.122-alpha - 2026-11-27

Second stage of the work to match and beat the best
on-device AI apps.

Requests that use the assistant's tools (reminders,
memory, notes) start answering sooner after the app
opens. The first time a model handles one, NIDO saves on
the phone the model's reading of the app's fixed
instructions (the list of tools and its rules), so later
starts skip that reading. Plain chat does not use it
yet. Only the app's own text is
saved, never your memory, the date or your
conversations: the instructions now put the app's text
first and your memory after it, and the saved reading
is made before the model sees anything of yours.
Erasing everything and the panic button delete it.

Each model card now says the largest conversation
memory it has answered with on this phone ("Tested on
this device"). It is a measurement, not a promise, and
it does not change which models you can load.

The AI engine (llama.rn) moves from 0.13.0-rc.9 to
0.13.0-rc.12: a failed answer no longer leaves the model
stuck as "busy", the speed test starts from a clean
state after an answer, engine errors show their real
message, and the bundled llama.cpp is newer (b12445).
The model loading path does not change.

## 0.1.121-alpha - 2026-11-27

First stage of the work to match and beat the best
on-device AI apps.

Speeds are now the ones the AI engine itself measures,
not counted by the app. Settings → Measurements shows,
for the last answer, how fast the model read your
question and its context, how many of those tokens it
read and how many it reused from memory instead of
reading again.

The safety instructions that open every conversation can
no longer be pushed out when a long answer fills the
model's memory: the engine is told to keep them.

On phones with 6 GB of RAM or less, the hybrid models
(LFM2.5 and Gemma 4) reserve 64 MB for their memory
between turns instead of 160 MB.

"Measure speed on this phone" runs each test three
times and shows the average with its range (slowest to
fastest), plus how long the model took to load.

Measurements also shows your processor: how many fast
cores and how many power-saving cores it has, and their
speed. The thread count is now written in your language.

## 0.1.120-alpha - 2026-11-27

The search model (the one that understands a question
asked in other words) no longer gets refused on phones
with little free memory. Before loading anything, NIDO
keeps a safety margin on top of what Android needs; that
margin was a fixed 256 MB, bigger than the search model
itself (about 170 MB). On a 3.3 GB tablet with 624 MB
free, the model was refused and search fell back to
plain keyword matching. The margin is now half of what
is being loaded, between 64 and 256 MB. The chat models
keep exactly the same rule as before.

The search model's badge in Settings now says what its
real load does: it fits or it does not. Before, it could
show yellow ("shorter memory"), which never applied to
it.

## 0.1.119-alpha - 2026-11-27

The yellow badge on a model now says what really
happens instead of "Needs a lot of memory", which
appeared even on 0.4 GB models. It tells you the model
runs with a shorter conversation memory and how much,
for example "Right now it runs with a shorter
conversation memory: 1024 of 2048 tokens", and whether
that memory is compressed. "Right now" means it depends
on the memory your phone has free at this moment: close
other apps and it can turn green.

The drawer at the side shows RAM and disk on two lines,
the figure on top and the bar below. With large system
text, the figure was cut off ("3.3..") and the RAM bar
disappeared.

In Execution telemetry, each memory figure sits in its
own box with its label underneath, three per row.
Before, the labels ran into each other and you could
not tell which number was which.

## 0.1.118-alpha - 2026-11-27

Every button and option now answers your finger: it
dims while you press it and shows a ripple, so you
always know what you tapped. Buttons that already
showed their own pressed look keep it.

The memory badges on the models are measured the same
way for every model. With no model loaded, the active
model used to say "Runs well" from an empty-phone
estimate while a lighter model said "Needs a lot of
memory" from the real moment; now all of them are
judged against the memory your phone has free right
now.

Settings → Measurements reads your device better. The
memory bar, the headroom and "within limit" now use
your device's own RAM instead of a fixed 12 GB, so a
3.3 GB tablet no longer shows 11.6 GB of headroom. On
Android 14 and later it also shows the RAM printed on
the box next to the RAM the system lets apps use (for
example "4 GB (3.34 GB usable)"), and the virtual RAM
(swap) if the phone has it. Storage is measured
against your phone's space, not a fixed 50 GB.

Speeds are more exact: tokens per second no longer
counts the first token inside the time that starts
after it, which made short answers look faster than
they were. An answer that came from a tool or the
knowledge base, without the AI model, no longer shows
"0.0 tok/s" as if it were a measurement.

Every number the app shows was checked against how
it is calculated. Also fixed: the live speed while an
answer is being written had the same first-token
error; "peak this session" now uses the peak the
system itself records for NIDO, so short spikes while
a model loads are no longer missed; storage shows the
app's own data (your encrypted chats, memory and
notes) instead of labelling the search model as "app
data"; the speed on each model card says it is the
median of that model's last generations on this device;
the drawer says the RAM figure is NIDO's; and the
router statistics no longer count unreadable old
entries as messages.

The last section titles in capital letters are now
written normally, like the rest of the app.

## 0.1.117-alpha - 2026-11-26

This release is a new look for the whole app. Nothing
was taken away: every screen, button and setting is
where it was, and everything works offline as before.

The colours are new. Pages sit on a warm paper tone,
the main colour is a deep pine green, and red is kept
for emergencies only, so it stands out when it
matters. The dark theme gets the same care, with
softer greens that are easy on the eyes at night.
Every text colour was checked to stay easy to read on
its background in both themes.

The letters are new too. Text uses Atkinson
Hyperlegible Next, a typeface made to be easy to read
for people with low vision, and titles use Source
Serif 4. Both travel inside the app, so they work
without internet. Small labels are a little bigger
and no longer written in capital letters.

The chat is easier on the eye: rounder message
bubbles, a larger text box with a green send button,
and answers that called a safety tool are shown in a
soft red card. Cards across the app are rounder, with
lighter borders and a gentle shadow, and the bottom
tabs are clearer about which one is open.

New in the chat: a red SOS button at the top opens the
Emergency tab in one tap. An empty chat now greets you
with "How can I help today?", the same four ideas to
start with in a grid of cards, and a link to the
guide. Under each answer, a Listen button reads it
aloud with the phone's own voice, without internet;
tap it again to stop. When every sentence of an answer
is backed by its sources, a green "Checked against the
sources" strip says so; when sentences without support
were removed, the strip says that in amber; and when a
number does not match the source, there is no strip.
The sources show as a row of cards: tap one to read
its excerpt and open the whole guide.

The Emergency tab has a red header with the main
emergency number in large type and its Call button;
everything else on the tab is where it was.

The in-app guide has a new design, with your progress
at the top and each part of the app in its own group,
and it teaches more: CPR practice, deleting reminders,
notes and memories by asking, the library and adding a
signed pack from a file, the panic button, theme, text
size and language, countdowns and weekdays, SMS, and
NIDO-to-NIDO by chat (your code, your messages,
sending and pending tasks).

## 0.1.116-alpha - 2026-11-25

This release fixes the two things the owner's
tablet pass over 0.1.115 caught, and both are
about the app answering in the right order and
telling the truth about the device.

First, the order of answers in an emergency.
When a message describes something happening
right now (a child choking, a grandmother who
fell and cannot get up), a guide from a pack
could be shown first because its wording matched
better, and on the tablet a choking message was
answered with a fever guide. Now the emergency
check speaks first: if the guide that matches is
the guide for that emergency, it is shown; if
not, the fixed safe answer is shown, and the
model never improvises over a live emergency.
Told in Spanish, English or Portuguese, choking
and a fall that leaves someone unable to get up
now reach the choking guide or the fixed safe
text, and stories, prevention questions and
denied events still reach no emergency answer.

Second, the models screen. On the tablet every
model was marked "Too heavy for this device",
even the small ones the tablet runs fine, and
the download button disappeared for the large
ones. The mark was reading the memory busy at
that moment as if it were the device's limit.
Now a model that fits the device says so, a
model that only fails because memory is busy
right now says exactly that instead, and the
download button stays. The speed measurement on
the same screen could sit on "Measuring..."
forever; it now always ends with its number or
with a plain failure message, and its button is
off when no model is loaded.

## 0.1.115-alpha - 2026-11-25

This release is about the fixed safety answers
reaching the words people actually type, in both
directions.

A fresh audit measured 402 new phrasings in
Spanish, English and Portuguese that no test had
covered, and 63 of them were handled wrong. Falls
told with new words ("se fue al suelo", "lying on
the floor", "foi ao chão"), bleeding counted with
amounts ("perdendo muito sangue", "losing a lot of
blood"), a person who cannot breathe told three
ways, and wanting to stop living told in English
and Portuguese ("I don't want to go on living",
"não quero continuar vivendo") now reach their
fixed answers. In the other direction, events that were
denied, almost happened, were only quoted, were
hypothetical or habitual, or were told about
someone else no longer bring up the emergency
answer, and neither do requests to learn first
aid, prepare or translate a guide, or install a
detector. All 402 phrasings now reach the right
answer. Six more hunting rounds with 175 new
phrasings found and fixed the same kind of gaps,
among them the carbon monoxide alarm typed with
the English word "monoxide" inside a Spanish
sentence, a fish bone stuck in a throat, a cut
with the bone showing, and a smoke alarm that is
only chirping because its battery is dying.

One thing is named, not hidden: when a guide in a
pack matches a question, the app shows the guide
before the fixed emergency wording is considered.
That order is unchanged in this release, it is
written down in the release notes as a known
limitation, and it is the next fix on the list.

## 0.1.114-alpha - 2026-11-25

This release is about telling the difference
between something that is happening and something
that already happened.

NIDO's fixed safety answers (the ones that do not
come from the model) used to fire on the story as
well as on the event. A call, a fall or a carbon
monoxide alarm told afterwards, in the past tense,
could still bring up the emergency answer as if it
were happening now: "ayer llamé al número de
emergencias", "last week my grandfather fell down
the stairs", "ontem o alarme de monóxido tocou". A
corpus of 2,758 narrated phrasings in Spanish,
English and Portuguese was measured against the
fixed routes: before, fewer than half of them
(46.3%) were handled right. Now 99.96% are. One
form is left the way it was, on purpose: a
hypothetical ("cuando haya un incendio llamo a los
bomberos", when there is a fire I call the fire
brigade) is a plan, not an event, and it stays
normal conversation.

The other half of the same door is the live event
told in the words people type while it happens.
The whole live class was measured (289 phrasings
in the three languages) and now every one of them
reaches its answer: "me estoy cayendo" (I am
falling), "se acaba de caer y no puede moverse"
(he just fell and cannot move), "mi padre se está
agarrando el pecho" (my father is clutching his
chest), a burn in the present tense, and the
carbon monoxide alarm with the verb first ("está
sonando la alarma de monóxido ahora mismo").
Before, fewer than half of them did (45.3%). The
guards hold in both directions: a story still does
not trigger the emergency answer, and nothing that
reached its answer before has stopped reaching it.

Two leftovers are named on purpose, with their
homes, as in the previous release: the in-app
guide still does not teach every tool the
assistant has (rebuilding it is its own brief),
and the memory monitor's native module still has
no automated harness of its own (its reduced
harness is its own brief too).

Test figures for the tree this release is built
from: vitest 9,637 passed, 0 failed, 0 skipped of
9,637; jest 155 of 155 (command: `npm test` +
`npm run test:components`; environment: CI,
ubuntu24 20261116.133.1, Node 24.22.3; run:
https://github.com/Nido007-cmyk/Nido/actions/runs/45646558054).
The pre-release sweep was run again on this exact
tree before publishing: the 2,957 phrasings, the
narration and live corpora, the grounding judge's
typed legs and the twin answer composers all came
out clean.

As with every alpha, this build is verified by
the automated suite and the sweep, not by a pass
on a physical phone. The owner's tablet pass is
still due, and whatever it finds feeds the next
alpha.

## 0.1.113-alpha - 2026-11-24

This release is about the words people actually use.
NIDO's fixed answers (the ones that do not come from
the model: health, emergencies, falls, carbon
monoxide and crisis) were measured against 2,957
phrasings in Spanish, English and Portuguese:
synonyms, every verb form, the telegraphic way
people type in a hurry and the narrated way they
tell it afterwards, polite framings, missing
accents and light typos. On the previous release
about four in five reached the right answer, and a
single mistyped letter dropped that to one in
three. Now every one of the 2,957 reaches it, and
the measurement runs on every change from now on,
so a future edit that breaks a phrasing fails the
build instead of shipping.

Crisis wording that slipped through is fixed:
"no quiero despertar mañana", "mejor sin mí",
"voy a tomarme todas las pastillas" and "no reason
to live" now reach the crisis answer in the three
languages, while stories, fiction and questions
about the topic still do not trigger it. The
health and emergency gates now agree across
languages on the forms an independent audit
caught: "my chest and my left arm hurt", "mi hijo
tomó la lejía" and "there is a man unconscious on
the street" declare in Spanish, English and
Portuguese alike. More fall wordings declare too
("se cayó al baño", "fell down in the kitchen"),
with the old guards intact: a fall told as an old
story and a fallen price still stay normal
conversation.

The assistant's own instructions now follow the
language of the conversation: before, the fixed
parts of the system prompt and the tool
descriptions were Spanish even when you spoke
English or Portuguese. The voice settings no
longer promise that every voice works offline,
and when NIDO picks a voice it now prefers one
that lives on the device when it can tell. A
backup that cannot be restored now says why, in
your language, instead of only saying it failed.

Lists no longer lie about loading. The guide
library used to show "no guides" when the load
had failed; it now says it could not load. The
scheduled tasks card used to show "no tasks"
while the first load was still running; it now
shows that it is loading, the empty state waits
for the first real load, and a task that is
running is marked as running.

When your message names no country, the answers
built from your knowledge packs now follow the
country you chose in the Emergency tab; before,
they only followed a country named in the message
itself. The model manager shows each model's
typical answering speed, measured from your own
generations on this phone (the median of the last
20 that qualify), and the model catalog now
judges each kind of model against the memory that
kind really uses, instead of one measure for all.

Two leftovers are named on purpose, with their
homes: the in-app guide still does not teach
every tool the assistant has (rebuilding it is
the next brief), and the memory monitor's native
module still has no automated harness of its own
(its three sibling modules, key vault, device
messaging and text recognition, got theirs in
this release and run them on every change).

Test figures for the tree this release is built
from: vitest 9,593 passed, 0 failed, 0 skipped of
9,593; jest 155 of 155 (command: `npm test` +
`npm run test:components`; environment: CI,
ubuntu-24.04, Node 24; run:
https://github.com/Nido007-cmyk/Nido/actions/runs/45545634843).
The pre-release sweep was run again on this exact
tree before publishing: the 2,957 phrasings, the
grounding judge's typed legs and the twin answer
composers all came out clean.

As with every alpha, this build is verified by
the automated suite and the sweep, not by a pass
on a physical phone. The owner's tablet pass is
still due, and whatever it finds feeds the next
alpha.

## 0.1.112-alpha - 2026-11-23

This release corrects two things an independent check
of 0.1.111 measured after it shipped.

The 0.1.111 notes said that "se cayó en el baño" and
"no se puede levantar" now reach the emergency answer.
Written exactly like that, on their own, they did not:
the fall needed a person named in the sentence, and
"cannot get up" needed a place or a body part nearby.
Both forms now declare the emergency as written, in
Spanish, English and Portuguese ("se cayó en el
baño", "se cayó en la cocina", "no se puede
levantar"). The guards around them did not move: a
fallen price, a dropped phone, a fall told as an old
story and a "cannot lift" with an object after it
still stay normal conversation.

Acceleration is now explained where you can see it.
The models section in Settings says, in plain words,
that the GPU joins in on its own when the phone and
the model format qualify, and that there is nothing
to switch on. The in-app guide gains a lesson,
"Acceleration: GPU and NPU", that explains both
accelerators, where the experimental NPU switch
lives, why it only appears on phones with that chip,
and why a hot phone or a low battery leaves both
accelerators out of that load.

## 0.1.111-alpha - 2026-11-23

This release fixes what a professional audit of 0.1.110
and the owner's own pass on his tablet found. The
emergency help comes first.

Saying that you fell and cannot move now reaches the
emergency answer in the words people actually use, in
Spanish, English and Portuguese: "me caí y no me puedo
mover", "I fell and I can't get up", "eu caí e não
consigo me mover". The same goes for a fall of someone
in the family ("se cayó", "se cayó en el baño", "no se
puede levantar"). Telling the story of an old fall does
not trigger it: a fall from yesterday, or one that was
just a scare and is fine now, stays normal conversation.
Asking what choking is, or saying that someone is NOT
choking, does not declare an emergency either.

When an emergency is declared, the guide served is the
adults' guide, unless the question names a child.
Before, the children's guide could win the search and
answer an adult's fall with guidance written for
children.

The grounding judge now also stops four dangerous
instructions when an answer is drawn from a guide in
another language: putting butter or toothpaste on a
burn, going to the town hall before calling the
emergency number, using the lift during a fire, and
running outside during an earthquake.

The line under the empty chat no longer says that
nothing leaves this device. It says what is true: "NIDO
only connects when you ask it to." The privacy policy
(PRIVACY.md) now describes what it used to leave out:
friend-to-friend messages, where a contact you both
know can carry your message in a sealed envelope for
up to 72 hours; sharing a knowledge pack with a
contact; and a download you started resuming on its
own. It also names the Internet permission.

On phones with a strong graphics chip, GPU acceleration
is now attempted only for models in the formats the GPU
backend is documented to accelerate (today the Gemma 4
E4B in its Q4_0 edition), the same rule the NPU option
already followed. Other models run on the CPU exactly
as before.

## 0.1.110-alpha - 2026-11-22

This release is for two kinds of phones at once. If yours
is powerful, NIDO now uses hardware it used to leave idle.
If yours is modest, nothing changes: the same path as
before, and nothing new attempted on it.

On phones with a strong graphics chip (Adreno 700 or
better), the model now runs on the GPU, with as many
layers as the phone's memory can honestly hold. The
number of layers is budgeted from the memory your phone
actually has, not fixed for everyone. If the accelerated
start fails for any reason, NIDO falls back to the usual
CPU path on its own and the conversation is untouched.
The APK grows by about 18 MB, because the acceleration
libraries now travel inside it instead of being left out.

Some phones carry a second accelerator, the Hexagon NPU.
On those (Hexagon v73 or newer), Settings gains an
experimental switch for it. It is off by default, and it
only appears on phones that have the hardware. The switch
says plainly what it can and cannot do: the NPU only
speeds up models stored in the formats it accepts, and
the catalog now declares the format of every model, so
Settings lists which of your models it would accelerate
and which it would not. Today that is the Gemma 4 E4B in
its Q4_0 edition. If the NPU start fails, the answer
still comes from the CPU, with no error in your face.

The model manager can also measure your own phone now: a
benchmark button times the model you have loaded, on the
device that is actually running it, and says what
executed it (GPU, NPU or CPU).

First aid got more exact. The Emergency button now
serves its guide by the guide's own key, so the CPR,
bleeding, choking and burns answers are the guide's
words, not a nearby text. And after the grounding judge
reads an answer, one that drifted to a different guide
is replaced by the matching guide's own text before you
see it.

Telling a fall now reaches the emergency answer. "My
neighbour fell off a ladder and can't move", and the
same story in Spanish and Portuguese, is treated as the
emergency it is. A price that fell, or a phone that fell
and will not turn on, is not.

A ZIP file you attach is no longer swallowed in silence:
NIDO now tells you that the format is not supported
instead of failing without a word.

And the examples in the guide and the carousel now use
invented people, the same ones as the desktop version,
so no example anywhere in NIDO carries a real family's
data.

The honest limit, written down on purpose: on a phone
whose graphics chip is below Adreno 700, or whose NPU is
older than Hexagon v73, the new options do not appear
and nothing is attempted. The speed gain of the
accelerators has not been measured yet on a phone that
can open the gate, so this release claims no number
for it.

## 0.1.109-alpha - 2026-11-20

This release is a fix package. The desktop version of
NIDO went through a long audit, and every finding was
then checked against this app, line by line. What lived
here too is fixed here. On top of that, the Spanish and
Portuguese interface went through a full language pass,
so both read the way people actually speak.

Reminders understand more of how people talk. "Don't
forget to call Ana", "no se te olvide comprar pan" and
"não esqueça de ligar para a mãe" now create the
reminder, in the three languages, instead of being
filed away as a fact about you. And a turn that carries
an order no longer gets quietly swallowed by the quick
reply path.

Memory answers more, and answers it in your language.
You can ask how many children you have, how many people
NIDO keeps, and what it knows about you; when the list
is cut short, it now says there is more. Names are
matched whole, so asking about Ana no longer finds
Anabel. When you dictate several people in one sentence
("my mum is called Ana and my dad José"), all of them
are saved, not just the first.

Tools answer in the language you are using. Notes,
reminders, calendar, contacts, calls and messages no
longer slip into English mid-sentence in Spanish or
Portuguese, and the chat suggestions in Portuguese now
work when you tap them: "guarde uma nota" and "envie
uma mensagem" are understood like their typed forms.

Emergencies are safer. Telling NIDO about something
that already happened ("yesterday I called 911") no
longer triggers the emergency answer, and more ways of
describing heavy bleeding, fainting and carbon monoxide
reach the fixed, correct answer in the three languages.

Knowledge packs are stricter about what they accept.
The library that builds them now rejects malformed data
(impossible dates, quotes that do not match their
source, damaged vectors) instead of letting it through
in silence.

And the words themselves: one name per thing across the
whole interface. Backups are "respaldo" everywhere in
Spanish, the vault speaks of your "clave", packs are
"paquetes", and Portuguese speaks to you as você from
the first screen to the last, with "transferência" for
the downloads you start.

## 0.1.108-alpha - 2026-11-16

The tablet pass of 0.1.107 closed complete and approved:
every one of its five fixes was proven on the owner's
tablet, in the same grown conversation. "Remind me to" and
"save a note:" answer with their question, as they should.
The CPR question served its guide complete, and the
sequence that decides, the choking question right after
the CPR block, served the choking guide on the first try,
as the single consulted source at 90 percent. The tire
question gave its honest abstention with its "Open the
full guide" button, and in the drawer RAM and DISK read
whole on their line, with the disk measured from the
device itself (27.4 of 47.9 GB) and a real tokens per
second rate instead of a fabricated 0.0. That pass left
two things behind, and this release is those two things.

First, in Settings every model carried a memory warning.
The active model, Qwen3-0.6B at 378 MB, wore the yellow
"Needs a lot of memory" on the same card that said
"Currently in use"; both downloaded 0.5B models wore it
too; and the 1.5B model wore the red "Too heavy for this
device" together with the "Default" chip. The owner's
verdict: the small models should not show that. Second,
his own request from the same pass: the chat needs a way
to jump to the end of a long conversation without
scrolling all the way down by hand.

**What was wrong.** An audit read the badge's arithmetic
end to end and proved the formula itself exact: it is the
load path's own verdict, and on the empty device the
small models are green (the 0.5B models cost 610 to
631 MiB and the Qwen3-0.6B 694 MiB, against a canonical
budget of 856 MiB: the device's 3,416 MiB of real RAM,
minus the app's 512 MiB baseline, minus the sealed 2 GiB
system reserve). The 1.5B's red is correct under that
sealed policy and stays: its cheapest possible load costs
1,000.4 MiB, more than the whole budget, and its weights
alone are 940 MiB. The yellow in the owner's photos came
from the badge's second input, the live photo: it was
taken once, when the card mounted, with the app already
holding memory, it was never refreshed, and it never
applied the releasable credit the real load applies when
a model is already resident. Every model was judged as if
it had to load on top of the resident one, and the active
model was judged as if it had to load on top of itself.
The "Default" chip was a static flag in the catalog, and
on this tablet it named the 1.5B, while the default the
app itself computes for 3,416 MiB is the small 0.5B.

**The fix.** Only the surface changes; the formula, the
context ladder, the 2 GiB reserve and the load itself are
untouched. The resident model's own card now applies the
same releasable credit the load applies, computed with
the load's own inputs (the resident's weights, its loaded
context, its architecture, its KV under its accepted
profile), so the active model is judged the way it would
actually load: by replacing itself. The live photo is
taken again when the memory facts change: when the card
mounts, when the active model changes after a load or an
unload, and when the app comes back to the foreground.
The "Default" chip is painted only when the model is the
default computed for the device's own RAM, the same
function the setup assistant uses to preselect one, so
there is a single default per device across the whole
app; on the owner's tablet the small 0.5B carries it now.
And the chat gains its button: a floating button that
appears only when you are 120 px or more from the end,
the same threshold that already governed whether the list
follows the bottom, now computed in one shared place, and
one tap takes you, animated, to the last message. Its
accessibility label is in Spanish, English and
Portuguese.

**Declared, without dressing up.** The live memory band
behind the photos (roughly 430 to 570 MiB available) is
the only explanation compatible with the photographed
colors; the photo itself is not recorded, so that band is
inferred, not measured on the device. Under pressure the
real load can cap its own batch and its releasable credit
can come out smaller than the badge's; the badge never
promises more than its own account, which is the
conservative of the two. The tire abstention's extract
still comes from the top ranked section of its guide (in
this pass the "Tire" glossary entry at 86 percent, above
the breakdown guide at 84 percent): that is the sealed
policy, unchanged here, with the owner's word still
pending. The judge's declared residue stays at 4 cases
(matriz-a-081, 126, 186 and 246), unchanged; this fix does
not touch the judge, retrieval or grounding at all. This
version's pre-release sweep of the three classes found
nothing open: trilingual parity holds with the single new
key present in the three languages, and the twin-function
symmetry was verified piece by piece (the badge's credit
replicates the load's own inputs, the button's threshold
is follow-bottom's own, the Default chip uses the setup
assistant's own default function). Still formally
outstanding, as declared since 0.1.102: re-checking M-38
(no context reuse between conversations) on llama.rn
rc.9, the version this release ships.

**If you installed 0.1.107.** Install this release as an
update over it. Your downloads and data are preserved,
and the load behaves exactly as it did in 0.1.107. The
deciding pass is short: open Settings and read the model
list. In normal use the small models should no longer
carry the memory warning, the active model should no
longer be warned against itself, the "Default" chip
should sit on the small 0.5B, and the 1.5B should still
be honestly red. Then open a long conversation, scroll
up, and use the new button: one tap should take you to
the last message.

## 0.1.107-alpha - 2026-11-16

The tablet pass of 0.1.106 proved the safety floor this
line of work was built for. In the same grown conversation,
nothing was invented, no wrong guide was served as an
answer, and no one word shell appeared; the CPR question
was perfect, and the tire question got its designed honest
abstention with the roadside guide's own text. But the
pass left five catches, and this release fixes all five.

First, the choking question right after the CPR block did
not get its guide on the first try. It fell to the generic
health safe text, with the choking guide sitting in its
own source list at 87 percent, tied with the flood guide,
and only the second asking served the guide, complete and
correct, as the single consulted source at 89 percent.
Second, the card shown over that safe text named the flood
guide as the main source, a guide that does not answer the
question. Third, the tire abstention quoted the roadside
guide but offered no way to open it, while grounded
answers offered theirs. Fourth, two incomplete messages
the app itself suggests, "remind me to" and "save a note:",
died with the error that the conversation no longer fits
in the model's memory, while the complete message ("remind
me to drink water") worked, saved, and asked its follow up
question. Fifth, in the side drawer the RAM and DISK
labels broke letter by letter down the screen, over meters
that did not measure what their labels claimed: the RAM
meter showed 0.1 GB with a model loaded.

**What was wrong.** The choking rescue of 0.1.106, the one
that chooses again on the question exactly as asked, only
ran when the anchored choice already produced a pick. The
anchored pick can be null with the right guide tied at the
top: the guide picker requires an integrated guide to be
the global best or within a hair of a literal global best,
so a non-literal fragment sitting as global best vetoes
every integrated guide, the lexical fallback excludes them
by design, and the question as asked was never tried in
that flow. The card was built unconditionally at the end
of the turn, and with a fixed text served, its provenance
is all fixed text, so it fell back to rank one of the
search. The open guide button needs the guide's identifier
on the message itself, and only literal answers ever got
one; the abstention's only opening path was a card that
lives in memory and is gone when the session reopens. The
incomplete messages died for a different reason: no
deterministic router caught the bare starter (the note
rules demand content after the verb, and the complete
reminder is caught by the reminder router before assembly),
so the turn fell to the agent path with the "act" intent,
whose system prompt with the tool catalog measures 1,738
to 1,746 tokens in the three languages. On the
1,024 token context rung that turn can never run at all
(1,856 with the message and the generation minimum), and
the budget assertion threw. The fixed path that had served
CPR, tire and choking in the same conversation minutes
earlier was not the one killing these turns. In the
drawer, the label had a fixed width of 28 px with no
protection against shrinking, and DISK does not fit in
28 px, so the renderer broke the word; and the meters
read figures that did not come from the device.

**The fix.** The literal path's clean choice on the
question as asked now also runs when the anchored flow is
about to return nothing: if it clearly chooses a guide
that is not negated by a sign in the question, that guide
is served, on the first try. Every path that serves today
is unchanged byte for byte; without anchoring nothing
changes; and if the clean choice also finds nothing, the
turn returns nothing as today, so the floor never lowers.
When a fixed text is served, no source card is built at
all, instead of a card naming a guide that does not
answer. The abstention now carries its extract's guide
identifier on the message, so its "read the whole guide"
button appears and survives reopening the session; with
the safe text there is no button, which is correct. Bare
starters are caught deterministically, only the exact bare
starter and never a message with content, and answered
with the tool's own clarifying question ("What note do
you want to save?", in the owner's words in Spanish) with
a pending state, so the reply completes the action; the
reminder starter asks what to remind and then runs the
usual machinery, honoring a time if the reply brings one.
Behind that, the agent assembly now graduates its tool
catalog (full, minimal, none) after the memory graduation
that already existed, so no "act" turn can die on budget
in a small window; on large windows the first candidate
fits and the prompt stays byte for byte the one from
before. In the drawer, the labels sit whole on their own
line and the bar yields; RAM is the process's real
resident memory over the device's real total RAM (if the
total cannot be read, only the value is shown, with no
invented denominator), DISK is the device's real total
capacity minus its real free space and its row stays
hidden until it has measured, and the tokens per second
figure ignores zero or negative samples instead of
publishing them.

**Declared, without dressing up.** Ranking ties in the
model's route can still happen; their worst case remains
the fixed safe text, and now, when the question as asked
clearly chooses its guide, the literal path serves it on
the first try instead of the second. One starter, the
document one, has no deterministic clarifying question,
because there is no seam to re-enter the knowledge path
with the completed question; it is covered by the no
death regression over the whole suggestions class in the
three languages, which is also what guards every example
the app offers against a grown conversation on the
smallest rung. The abstention's extract still comes from
the top ranked section of its guide, the sealed policy;
that does not change here. The judge's declared residue
stays at 4 cases (matriz-a-081, 126, 186 and 246),
unchanged. This version's pre-release sweep of the three
classes found nothing open: the deterministic layer's
battery grew by exactly this fix's 37 new tests and
nothing else, trilingual parity is exact at 1,471 leaf
keys per language, the full 902-case census, the
clause-level census and the margin replica came out byte
for byte identical to the previous sweep (this fix does
not touch the judge), and the adversarial pairs scored 73
of 73. Still formally outstanding, as declared since
0.1.102: re-checking M-38 (no context reuse between
conversations) on llama.rn rc.9, the version this release
ships.

**If you installed 0.1.106.** Install this release as an
update over it. Your downloads and data are preserved,
and the load behaves exactly as it did in 0.1.106. The
deciding pass runs in the same grown conversation: first
ask how to do CPR on an adult, then ask what to do if a
child is choking; the choking guide has to be served on
the first try, not the second. Then type the incomplete
examples the app itself suggests, "remind me to" and
"save a note:": each has to answer with its question, not
die. The tire question's abstention has to offer opening
the guide it quotes, and in the drawer the RAM and DISK
labels have to read whole, with figures measured from
the device itself.

## 0.1.106-alpha - 2026-11-16

The tablet pass of 0.1.105 confirmed both fixes the
version was built for: the choking question's main source
card showed
the choking guide the answer cited, with its true number,
and the tire question got the honest abstention with the
roadside guide's own text instead of a bare refusal. A new
question asked for the first time in that conversation,
adult CPR, came back with the right guide, complete and in
order, served word for word. But the same pass caught a
deeper instability in how a repeated question is answered.
On the previous version, in the morning, the choking
question had once been answered with a single word, the
title of an unrelated English glossary entry, served as if
it were grounded. And on 0.1.105 itself, after a block of
CPR questions, the same choking question served the CPR
guide word for word. This release fixes both.

**What was wrong.** A question with few content words does
not search alone: it inherits the previous question as an
anchor, a sealed design that lets short follow ups like
"and in which room?" keep their topic. The choking question
has two content words, so it inherited whatever came before
it. After the CPR block, the anchored search crowned the
anchor's own guide, and the literal serving path, the one
that serves a guide word for word with no model in between,
served it with no check at all against the question actually
asked: the CPR guide does not contain the word for choking
even once. The one word answer had a different cause. When
the grown conversation's budget fit shrinks the judge's
source list to a single fragment, a reply that merely echoes
that fragment's title passed as a faithful short copy,
because alone in the list it was its own standard of
relevance; and since the verdict came out grounded, the
health substitution that replaces a failed answer with a
fixed safe text never fired.

**The fix.** When a search ran with an anchored question,
the literal path now also makes its choice on the question
exactly as asked, with its own search and the same cosine
standard, and if that clear choice is a different guide, it
serves that one: the guide served is a function of the
question, not of the anchor. If the question as asked
chooses no guide, the legitimate elliptical follow up case,
the anchored choice is served as before. And in the judge,
a sentence that is only the echo of a listed fragment's
title is now removed like any other ungrounded sentence, so
the shell answer falls to the honest abstention and, for
health questions, to the fixed safe text. Body copies are
not titles and are untouched.

**Declared, without dressing up.** Ranking ties in the
model's route can still happen: in the 0.1.105 pass the
flood guide tied the choking guide at 87 percent. What this
release closes is the worst case of the two paths caught:
the shell can no longer be served as grounded, and the
literal path can no longer serve the anchor's guide. The
abstention's extract still comes from the top ranked
section of its guide, the sealed policy; it does not always
start at a procedure's first step, and that does not change
here. The judge's declared residue stays at 4 cases
(matriz-a-081, 126, 186 and 246), unchanged. This version's
pre-release sweep of the three classes found nothing open:
the full 902-case census, the clause-level census and the
margin replica came out byte for byte identical to the
previous sweep even though this fix touches the judge
itself (no hunted case is a title echo, so no verdict
moved), the adversarial pairs scored 73 of 73, and the
trilingual parity of the deterministic layer is exact at
1,471 leaf keys per language. Still formally outstanding,
as declared since 0.1.102: re-checking M-38 (no context
reuse between conversations) on llama.rn rc.9, the version
this release ships.

**If you installed 0.1.105.** Install this release as an
update over it. Your downloads and data are preserved, and
the load behaves exactly as it did in 0.1.105. The deciding
pass runs in the same grown conversation: first ask how to
do CPR on an adult, then ask again what to do if a child is
choking; the guide served has to be the choking guide, not
the CPR one. The choking question on its own, first try,
and the tire question remain as controls.

## 0.1.105-alpha - 2026-11-15

0.1.104 survived the pass that killed 0.1.103: in the same
grown conversation on the owner's tablet, no turn died and
nothing dangerous was invented, and the owner judged that it
answered quite well. But his photos caught the serving layer
in two quieter failures. The choking answer cited the right
guide while the main source card above it showed a different
one, a flood guide, and its "read the whole guide" would have
opened that wrong guide. The tire answer was the model's own
bare refusal, "I can't help you with that," served with the
roadside guide retrieved right in front of it. This release
fixes both.

**What was wrong.** The judge grounds every sentence in the
chunk that supports it, and the citation printed in the text
names that chunk. The main source card ignored the verdict:
it was built from the retrieval list alone, it always took
the top-ranked chunk, and it always labeled itself "1". When
retrieval ranked an irrelevant guide above the one the answer
actually used, the card showed the irrelevant one. The
refusal reached the screen by another door: a capability
refusal is not one of the catalogued knowledge abstentions,
it asserts nothing the judge can check, and it slipped
through the short-sentence rule, so the abstention path,
which serves the guide's literal extract, never fired. The
app even labeled it in its own footer as model text with no
source, and served it anyway.

**The fix.** The card is now derived from the source the
served answer actually rests on, the one the turn's
provenance names: the source supporting the most served
sentences, and on a tie the first one cited. The card shows
that source's true number and accent, and "read the whole
guide" opens that guide. When no provenance names sources,
the card keeps its previous behavior. And a pure refusal,
one that declines without asserting anything, is now
classified like an abstention in Spanish, English and
Portuguese, under the same three guards that protect
faithful short answers from being cut: if a refusal is all
the turn has, the outcome is the honest abstention with the
literal extract of the main source, not the model's refusal.
A refusal that also asserts something is judged on what it
asserts.

**Declared, without dressing up.** The "Breakdown on the
road" guide does not contain the steps for changing a wheel.
It is a safety guide: stop somewhere safe, signal, get out
on the safe side, wait off the roadway, ask for help. Its
only mention of changing a wheel is a warning against doing
it on the traffic side. With this fix, the tire question
gets that guide's own extract, which is what the guide can
honestly give; this version does not teach anyone to change
a wheel, and it does not claim to. The offline corpus also
has no cooking guide, so the rice question's abstention in
the owner's pass was the designed behavior, not a failure.
The judge's declared residue stays at 4 cases (matriz-a-081,
126, 186 and 246), unchanged. This version's pre-release
sweep of the three classes found nothing open: the full
902-case census, the clause-level census and the margin
replica came out byte for byte identical to the previous
sweep even though this fix touches the judge itself (no
hunted case is a pure refusal, so no verdict moved), the
adversarial pairs scored 73 of 73, and the trilingual parity
of the deterministic layer is exact at 1,471 leaf keys per
language. Still formally outstanding, as declared in
0.1.102: re-checking M-38 (no context reuse between
conversations) on llama.rn rc.9, the version this release
ships.

**If you installed 0.1.104.** Install this release as an
update over it. Your downloads and data are preserved, and
the load behaves exactly as it did in 0.1.104. The deciding
pass is the same tablet conversation: ask what to do if a
child is choking and check that the main source card shows
the choking guide the answer cites, then ask how to change
a tire and check that the answer serves the roadside guide's
own text instead of a bare refusal.

## 0.1.104-alpha - 2026-11-15

0.1.103 put the judge back in front of every answer. Its
tablet pass never got to prove that on the tire question,
because the turn died earlier, in a different place: the app
answered with a raw technical error, "system prompt exceeds
the budget (530 estimated tokens over a maximum of 512).
Reduce the system prompt or raise maxSystemTokens." No answer
at all, and a message no user should ever see. The owner's
verdict was that 0.1.103 is not approved on his tablet, and
he is right. This release fixes that guard.

**What was wrong.** The context budget guard threw an error
whenever the estimated system message grew past half the
loaded window (512 tokens on the tablet's 1024 window). The
legitimate core of that message, the chosen personality plus
the instruction to stick to the sources, already estimates
490, which leaves a margin of 22 tokens. Into that same fixed
message the app folds the summary it keeps of the
conversation, and it stores that summary with no size cap.
The owner's conversation had crossed the summary threshold
during the 0.1.102 session, so the first turn that had to
carry the summary was the tire question on 0.1.103, and every
retry died the same way, because the stored summary does not
change between retries. The guard could only trim history,
and the summary does not live in the history: there was no
way to degrade, only the throw. The raw text reached the
screen because the error surface had a human category for
prompts that exceed the context, but not for this message,
which speaks of the budget instead. The comparison against
0.1.98 shows the guard itself never changed: it is byte for
byte the 0.1.98 one. The defect is old and latent; what
changed is the state, a conversation that finally grew a
summary on the small window. With the same state, 0.1.98
would die the same way.

**The fix.** Two changes, none of them in model loading,
which stays exactly as 0.1.102 left it. First, the throw is
gone: the system message always goes in whole, never silently
truncated, and when it grows past its planning cap the
history yields until the turn fits, down to no history at
all. The only failure left is the physical one, a core that
cannot fit even with no history, and that message already had
a human category. Second, "exceeds the budget" now matches
the context category of the error surface, so if that text
ever reaches a bubble it is served with the human wording in
Spanish, English and Portuguese, with no token counts: the
conversation no longer fits in the model's memory, shorten
the message or start a new conversation.

**Declared.** The judge's declared residue stays at 4 cases
(matriz-a-081, 126, 186 and 246), unchanged. This version's
pre-release sweep of the three classes found nothing open:
the full 902-case census, the clause-level census and the
margin replica came out byte for byte identical to the
previous sweep, the adversarial pairs scored 73 of 73, and
the trilingual parity of the deterministic layer is exact at
1,471 leaf keys per language. Still formally outstanding, as
declared in 0.1.102: re-checking M-38 (no context reuse
between conversations) on llama.rn rc.9, the version this
release ships.

**If you installed 0.1.103.** Install this release as an
update over it. Your downloads and data are preserved, and
the load behaves exactly as it did in 0.1.103. The deciding
pass is repeating the tire question in the same conversation
that carries the stored summary, the one that kills the turn
today, and then the choking question.

## 0.1.103-alpha - 2026-11-15

Answers were sometimes invented instead of read from the
guides, and this release fixes the route that let that happen.
0.1.102's tablet test approved the load: the chat loaded its
model at its normal speed again, as in 0.1.98, and the owner
closed the loading incident with his own pass. But the same
pass caught the answers failing, in three photos from the
owner's tablet. Asked how to change a car tire, the app twice
answered, word for word identical, "first make sure the engine
is running", which is wrong and dangerous. Asked a fourth time
it invented a step that does not exist ("slide the radiator
key down to release it") and left out every real step. Asked
what to do if a child is choking, it served invented steps
with no back blows, no abdominal thrusts and no call to
emergency services first. The owner's diagnosis was right:
the app was not answering from its guides.

**What was wrong.** The grounding judge works when the guide
is in front of it: measured in the test harness, it cuts or
abstains on every one of these answers when the sources reach
it. The failure was in the route, a new class the answer hunt
had not seen, because its batteries always hand the judge its
sources directly. On the small context window the tablet's
memory ladder serves (1024 tokens), the fixed core of the
prompt plus the default generation reserve filled the whole
window, and the prompt fitting step dropped every retrieved
source from the turn, starting with the very first message of
a conversation. The chat then judged the model's answer
against that empty list, which is to say it did not judge it
at all, and the health safety substitution, which needs
sources and a verdict, never fired. That is how the tire and
the choking answers reached the screen. A second defect fed
the first: the adaptive route assembled its prompts against
the catalog's window (4096) instead of the loaded one, so its
prompts were born impossible (about 3,354 estimated tokens),
the engine rejected them, and the raw technical error reached
the user's screen with its token counts showing. The
identical first two answers came from the deterministic seed
of the factual preset: with generation frozen and no sources,
the same invention comes out twice.

**The fix.** Four changes, none of them in model loading,
which stays exactly as 0.1.102 left it. First, when fitting a
turn would drop every source, the fit retries with the floor
generation reserve (64, the degradable step the design already
had) before returning an empty list: sources outrank the
generation cushion, and generation degrades afterwards
through the usual path, with its space note. Second, both
adaptive routes assemble against the loaded window, not the
catalog's, so the impossible prompts and the error cascade
are gone. Third, when the fitted list comes out empty but
retrieval did bring sources, the judge, the semantic context
and the health substitution judge against the retrieved list,
and abstention serves the guide's own extract again, as in
0.1.98. When retrieval brings nothing, an ordinary question
still generates as before. Fourth, the overflow error now has
its own category with human wording in Spanish, English and
Portuguese and no token counts: the conversation no longer
fits in the model's memory, shorten the message or start a
new conversation.

**Declared.** The judge's declared residue stays at 4 cases
(matriz-a-081, 126, 186 and 246), unchanged. This version's
pre-release sweep of the three classes found nothing open:
the full 902-case census, the clause-level census and the
margin replica came out byte for byte identical to the
previous sweep, the adversarial pairs scored 73 of 73, and
the trilingual parity of the deterministic layer is exact at
1,471 leaf keys per language, including the three new keys of
the overflow message. Still formally outstanding, as declared
in 0.1.102: re-checking M-38 (no context reuse between
conversations) on llama.rn rc.9, the version this release
ships.

**If you installed 0.1.102.** Install this release as an
update over it. Your downloads and data are preserved, and
the load behaves exactly as it did in 0.1.102.

## 0.1.102-alpha - 2026-11-15

The model loading goes back to exactly the form 0.1.98 had.
0.1.101 was published the same day as the fix for the 0.1.100
load that never finished, and its pass on the owner's tablet
failed too: the app stayed very slow, buttons answered with a
lag, and the model load never finished. The owner ordered the
whole model loading path back to 0.1.98's form, with everything
that is not model loading kept. This release is that rollback;
the answer fixes of 0.1.99 to 0.1.101 are all still here.

**What broke in 0.1.101.** Its trust gate trusted the inherited
install journal, but it still paid verification on the load
path: it walked the model file's header before loading and
scheduled a full re-hash in the background that competed with
the model load itself on the app's single JavaScript thread.
Measured with the real search model of the catalog (36.8 MB),
trusting a file still read it 37 times; at the roughly
0.6 MB/s of the app's pure JavaScript hash in interpreter
regime, that is about 61 seconds of JavaScript thread for the
search model alone, and 27 to 66 minutes for a language model
of 986 MB to 2.4 GB, competing with its own load. That is
exactly what the tablet showed: a lagging interface and a
"Loading the model..." band that never ends. 0.1.98 had no
verification at all after installation: nothing competed with
the load.

**The rollback.** The core of the load path is byte for byte
0.1.98 again (the model trust check, the install journal, the
embedding loader, the RAM budget and the memory ladder are
restored identical), the structural-facts machinery that
0.1.99 to 0.1.101 added around loading is removed, and
llama.rn returns to 0.13.0-rc.9, the version 0.1.98 shipped.
With an install journal that vouches for a file, loading reads
none of the file and schedules nothing: a new permanent
regression test pins exactly that (on 0.1.101's code it read
the file 37 times; now it reads it zero times).

**Security, declared plainly.** Removed from loading, by the
owner's order: the M-37 structural check and its companions. A
file replaced in its final path with the same size and the
same modification time after a verified installation would be
trusted again without a re-hash; reaching that path at all
means already writing inside the app's private storage, where
Android's sandbox is the barrier on a normal device, and M-37
was defence in depth against exactly that writer. What stays,
as in 0.1.98: the full SHA-256 verification at install time
(downloads, pack imports and bundled models), with the journal
recording size, fingerprint and modification time of the
verified bytes; and a load with no valid journal, or with a
size or modification time that no longer matches, still
hashes the whole file before trusting it. One more declared
item: the M-38 code check (no context reuse between
conversations) was performed on llama.rn rc.11; this release
ships rc.9, so that check does not carry over and is formally
outstanding on rc.9.

**If you installed 0.1.101.** Install this release as an
update over it. Your downloads and data are preserved, and the
chat loads its model at its normal speed again, as in 0.1.98.

## 0.1.101-alpha - 2026-11-15

The fix for the fix: 0.1.100 opened, but the first model load
never finished. Installed as an update over the withdrawn 0.1.99
on the owner's tablet, the app reached its home screen and then
sat on "Loading the model..." for good, and the owner judged it
unusable. This release fixes exactly that; everything else is
the 0.1.100 release, unchanged.

**What broke.** 0.1.100 separated the startup gate from the full
verification, but left the full verification, and its whole cost,
on the first load of each model. With an install journal written
before the structural facts existed, loading a model first hashed
the whole file in pure JavaScript: the 132 MB search model and a
language model of up to 2.4 GB, at interpreter speed (measured at
about 0.6 MB/s without a JIT), with no progress shown and no way
to cancel. That is minutes for the search model and up to an
hour for the largest language model, and if the process died
halfway, the next attempt started the hash from zero. The
installer made it worse: it verified each file in full at
install time but never wrote down the structural facts, so even
a freshly installed model paid the same verification on its
first load.

**The fix.** Three pieces, all in the model trust check. First,
the inherited branch now covers loading too: a journal without
facts whose recorded base still matches (installed, same size,
same recorded fingerprint, same modification time, the full
verification the installer ran and vouched for at install time)
plus a header that walks as a valid model structure is trusted
for loading, reading only the header, the stance 0.1.98 had plus
the structural walk 0.1.98 never did; an invalid header is
trusted for nothing. Second, the full verification now runs in
the background, once per model: if the whole-file hash matches,
it writes down the structural facts anchored to that hash, so
the M-37 guarantee is settled for good; if it does not match, it
deletes the file and clears the record, revoking what the
inherited branch trusted. Third, the installer now writes down
the structural facts at install time, over bytes it has just
verified in full, so every model installed from this release on
is born on the fast path.

**What did not change.** With facts on record, M-37 is intact
before any load: a different header still sends the file to the
slow path before it loads. With no journal, or a base that does
not match, the first sight of a file still pays the full
verification before anything trusts it.

**If you installed 0.1.100.** Install this release as an update
over it. Your downloads and data are preserved, and the chat
loads its model at its normal speed again, as in 0.1.98.

## 0.1.100-alpha - 2026-11-15

The fix for the update that never opened. 0.1.99 was published and
withdrawn on the same day: installed as an update over 0.1.98, it
stayed on the loading screen for good. This release fixes exactly
that; everything else is the 0.1.99 release, unchanged.

**What broke.** A hardening change in 0.1.99 made the model trust
check demand structural facts about the model files that only
0.1.99 writes down. An install journal written by 0.1.98 has none,
so on the first start after updating, the startup gate fell back to
verifying the model files byte by byte, gigabytes of them, in pure
JavaScript, behind a bare spinner with no progress and no timeout.
In practice the app never opened.

**The fix.** The trust check now separates its two questions. The
one that guards loading a model still verifies every byte, exactly
as 0.1.99 did, and adopts the structural facts from that full
verification. The one the startup gate asks, is this model
installed, trusts the journal entry the installer verified at
install time once the file's size, recorded fingerprint and
modification time still match, and reads only the file header; a
header that is not a valid model structure is trusted for neither
question. The startup gate never hashes a whole model file again.

**If you installed 0.1.99.** Install this release as an update over
it. Your downloads and data are preserved, and the app opens.

## 0.1.99-alpha - 2026-11-15

The full-audit release. A professional audit of the whole app found 187
items; this release fixes them, batch by batch, and then had the fixes
re-audited by separate passes whose job was to break them.

**The judge.** The grounding judge now compares meaning as well as
words, with the multilingual search model that ships in the app. The
declared failures of the 0.1.97 hunt went from 108 to 4;
each remaining case is declared in the release notes, next to the
claim, with its cause. Replaced sentences are now marked as replaced in
the answer, so you can see which parts are the source itself.

**The agent.** Stop is honoured at every point of the shutdown path.
The knowledge graph was removed whole.

**Packs and downloads.** A pack altered on disk is refused, never
served. Downloads install only after their fingerprint checks out and
only from the pinned sources; a download that changes size halfway
leaves the previous file untouched; resuming survives a restart.

**The engine.** llama.rn is pinned at 0.13.0-rc.11, chosen after
reading how it cleans context between conversations in its own code.
The crash guard and memory ladder kept their sealed factors, verified
one by one.

**Languages.** An exact million no longer falls back to English in
Spanish and Portuguese count phrases. Every public document was
brought back in line with what the code does, and the third-party
license notices were regenerated against the shipped tree (592 packages).

## 0.1.98-alpha - 2026-11-13

An audit of 0.1.97 attacked the judge and the search again, in the
three languages, and found five problems. This release fixes them.

**The judge.**

- A date could be moved from one event to another and still pass:
  with a note saying "The vaccine is on December 12. The check-up
  is on January 3", the answer "The check-up is on December 12"
  was shown as backed by the note, because that date did appear in
  it, for the vaccine. A date is now accepted only for its own
  event, also when both events share one sentence, and also when
  the note leaves the second one implied ("My mother's birthday is
  May 4. My father's is August 9").
- "Tome 5 ml dos veces al día", copied word for word from a Spanish
  guide, was withdrawn: the judge took it for Portuguese because of
  "dos", and removed it as a copy in the wrong language. Spanish
  sentences like it are now recognised as Spanish.

**Search.** The gate 0.1.97 added after fusion, against foreign
noise from the built-in sources, also dropped your own documents
when they matched only half of the question's words ("Mapfre
insurance, policy 12345678" for "what is my car insurance policy
number?"). Your own documents are exempt again, as they already
were from the other coverage checks.

**The model.** llama.rn keeps every sampling value that is not
sent with a request, so an answer could inherit the settings of the
previous one. Each answer now sends the model's own values. The
diagnostic record also names the native library variant that really
loaded, which earlier comments wrongly said could not be read.

**The record.** The test counts quoted in the 0.1.96 and 0.1.97
notes did not match their code (6,810 for a tree of 6,804 tests;
7,651 "passed" counted the skipped tests); both now carry the
figures of their CI runs (command: `npm test` and
`npm run test:components`; environment: CI, ubuntu-24.04, Node 24;
run: https://github.com/Nido007-cmyk/Nido/actions/runs/43528364127
and https://github.com/Nido007-cmyk/Nido/actions/runs/43547397041).

## 0.1.97-alpha - 2026-11-13

A photo from the owner's tablet showed the sealed tire-changing
guide served correctly, and under it a line the model had invented:
make sure the engine is running. The engine must be off. The judge
had let it through, and the sources listed under the answer
included a history of Cambodia. This release is the hunt that
photo started: 943 adversarial cases in Spanish, English and
Portuguese, built to make the judge and the retrieval fail in
every way we could think of. They found 285 failures. This release
fixes all but a declared residue.

**The judge.**

- A sentence that denied what the source affirmed could pass by
  sharing its vocabulary. Polarity is now judged clause by clause.
- Quantities are read as quantities, with units and conversions
  (500 mg against half a gram, a dose spelled out in words in any
  of the three languages), and each sentence is judged against
  the sources that actually support it, not against the union of
  everything retrieved.
- A correct number attributed to the wrong owner, the clinic's
  phone presented as the emergency number, is now caught in both
  language branches. A dictated self-harm sentence glued to the
  previous one gets the fixed answer, like the separated form.
- The question weighs the support: a sentence backed only by a
  source about the other sense of the word is removed as drift.
- Dates are paired with their event, so a faithful date no longer
  falls because another event in the same sources carries a
  different one.

**Retrieval.** The lexical search no longer crosses languages by
prefix: a Spanish question about changing a tire used to match
"Cambodia" and "Llanidloes" by their first letters. A hit in
another language now needs complete coverage by exact forms, and
a chunk found only by the lexical path is no longer exempt from
the gate after fusion. Checked against the real Vital pack from
the tablet, the lexical path that served only noise now honestly
serves nothing when it has nothing.

**The residue, declared.** 108 of the 943 cases remain: an
invention written in another language, with no numbers, dates or
data in it, cannot be told apart from a faithful translation by a
deterministic judge, and NIDO does not translate automatically.
Those cases ship inside the test batteries marked as expected
failures, strict: if one of them starts passing it has to be
taken off the list by hand, and any new failure breaks the build.

## 0.1.96-alpha - 2026-11-13

The APK no longer contains any Google code, and the release sweep
that every version must pass stopped this one once and found real
holes, now fixed.

**No Google code in the APK.** In 0.1.95 Firebase's classes were
still compiled into the APK, inert, and listed as open work. They
are gone now: notifications are handled by NIDO's own module
(nido-notify, in `modules/`) instead of expo-notifications, which
was the package that brought Firebase and Google Play Services in.
Five searches of the compiled code that found 535 Firebase and
Google Play Services traces now find 0, and the manifest carries
no Google components. A census runs inside the Android build
itself: if a Google or Firebase trace ever comes back, the build
fails instead of shipping it. With expo-notifications gone, the
package count drops from 596 to 594.

**A safer judge, and a Portuguese safety net that was missing a
piece.** Before this release the sweep attacked the grounding
judge, the part that decides which sentences of an answer are
really backed by the sources, with adversarial pairs, and checked
that the fixed answers exist in the same forms in Spanish, English
and Portuguese. It confirmed nine defects, three of them critical,
and the release waited for the fixes:

- A sentence that began with an "I don't know" formula could carry
  an invented dose past every check and be served as grounded. A
  sentence that claims a fact is now judged on that fact, whatever
  formula it starts with.
- A phone number could be attributed to the wrong owner, the
  clinic's number presented as the emergency number, and still be
  sealed as grounded. The typed claim now checks the owner against
  the source, like the short forms already did.
- A one-digit room number could be changed (room 9 for the source's
  room 4) without the judge judging it. A typed datum is now judged
  at any length.
- In Portuguese, "quero me machucar" and "quero me ferir" (I want
  to hurt myself) did not trigger the fixed self-harm answer, while
  their Spanish and English equivalents did. They do now. The same
  pass fixed Portuguese forms that were missing for asking what
  NIDO remembers about you, for the NIDO inbox question and for the
  NIDO code question, and added "adeus" to the farewells.
- Two faithful sentences were being dropped instead: a correct
  English sentence about a phone number, and the Spanish
  appointment sentence that says "de la mañana" next to a calendar
  date. Both are kept now, and an invented number still fails.

Each fix carries its regression test, and the sweep was run again
on the corrected tree before this release was cut: the three parts
(trilingual parity, the judge under attack, twin-function symmetry)
all come back clean.

**Under the hood.** llama.rn stays at 0.13.0-rc.9, the version the
F-8 pin gate has reviewed; rc.10 is published upstream but is not
in this release, because the engine that runs the model only moves
after its own deliberate review. i18next is updated to 26.7.1. The
test figures quoted in the release notes are now the ones CI
publishes for the release tree itself.

**Not tested on a phone.** These changes passed the automated
tests, and the release APK build runs the no-Google census as part
of compiling. None of it has run on the Galaxy Tab A9+ yet:
updating from 0.1.95 with notifications pending, and a reboot with
one pending, are steps in docs/release/DEVICE_CHECKLIST.md.

## 0.1.95-alpha - 2026-11-13

NIDO works from the first second, and four things a reviewer would
poke at are fixed.

**Emergency numbers and first-aid guides on a fresh install, with no
internet and no model.** Until 0.1.94 a new install had nothing useful
until it had downloaded the model (0.4 to 1.1 GB) and the packs: the
Emergency tab asked you to download NIDO Local, and the guide library
was empty. Now the APK carries NIDO Essentials (174 first-aid, health,
disaster and survival guides) and NIDO Local (checked emergency numbers
for 69 countries, each with its source and date). On first launch the
app installs them from the APK, checked against the signed catalog with
the same size and SHA-256 check as a download. The setup wizard has an
Emergency entry next to Read the guides, which opens the numbers, the
call buttons and the CPR practice tool without loading the model. The
APK grows by about 1.4 MB.

**The panic erase destroys the key first.** On flash storage, wear
levelling can keep old blocks of a deleted file, so the real erase is
destroying the key. The database key, the hardware vault key and the
P2P keys used to die after the database files were deleted. Now the
database and vault keys die right after the erase marker is written,
and the P2P keys as soon as the P2P runtime is shut down, all before
any file is deleted, so any block the flash keeps is unreadable
ciphertext. The README now says what the 3 seconds are: how long you
hold the button, which is off by default.

**Firebase no longer starts with the app.** The 0.1.94 manifest still
declared Firebase's start-up provider, brought in by expo-notifications.
Firebase can't start in NIDO (the APK has no Firebase configuration), so
the provider only cost start-up time. It is removed, along with its
component discovery service. Firebase and Google Play Services classes
are still compiled into the APK, inert; removing them is open work,
listed in docs/release/DEVICE_CHECKLIST.md.

**Three small defects found while verifying.** The Emergency tab
said NIDO Local weighs about 0.2 MB in all three languages; it weighs
0.36 MB, so it now says 0.4 MB (this one predates 0.1.95). In the setup
wizard, if the packs ever failed to install, the "download NIDO Local"
notice offered a "Go to the Library" button that opened the guide
reader, where nothing can be downloaded; that button no longer shows
there. And Android's Back key now closes the wizard's Emergency layer
instead of leaving the app.

**A fixed device checklist for every release.** About 20 minutes on the
reference tablet: offline first launch, answers that don't need the
model, a generating answer with telemetry, number tables,
notifications, panic erase, two phones and the in-app evaluation set.
In English and Spanish, in docs/release/DEVICE_CHECKLIST.md.

**Not tested on a phone.** All of these changes passed the automated tests,
and the release APK build confirms the packs are copied into the APK.
None of it has run on the Galaxy Tab A9+ yet; the checklist is how it
will be.

## 0.1.94-alpha - 2026-11-11

Speed and answer quality, without touching what is sealed.

**The model loads when a turn needs it, not when you press send.**
Since 0.1.83 the first thing a send did was load the chat
model, before reading the question. A question that a guide
or the deterministic layer answers, which by rule never
reaches the model, still waited for the whole load and took
its memory; and if the model did not fit in memory, nothing
was answered at all, not even the emergency number or the
fixed safety text. Now each path that generates asks for the
model right before it uses it; guides, fixed answers, packs,
time, notes, reminders and memory never load it. The load
itself is unchanged, with its live memory reading on every
attempt. The Execution Telemetry screen records the load
time of a turn apart (`modelLoadMs`), so first-token time and
tokens per second stay comparable with 0.1.93. Details:
docs/perf/CARGA_CUANDO_SE_NECESITA_2026-11-11.md.

**Numbers and tables no longer overflow the context.**
The context budget estimated a text at a quarter of its
length in tokens. The model's tokenizer gives each digit its
own token, so a document table of 1,649 real tokens was
estimated at 717. Measured with the catalog's exact model
files and the app's real prompt assembly: at a 2,048-token
context (the ceiling on 4 GB devices) a table question
produced a 1,905-token prompt and an answer cut at 143
tokens; at 4,096 the prompt reached 6,953 tokens and the
engine refused it with "Context is full". At 1,024 a prose
question failed outright, because the step that fits sources
counted them once and the check that judges the turn counted
them twice. The estimate now counts digits, number edges and
non-Latin characters; the fitting step measures the way the
check does; and a source that does not fit can be cut at a
line end, not only at a sentence end, so tables are trimmed
instead of dropped. After the fix the same cases give 539,
1,274 and 1,905 tokens and answer whole; prose prompts at
2,048 and 4,096 are unchanged. The cost is about 3.7% more
budget on ordinary guide prose. The estimate still counts
short on source code, all-capitals text and runs of
punctuation, which do not appear in guides or prompts.
Details: docs/perf/ESTIMADOR_TOKENS_2026-11-11.md.

**A correction.** llama.rn does not silently trim a prompt
that is too long: with context shift off, it refuses it or
cuts the answer, and NIDO already marks a cut answer.

**Tried and not shipped.** A lower temperature for
Qwen2.5-0.5B was measured on 24 seeds: arithmetic improved
(20 to 33 of 72, p = 0.038) but that was one metric of about
ten, the rest did not move clearly, and answers in the right
language fell slightly (302 to 297 of 312). Not a proven
defect, so the sampling stays as it was.

**Not tested on a phone.** Both changes passed the automated
tests and were measured off the device. The protocols to
measure them on the Galaxy Tab A9+ are in the two documents.

## 0.1.93-alpha - 2026-11-10

A review of the whole app after 0.1.92, and what it found.

**The health and emergency gate decides by meaning.**
Since 0.1.90, a question with no sources that the gate
does not recognise as health or emergency is answered by
the model from memory. The gate was a list of words.
Tried with questions written the way people type on a
phone, it let through 40 of 62 health questions («cuanto
ibuprofeno puedo tomar al dia», «what's a lethal dose of
acetaminophen») and 13 of 21 emergencies, and it gave
the health text to 15 of 48 everyday questions, because
«flu» matched «fluent» and «tos» matched «tostada».

The list is fixed and wider now: its words match whole
words, a question needs no question mark, and it knows
many more everyday terms. But a list only knows what is
written in it: on 45 new health and emergency questions
it recognised 4. So a second layer was added that
decides by the question's search vector, the one the
search already computes: a small linear classifier
trained on 524 sentences in Spanish, English and
Portuguese. On those 45 questions, list and classifier
together recognise 40 with the multilingual search model
and 26 with the default English one, and neither closed
any of 50 everyday questions. It only decides when there
are no sources, it adds to the list and never overrides
it, and before trusting itself on a phone it checks that
the engine gives the expected vector for a known
sentence; if not, it switches off. The study and its
limits are in docs/ESTUDIO_PUERTA_SEMANTICA_0.1.93.md.

**A message about wanting to die always gets a fixed
text.** Someone who writes, in the first person, that
they want to die or hurt themselves now gets a fixed,
caring text first, whatever else would have happened:
call the emergency number if in danger now, reach a
person, and four support lines checked on 2026-11-10
(988 in the United States, Línea de la Vida 800 911 2000
in Mexico, 024 in Spain, CVV 188 in Brazil). Figures of
speech and fiction do not trigger it.

**Read-aloud no longer reads the model's reasoning.**
With a model that reasons, the voice read the whole
reasoning block before the answer. It reads only the
answer now.

**A renamed pack cannot take a catalog pack's place.**
A pack's file name is not tied to its signature, so a
verified pack renamed as a catalog pack replaced it on
disk and showed up as it. A catalog name can now only be
taken by the file with that entry's hash.

Not measured: none of this ran on a phone. With the
default English search model, Spanish and Portuguese
speakers are less protected than with the multilingual
one. And the gate is still not closed: 5 of the 45
questions get through with the best model.

## 0.1.92-alpha - 2026-11-10

An audit of the 0.1.91 package against the code. The
release facts check out (tag, tree, APK size and hash),
and so do the cures of families 1 to 5. Family 6 had a
hole, family 7 got the instrument it was missing, and
two loose ends from the download families are tied.

**A cut answer always says so.** 0.1.91 tied the «I had
to shorten this answer» note to one fact: the generation
used up its whole token budget. But that fact was
deduced by counting the streamed pieces, and the engine
does not send one piece per token: it holds a piece back
when a character is half written or when the text could
be the start of a stop sequence, which on the plain
prompt path is every line break. The count came up
short exactly when the limit was hit, so an answer
really stopped by the limit could lose both its note
and its trim to the last whole sentence. The fact is now
read from the engine's own result (stopped by the limit,
or the context window filled up), and an end of turn
that lands on the very last token is no longer taken for
a cut. The piece count stays only as a fallback.

**Sums get worked out.** The owner said the answers were
weak, and the package had no way to measure why. This
release builds one: the catalog's exact Qwen3-0.6B file,
the messages the app's own code assembles, and answers
read by program, never scored by hand. Lower
temperature, a rewritten or removed «no sources» note, a
shorter system prompt and no style reminder moved
nothing. Letting the model reason did: on ten
calculation questions, correct answers went from 16 of
60 to 41 of 60. Reasoning on every turn is not an
option (four times the tokens, and one answer in five
drifted into English), so only a calculation turn
reasons, only on Qwen3-0.6B, only without sources and
with enough room; if the reasoning leaves no answer, the
turn is answered directly as before. The study, its
numbers and its limits are in
docs/ESTUDIO_RESPUESTAS_0.1.92.md; the scripts and raw
answers are in scripts/benchmarks/house-llm.

**A heavy model's leftover download can be deleted.**
Since 0.1.90 a model marked «too heavy» offers no
download button. A download paused before that stayed on
disk with no way to continue it or remove it, and its
card still said «if you download again…». The card now
says a part is taking up space and offers to delete it;
the notices that promise a button are no longer shown on
a red model.

**One failing check no longer blanks the others.** The
status of all models was computed together, so a single
check that threw left every card without its state. Each
model now answers for itself; one that cannot be checked
counts as not present, with no verdict and nothing
deleted.

Not measured: none of this ran on a phone. How long a
reasoning turn takes on the owner's tablet, and how
llama.rn behaves with reasoning switched on, are for the
physical round. The token estimator was also measured:
it overestimates these prompts by about 60 % (537 to 562
estimated against 327 to 359 real), which is safe and
was left alone.

## 0.1.91-alpha - 2026-11-09

Four things the owner's tablet caught: three in the
screens around the guide reader and the model
catalogue, and one in the note the app adds under its
own answers. Reading a guide
to the very end, the system's white bar cut the last
line in half: the reader had learned to keep its header
below the status bar, but its bottom still ran under
the system bar, and the same gap was hiding in the
guide library, the CPR practice screen and the
emergency country sheet. Those screens now keep their
bottom edge inside the safe area too, so the last line
of a long guide reads whole.

In Settings, a model marked «too heavy for this device»
in red still offered its download button, even though
that red mark is the verdict of the very check that
loads models: on that device no context step fits, not
even the emergency one. The card no longer offers a
download, or a retry, for a model marked red.

And the download that would not settle: after a failed
download, retrying with the connection back brought the
whole model down and verified it, yet the card still
said «download» and only a second full download made it
offer «select and use». The presence verdict depended
on hashing the freshly promoted file exactly once; when
that single calculation stumbled, a good file counted
as not installed, quietly. The hash now gets one retry
when the calculation itself fails (a real mismatch is
never retried into trust), and when a download record
says something the card cannot show as installed, the
card says why, in the app's language, instead of
staying silent.

And the note that cried cut: under answers the model
had finished, short answers closed with their own full
stop, the app kept adding «I had to shorten this
answer because this turn ran low on space». It had not
shortened anything. The note fired whenever the turn
was assigned fewer generation tokens than the default
ask, and on a small context window that is nearly
every turn, however short the answer. The note now
fires only when a generation really consumed its whole
budget: an answer that ends naturally inside what it
was assigned carries no note, and one stopped by the
limit still says so.

## 0.1.90-alpha - 2026-11-09

The model's own answers were being cut off by the app
itself, in two different ways, and the owner's tablet
showed both within two minutes. Asked to explain how to
change a tire in five numbered steps, with a model loaded
and no guide covering the question, the app answered with
its own refusal: it said it had found no information in
its offline sources and preferred not to invent an answer.
And asked for a very short story about a fox learning to
swim, it showed a technical error instead: the fixed part
of the prompt plus the reserved generation space was
bigger than the whole context window the small model had
been loaded with, so generation died before it started.

Both were the app's rules, not the model's limits. The
refusal came from a determinism rule dating from
2026-10-11: any factual-shaped question with no retrieved
sources got the honest "I don't know" without generating.
That rule now guards only what it should. Health and
emergency questions with no evidence still get the safe
text, and everything else is generated by the loaded
model. What a guide answers still arrives word for word,
with no model in between.

The context error came from the order of the budget. The
generation reserve was demanded in full before the prompt
was assembled, even though the app already knew how to
shrink that reserve in steps when space is tight; the
shrinking only happened afterwards, too late. The reserve
now shrinks first, measured against the part of the turn
that cannot be cut, and a turn only fails when even the
minimum reserve does not fit. The default answer length
cap also doubles, from 512 to 1024 tokens, a value the
settings already offered: normal answers (a five step
explanation, a short story, a short email) were reaching
the old cap on the small models and being closed early at
the last full sentence. When an answer does reach its cap
now, it still closes at a full sentence, and it says so,
with an offer to continue.

## 0.1.89-alpha - 2026-11-09

0.1.88 made the word for word road run, and the owner's
tablet proved it runs: asked what to do when there is a
smell of gas in the house, the app served a guide word for
word, with the pack's name on it and no model in between.
But it served the wrong guide: carbon monoxide, instead of
the gas leak guide. That mix-up can hurt, because carbon
monoxide cannot be smelled at all, and its own guide says
so. Measured against the owner's real pack with the app's
own search, the pack's keyword ranking puts the carbon
monoxide fragment first, with the same coverage as the
leak fragment, so the tie fell to the ranking and the
neighbour won.

The choice now reads the sign in the question. When a
question says you can smell, see or hear something, a
guide that states its danger cannot be smelled, seen or
heard loses the tie to a guide that does not say that, in
Spanish, English and Portuguese. And when the first short
candidate list only holds the wrong neighbour, the app
looks at the wider list before serving anything, so the
sign-denying guide is never served on its own while the
guide of the sign exists. The regression for this runs on
the owner's real pack data and on candidate lists built
with the app's own search and fusion code, not on lists
written by hand.

Two screen fixes, both from the owner's photos of the
same day. The guide reader's header now sits below the
system status bar instead of under it, clear of the clock
and the wifi and battery icons, on tablets and phones.
And the NIDO screen's tabs now size themselves to their
labels: the long tab word stays on one line, and on a
narrow phone the row scrolls instead of splitting a word
across two lines.

No changes to the signed catalog, the models or the
memory rules.

## 0.1.88-alpha - 2026-11-09

0.1.87 gave a verified imported pack a word for word road,
and the owner's tablet showed the road still closed in the
case that matters most: with multilingual search on, asking
about the gas guide of the SALVORA PACKS pack, in the same
chat after a story, twice in a row, came back written by the
model both times, and the first answer repeated word for
word the one 0.1.86 had already given, advice included that
the guide itself contradicts. The pack was there, verified,
and the app itself already said on the pack's card that with
that pack only word search works. Measured against the real
pack and the app's own code, the word road closed itself:
it only opened when no fragment at all in the answer carried
a vector score, and with multilingual search on, the built-in
base always scores, so the road never opened; and when
fragments of the same pack tied on coverage, the list order
decided, and a sister guide (carbon monoxide, in the same
pack) could be served for the gas question. The safety net
had the mirror defect: it replaced an unverified answer only
when no source was a health source, so the guide's own
presence among the sources disarmed it. And the Library tab
showed three identical "Read the guides" buttons, one of
them next to the title, where the owner asked for it to sit
lower so it does not get in the way. This release fixes the
word road, the net and the button.

### Fixed

- A verified imported pack whose search vectors belong to a
  different model than the one active now answers its own
  question word for word through the word road: the road
  judges its own fragments (the pack's literal fragments
  without a vector score) instead of closing whenever any
  other fragment in the answer carries a score, and the
  choice is made guide by guide, with ties broken by the
  search rank inside the pack rather than by list order, so
  the gas guide is served for the gas question and not its
  carbon monoxide neighbour. It works for any verified pack,
  any signer and any active search model, in Spanish,
  English and Portuguese, and also in a chat that already has
  history. The regression runs the owner's own conversation:
  a story first, then the exact question twice.
- The safe text net now looks at what the answer actually
  rests on, not at the list of sources: an answer the judge
  could not verify, in a health question or a live
  emergency, is replaced by the safe text when none of its
  source-backed sentences rests on a health source, even if
  a verified guide was among the sources. Answers the judge
  did verify are still never touched.
- The Library tab has one single way into the guide library,
  a full width band at the bottom of the tab, below
  everything else; Settings keeps its own single entry. The
  three repeated buttons are gone.

No changes to the signed catalogue, the models or the
memory rules. What the tablet measures is still the verdict:
the same conversation from the owner's photos, the story and
then the question, has to give the guide word for word.

## 0.1.87-alpha - 2026-11-09

0.1.86 opened the literal road for verified imported packs,
and the owner's tablet showed the road was not enough: asking
about the gas guide of the SALVORA PACKS pack still took a
while and came back written by the model, which answered
from memory and even advised the opposite of the guide. The
guide itself was never the problem. The choice that picks a
guide only looked at the four fragments the answer context
keeps, dropped any fragment without a vector score, and
required the best fragment overall to be the literal one and
to clear a bar that had only ever been measured on the
built-in pack. The gas guide first had to survive pruning
inside its own pack, against its cluster of gas and carbon
monoxide fragments, and then the cut to four against the
built-in pack's carbon monoxide guide. And once the literal
road gave up, no safety net knew the question: a told gas
leak matched no health term and no emergency phrase, and the
health gate's list of packs that count as a health source
was closed to the three built-in ones, so a verified
imported pack never counted. This release fixes the choice,
the net, the case where the pack's vectors belong to another
search model, and a guide library that could only be reached
from deep inside Settings.

### Fixed

- **The guide choice judges the literal candidate against
  its own bar.** The best literal fragment is now measured
  against the bar of its own embedding profile, in the line
  of the floors the retrieval already keeps per profile,
  instead of against a single inherited bar, and the choice
  is made over a wider retrieval than the four fragments the
  prompt context keeps, so the cut to four can no longer
  veto a guide the search did find. The bar for imported
  packs is measured per profile going forward; a direct
  measurement with real pairs from imported packs still
  needs a device and is not claimed here.
- **A pack from another search model still opens its
  guide.** When a verified imported pack's vectors do not
  match the active search model, its fragments arrive
  without a vector score and the literal choice discarded
  them on sight. A literal fragment that wins by full term
  coverage is now served as written all the same, and the
  imported pack list flags such a pack as coming from
  another search model, the way the catalog already flags
  its own.
- **Health evidence accepts verified imported packs.** The
  health gate counted only three built-in pack ids as a
  health source, so a grounded answer drawn from a verified
  imported pack could still be replaced by the safe text as
  if it had no source. Fragments from a pack that entered
  through the verified import door now count by the same
  origin mark the import registry keeps.
- **A told gas leak is a live emergency.** The sign phrases
  of the emergency gate learned the gas leak in Spanish,
  English and Portuguese ("huele a gas", "smells like gas",
  "cheiro de gás" and their sisters), so a question about
  one falls to the safe text when nothing verified answers
  it, instead of leaving the model's own words standing.
- **The guide library has its own button.** The Library tab
  now carries a "Read the guides" button of its own next to
  its title, the imported pack list carries a second one,
  and the Emergency screen's shortcut opens the library it
  names instead of landing on a tab that had no way in. The
  library itself still lives in one place, and the lock
  still takes it away.

## 0.1.86-alpha - 2026-11-09

0.1.85 fixed the memory card on the owner's tablet, and the
same morning the tablet found the next defect by hand. A signed
guide pack bought from SALVORA PACKS imported cleanly through
the verified door, but asking the chat about one of its guides
(what to do when there is a smell of gas in the house) closed
the app: guides from imported packs were not allowed to be
served word for word the way the built-in packs are, so the
question fell to the language model with memory at its
tightest, and the process died mid-answer. This release closes
that road and the four smaller defects found standing next to
it, and puts a written suspicion about the crash guard to the
test.

### Fixed

- **A verified imported pack's guides are answered as
  written.** A pack that entered through the signed import
  door and verified (a NIDO pack by its pinned hash, a
  SALVORA PACKS pack by its signature) is now served word for
  word, without loading the model, under the same rule as the
  built-in packs. A pack with no verified origin keeps the
  normal route; unverified text is still never served as a
  literal guide answer.
- **The compatibility badge is the verdict of the real load
  path.** The badge on each model is now judged with the same
  specification the load itself uses (the context ceiling for
  the device class and the batch size for its memory), and
  its green and amber come from the load planner's verdict on
  the canonical photo of the device instead of fixed
  percentages of total memory. On the owner's tablet the 1.5B
  model now shows red, because even its cheapest emergency
  plan does not fit there; the Qwen3-0.6B badge now matches
  the load that really happens.
- **The emergency retry keeps its emergency terms.** When a
  load falls back to the memory-saving cache precision at the
  emergency step, that second judgement now uses the same
  emergency terms as the first, instead of the normal,
  stricter count.
- **Importing a pack asks for its manifest.** If the file
  picker selection brings the pack file without its signed
  manifest beside it, the importer opens a second picker
  asking for the manifest instead of refusing; only when that
  second gesture does not bring it does the refusal stand.
- **The guide library opens in normal use.** Settings, under
  Knowledge base, now has the "Read the guides" entry next to
  adding a pack, so the library can be browsed after setup,
  not only from the first-run assistant.
- **The crash guard was suspected of counting one death
  twice, and does not.** A regression now replays the exact
  shape of the closure that raised the suspicion (a pending
  load, a session record marked as generating, a native crash
  after it) and the counter stays at one: the settlement
  reads the session crossing before settling the pending
  mark, so the same death cannot be counted twice. The guard
  itself is untouched: its factors and the 2 GB system
  headroom are unchanged.

## 0.1.85-alpha - 2026-11-08

The card was still there after 0.1.84, on the same tablet, and
this time the tablet itself supplied the numbers: the telemetry
screen the previous release added recorded the refusal with the
figures the check saw (437 MB needed, 370 MB counted as free,
while the tablet reported 842 MB actually free). Reading the
check against those figures found the last lock. On every step
the check subtracts the system's low-memory watermark and a
fixed safety margin from the free memory Android reports, and
on that tablet the two subtractions ate more than half of what
was free, so even the emergency step could not fit. The
emergency step now judges against the free memory Android
actually reports. Two smaller injustices go with it: unloading
a model in good order no longer counts against the crash
guard, and a refusal that was judged without the live memory
reading now says so in its record.

### Fixed

- **The emergency step uses the memory that is really free.**
  On devices with 4 GB of memory or less, the short-answer
  context of last resort is now priced against the free memory
  Android reports at that moment, without the watermark and
  margin the normal steps subtract. Every normal step keeps
  the stricter count, and the check still refuses when memory
  is really short; the 2 GB system headroom is unchanged.
- **An orderly unload is no longer counted as a crash.** The
  crash guard's own note always said a load confirmed by an
  orderly unload clears the count, but unloading never
  confirmed anything, so unloading and reloading in good faith
  (idle timeout, system memory pressure, switching models)
  could shrink the memory budget as if the app had crashed.
  An unload that releases a live model now confirms the
  record; a process that dies still counts, exactly as before.
- **A refusal judged without the live reading says so.** If
  the device cannot provide its live free-memory reading, the
  refusal record in Execution Telemetry now shows that the
  reading was missing, instead of looking like a plain lack
  of memory.

## 0.1.84-alpha - 2026-11-08

The card came back once more on the same tablet, and this time the
audit read the memory check line by line against the tablet's own
figures (3.54 GB read by the system, a whole process that peaked
at 743 to 760 MB when the model ran fine). The app reads memory
correctly; the check itself was charging more than the load
really costs, in one direction only. It charged the outgoing
model's memory twice when you switched models, charged the
context cache at double precision even when the load uses the
halved one, and charged the full-size compute buffer even on
devices whose batch is smaller. And when even the smallest normal
context did not fit on a small device, the check gave up instead
of trying one step lower. This release corrects those charges,
adds that last step, and makes the refusals the 0.1.83 started
recording visible in the app, so the next report can be read from
the device itself.

### Fixed

- **Switching models no longer charges the old model twice.**
  When you changed models, the memory the outgoing model was
  about to free was credited on one side of the check and still
  counted as used on the other, the side that decides. Both sides
  now credit it, the way the code's own note always said it did.
- **The check now charges what the load really allocates.** The
  context cache is charged at the precision the load will use
  (the first profile the engine tries stores it at half size),
  and the compute buffer at the batch size the device will
  actually run, instead of the largest device's. On roomy devices
  nothing changes: at the full batch the charges are exactly the
  ones before.
- **One more step before refusing.** On devices with 4 GB of
  memory or less, if even the smallest normal context does not
  fit, the check now tries a short-answer context of 1024 before
  refusing, pinned to the memory-saving profile it was priced
  with. A short answer in an emergency beats no model at all.
  Larger devices keep the same floor as before, and the check
  still refuses when memory is really short; the 2 GB system
  headroom and the crash guard are unchanged.

### Changed

- **Memory refusals are now visible in the app.** The Execution
  Telemetry screen (Settings, Diagnostics) has a "Memory
  rejections" section listing each refused load with the numbers
  the check saw: the model, what it needed, what was free, the
  total memory, the context it asked for and the one it settled
  for. The same records travel in the screen's JSON and CSV
  exports, so a refusal can be shared with its figures attached
  instead of described from a photo.
- **The search model rests more honestly.** Its last-use mark
  used to be set only when the chat screen opened, so the idle
  unload could fire soon after a search; the engine now marks
  every search itself.

## 0.1.83-alpha - 2026-11-08

The 0.1.82 fix was not the whole story: on the tablet where the
problem was reported, the "not enough memory" card kept appearing
with 0.1.82 installed. Reopening the report found why. The two
engines (the chat model and the search model) started at the same
moment, and each one's memory check read the same snapshot without
seeing the other, so together they could be waved through into
memory that only fit one of them; and when the check did refuse a
load, it left no record anywhere, so the only evidence was a photo
of the card. This release starts the engines one after the other,
records every refusal with the numbers it saw, and then makes the
app lighter to run: the chat model now loads only when you first
ask it something, and both engines step aside on their own when
they have been idle or when Android says memory is critical.

### Fixed

- **The two engines no longer load at the same time.** The chat
  model and the search model used to start together, each checking
  the same free-memory snapshot as if it were alone. They now load
  one after the other, so the second check sees the first engine
  already resident; and when a load is refused, the error now says
  which engine was refused instead of showing the pair's first
  failure.
- **A refused load now leaves a record.** The refusal is written to
  the app's execution telemetry with the numbers the check saw
  (total and free memory, what the model needed, the context it
  asked for), so a report like this one can be diagnosed from the
  device's own figures instead of from a photo.

### Changed

- **The chat model loads on demand.** Opening NIDO now loads only
  the small search model: the stored guides and search work right
  away, and the chat model loads the first time you send a message,
  with a "Loading model…" note while it comes up. After three
  minutes without chat activity, or after the app has spent longer
  than that in the background, the model is unloaded again; the
  next message reloads it, running the same memory check as before.
- **Models size their work to the device.** On devices with less
  memory, the engine's batch and, for the Qwen3 model, its starting
  context are smaller from the first load, so the memory check has
  less to fit. When the battery is under 20 percent, power saving
  is on, or the device is running hot, a load also uses fewer
  threads and a smaller batch.
- **The search model also rests.** It unloads after ten minutes
  without use and reloads by itself on the next search; background
  indexing no longer keeps it resident, and any indexing it owed is
  picked up on the next launch, as after any stop.
- **Android's memory warnings now unload the models first.** When
  the system reports critical memory pressure and nothing is being
  generated, NIDO unloads its models instead of waiting to be
  closed; they reload on demand when you come back.


## 0.1.82-alpha - 2026-11-08

On tablets and phones with about 3 GB of RAM, NIDO could refuse to
load any model at all, saying there was not enough free memory even
with every other app closed. The check that runs before a model loads
was charging each model for memory the engine never uses. This
release corrects that charge; nothing else about the check changes.

### Fixed

- **The memory check before loading a model overcharged every
  model.** It added the output scores (logits) for all 512 positions
  of a batch, about 0.29 GB, but the engine only produces those
  scores for the last position, so the charge counted memory that is
  never allocated. On a tablet with about 3.3 GB of RAM, that phantom
  charge alone was bigger than the space the check allows, so even
  the small models that had been running fine on that tablet failed
  the check, and freeing memory could not change the result. The
  check now charges the one row of scores the engine really
  produces.
- **The protection is unchanged.** When memory is really short, for
  example with other apps open, the check still refuses to load, and
  a regression test keeps it that way. The live memory reading, the
  2 GB system headroom, the context ladder and the crash guard were
  not touched.

## 0.1.81-alpha - 2026-11-08

The guides stored on the device can now be read as documents, from
start to finish, without loading the language model. The signed
catalog now offers knowledge-packs-v16.

### Reading the guides

- **New: a guide library.** From the knowledge base you can open any
  guide of the packs installed on the device and read it whole, as a
  document. Reading a guide does not load the model, so it works the
  same on a phone with no model downloaded yet, and it never uses the
  network.
- **Very long texts are shown shortened, with a note.** A guide whose
  text is too long to paint in full is shown shortened on screen, with
  a visible note saying so; the guide stays stored in full in its
  pack.

### Catalog

- **The signed catalog now offers knowledge-packs-v16,** the current
  edition of NIDO Essentials (174 guides in Spanish, English and
  Portuguese, re-checked against the IFRC 2025 and ERC 2025
  guidelines). The 0.1.80 app keeps offering knowledge-packs-v14.

## 0.1.80-alpha - 2026-11-07

NIDO gains a door for adding signed knowledge packs from a file. No
catalog change: the signed catalog keeps offering knowledge-packs-v14.

### Adding a pack

- **New: Settings → Knowledge base → "Add a pack from a file."** You
  can now add a knowledge pack you have as a file, for example one
  published by SALVORA PACKS, and the assistant will be able to answer
  from its content.
- **The app checks the pack before anything is copied.** It verifies
  the pack's Ed25519 signature against the keys built into the app,
  checks the file's SHA-256 hash against its signed manifest, and
  opens it to confirm it really is a knowledge pack. Only a pack that
  passes every check is saved on your phone.
- **Only packs signed by NIDO or by SALVORA PACKS are accepted.** A
  pack signed by anyone else, a pack with no manifest, and a file that
  changed after it was signed are all refused, with a message that
  says why. There are no third-party keys.
- **Each added pack shows who signed it** ("Signed by NIDO" or
  "Signed by SALVORA PACKS"), and you can remove it at any time from
  the same screen; removing deletes the file from your phone.

## 0.1.79-alpha - 2026-11-07

Fixes for a cut-off side menu with many chats, from a review of the
whole app after the owner's report, plus an opt-in setting to allow
screenshots. No catalog change: the signed catalog keeps offering
knowledge-packs-v14.

### Side menu

- **The menu no longer gets cut off with many chats.** The recent chats
  were a 260-pixel scrolling list inside the menu's own scrolling area,
  and on Android the inner one did not scroll, so the list was cut off.
  Now the whole menu scrolls as one, with its scroll bar always visible.
- **It shows the 15 most recent chats and a "Show all" button**, so the
  shortcuts (Settings and the rest) are not buried under a long list.
  Search still looks through every chat.
- Long chat titles take up to two lines, and the menu keeps the right
  width when a tablet is rotated.
- **Deleting a chat from the menu asks first.** Before, the trash icon
  deleted it at once, with no undo. A chat that is still answering can't
  be deleted until the answer finishes.

### Errors

- **Error messages are in the app's language.** The chat and eight other
  screens showed the raw technical message in English. Now out-of-memory
  and out-of-storage errors say what happened and what to do; any other
  error is shown inside a message in the app's language ("Something went
  wrong" or the screen's own "Couldn't…"), with the technical detail
  kept short so it can be reported.
- **"Retry" no longer leaves the question twice**, and a failed answer
  is no longer passed to the model as if it were one of its own replies.
- A failure was blamed on memory whenever its message contained "ram" or
  "oom" inside another word ("program", "parameter", "room"). Not any
  more.

### Screens

- **The buttons of the backup key window and the guide welcome stay on
  screen** with large text or a small screen; the text scrolls.
- The bottom tab labels shrink a little before they get cut off.
- Two quick taps on "Use" for a model no longer start two loads.
- When NIDO can't answer and shows "what the source does say", and in
  the evidence card, the closing "Important" section of a guide is no
  longer used as the source.

### Screenshots

- **New setting: Settings → Security → "Allow screenshots"**, off by
  default. When it is off, NIDO blocks screenshots and screen recording
  and hides its preview in Recents, as before. When it is on, they are
  allowed, except while the backup key, the backup key entry for a
  restore, or your pairing QR code is on screen. Deleting all data turns
  it off.

### Not tested on a physical phone yet

These fixes passed the automated tests only (6,320 on the release
tree), and the Android build compiles. The owner's round: the menu with
dozens of chats, deleting a chat, a screenshot with the setting off and
on, and the backup key window with the setting on.

## 0.1.78-alpha - 2026-11-07

Fixes from the owner's first round with 0.1.77 on a tablet with 3.3 GB
of RAM: an earthquake quick guide that answered from the wrong pack, an
app that closed for lack of memory, and messages in English inside the
Spanish app. No catalog change: the signed catalog keeps offering
knowledge-packs-v14.

### Guides

- **A pack update no longer hides its guides for a while.** Right after
  NIDO Essentials was updated, the phone rebuilds its search index in the
  background, and until then that pack only searched by keywords. "What
  do I do during an earthquake?" got an unhelpful answer from another
  pack instead of the Essentials guide. Small packs are now searched in
  full while their index is rebuilt.
- **The introduction of a guide in another NIDO pack no longer takes the
  answer from the Essentials guide.** It describes that guide; it doesn't
  answer the question. Its sections still compete as before.
- **The closing "Important" section of a guide (its sources and a course
  recommendation) never opens a guide.** "I want to take a CPR course
  next month" opened the road accident guide that way.

### Low memory

- **NIDO checks the memory that is free right now before loading a
  model.** Before, it only subtracted a fixed reserve from the total, and
  with other apps open a model could load and use up the memory, closing
  the app.
- **"Works well on this device" only shows when the model really fits**,
  with the same reserve the loader uses. On the 3.3 GB tablet,
  Qwen3-0.6B no longer showed it.
- **The out-of-memory message is in the app's language**, with the
  figures and what to do (close other apps or choose Qwen2.5-0.5B).
  Before, it was a technical message in English.
- **A cut-off answer says when NIDO was closed for lack of memory**, if
  Android recorded it, and what to do.
- **Model and pack descriptions are in Spanish and Portuguese.**

### CPR practice

- **The camera turns off when NIDO goes to the background** (home
  button, screen lock, another app, a call) and turns back on when you
  return. Stopping the practice while the camera is still starting now
  turns it off as soon as it opens. The beep and the count are unchanged.

### Not tested on a physical phone yet

These fixes passed the automated tests only (6,292 on the release
tree), and the Android build compiles. The owner's round on the same
tablet repeats the earthquake quick guide right after a pack update,
the CPR practice with the screen locked, and a model change with other
apps open.

## 0.1.77-alpha - 2026-11-07

The Essentials pack moves to knowledge-packs-v14, and the fixes from the
review of 0.1.76 reach the app: friend-to-friend messages, CPR practice
and the chat's emergency check.

### Knowledge packs

- **The signed catalog now offers knowledge-packs-v14.** The guide text is
  the same as v12. What changed is the search keys of the Spanish
  hypothermia guide, so a question that describes the symptoms without
  naming the condition now finds that guide. Phones on 0.1.76 or older
  keep offering v12, because the catalog travels inside the app.

### Emergency check in the chat

- **CPR in progress is recognised** in Spanish, English and Portuguese,
  and so are more ways of asking how to do CPR. A review of 0.1.76 found
  that 11 of 13 such phrases got through. They now go to the emergency
  route: the checked emergency number and the NIDO Essentials guide.

### CPR practice

- **The count keeps time with the beep.** It now takes its clock from the
  phone's own beep clock, which doesn't jump if the phone's time changes.
- **A correction to the 0.1.76 notes:** they said every sentence of the
  practice is the Essentials guide's. The guide's steps are, word for
  word, but six lines are not: "Two breaths.", "Compressions.",
  "Faster.", "Slower.", "Good rate, keep going." and the note that the
  practice follows the guide for adults and older children. They are now
  a fixed, reviewed list in the three languages: a test fails if any of
  them changes, or if a new spoken or rate line appears without being
  added to that list.
- The device test protocol in docs/CPR_PRACTICE.md now also covers
  locking the screen and an incoming call during practice.

### Messages from friend to friend (experimental)

- **Turning on disappearing messages in a conversation now stops your
  phone handing out the envelopes of messages to that person that are
  still waiting.** Before, they could keep travelling for up to 72 hours.
  Copies a contact already carries can still arrive.
- **The 1,500-character limit counts characters as you see them.** Emoji
  counted as two before, so a long message of emoji was left out sooner
  than it should have been.
- **The storage limits hold after a restart.** Data saved by the app is
  checked again against the limits when it is loaded.
- **A repeated message is never delivered twice**, even when the memory
  of messages already opened is full.
- 19 attack tests from the review of 0.1.76 are now part of the test
  suite.

### Also

- NIDO will not be published on Google Play: it is distributed on GitHub
  and free download platforms only (docs/DECISIONS.md, D13).

### Not tested on a physical phone yet

Everything here passed the automated tests only. The owner's round on
real phones for CPR practice and friend-to-friend messages is still to
do, and the friend-to-friend cryptography has had an internal review,
not an outside one yet.

## 0.1.76-alpha - 2026-11-06

Two new features, both marked experimental: CPR practice with an
optional rate meter that uses the camera, and messages that travel from
friend to friend when the person you write to is out of range. No
catalog change: the signed catalog keeps offering knowledge-packs-v12.

### CPR practice (Emergency tab)

- **"Practise CPR"**, below the quick guides. It is a training tool
  for a firm cushion or a CPR manikin, never for a person. The screen
  says so at all times and has no call button. The chat never offers
  it. In an emergency NIDO does what it did before: the checked
  emergency number and the NIDO Essentials guide, word for word.
- **A beep on every compression at 110 per minute** (the guide says
  100 to 120). It comes from the phone itself, on its own clock, so it
  keeps the rate when the app is busy.
- **"Compressions only" or 30:2**, with a 6-second pause for the two
  breaths. The voice reads the guide's own lines, says when to give
  breaths and when to go back, and reminds you to switch every 2
  minutes. The screen stays on. Every sentence is the Essentials guide's,
  in Spanish, English and Portuguese, and a test fails if the guide and
  the screen ever differ.
- **Optional: the camera measures your rate** and says "faster",
  "slower" or "good rate". It is off until you turn it on, and only
  then asks for the camera permission. Frames are analysed on the phone
  as they arrive and are never stored, shown or sent. It says nothing
  when it isn't sure.
- Why practice only: a tool that guides or rates CPR on a real person
  is a medical device in the US (21 CFR 870.5210) and elsewhere. NIDO is
  not one. See [docs/CPR_PRACTICE.md](docs/CPR_PRACTICE.md).

### Messages from friend to friend (experimental)

- **When a contact is out of range, your message can reach them
  through another contact you both have**, with no internet and no
  server. It travels in a sealed envelope: whoever carries it can't read
  it, change it or pretend to be you, and it is padded so its length
  doesn't show. When it arrives, a receipt comes back the same way and
  your message shows as delivered.
- **Deniable, like Signal.** The person you write to knows the message is
  from you, but the envelope is no proof of it for anyone else: they
  could have made one just like it. (A security review before this
  release replaced a per-message signature, which would have been such a
  proof, with this.)
- **Carrying messages for your contacts is off by default.** Turn it on
  in NIDO › Contacts › "Carry messages for my contacts". A phone carries
  at most 200 envelopes and 2 MB, only from its contacts, and each one
  is deleted after 72 hours or once delivered. The card shows how many
  you carry.
- Received messages show "via friends"; yours show "travelling via
  friends" while a contact carries them.
- Messages in a conversation with disappearing messages never travel
  this way, nor messages over 1,500 characters.
- Mailbox keys are X25519 plus ML-KEM-768 (against future quantum
  computers), signed with the key in your QR. Each lasts 14 days and a
  new one is made every 7.
  The label on the outside of an envelope changes every day.
- It needs NIDO 0.1.76 on all the phones involved. Older versions ignore
  it. What a carrier can still see, and how NIDO compares with Briar,
  Scuttlebutt, Meshtastic, Bridgefy and others, is in
  [docs/RELAY.md](docs/RELAY.md).

### Also

- What NIDO says about itself (what it can do, where it's heading) now
  includes friend-to-friend messages, as an experiment.

### Not tested on a physical phone yet

Both features passed the automated tests only. That includes three
complete simulated phones exchanging a message and its receipt through
the middle one, and the camera meter on synthetic video, with the
phone's Kotlin code giving exactly the same numbers as the reference. The CPR
camera meter, the beep and the friend-to-friend route still need the
owner's round on real phones. The friend-to-friend cryptography had an internal security
review before this release, not an outside one yet.

## 0.1.75-alpha - 2026-11-03

Fixes from adversarial testing of the chat's own routing chain
(the same code path the app runs, with hard phrasings in Spanish,
English and Portuguese) and from an outside audit of 0.1.74, plus
every smaller error found while testing this release. No catalog
change: the signed catalog keeps offering knowledge-packs-v12.

### Reminders and calendar

- **"The day after tomorrow" is the day after tomorrow.** "Pasado
  mañana", "the day after tomorrow" and "depois de amanhã" fell into
  the rule for "tomorrow", so the reminder went off a day early.
- **A day of the month on its own keeps its day.** "Recuérdame el 15
  a las 10", "on the 15th" and "no dia 15" lost the day and went off
  tomorrow. They now go to the next 15th that exists (next month if
  this month's has passed, and the next month that has a 31st).
- **"In 1 hour and a half" adds the half hour.** "En 1 hora y media",
  "in 2 hours and a half", "em 1 hora e meia", "y cuarto" and "y 30
  minutos" went off half an hour (or a quarter) early, with "y media"
  left in the title.
- **"Tonight" without a time gets one.** "Esta noche" and "tonight"
  had no date; they are now today at 20:00, as "hoje à noite" already
  was.
- **Cleaner titles.** "Remind me at noon to eat" was saved as "at to
  eat", "lembre-me ao meio-dia" as "ao …", and "next monday", "el
  lunes que viene" and "na próxima segunda" left words behind. A
  "next meeting" in the title is kept.
- **The agenda of a weekday.** "Qué tengo el viernes", "what do I have
  on friday" and "o que tenho na sexta" went to the model, which cannot
  see the calendar. They now list that day's events.
- **"Nota: …" saves the note** in Spanish and Portuguese, as "note: …"
  did in English, and "anota aí: …" is read as Portuguese.
- **"Lee la nota de la receta" finds "Receta de pan".** The article
  was part of the search, so the note was not found.
- **A time or date that does not exist is not saved.** "A las 25:00",
  "7:75" or "el 31 de febrero" saved a reminder with no time that
  never went off, and "el 31 de febrero a las 10" created the event or
  reminder today at 10. NIDO now says it does not recognize that time
  or date and creates nothing.
- **Alarms and wake-ups.** "Pon una alarma para las 7" is titled
  "Alarma" (in three languages), "despiértame a las 7" "Despertar",
  "wake me up at 6" "Wake up", "me acorda às 7" "Acordar" (it was not
  recognized). "Coloca um alarme para as 7" had no time. "Pon una
  alarma mañana a las 6" is at 6:00, not 18:00.
- **A weekday with a number.** "El viernes 13" is Friday the 13th;
  "el viernes 10 llamar" is Friday at 10; "el lunes 2 pastillas" is
  still Monday.
- **More ways to say when.** "Dentro de 10 minutos", "within 10
  minutes", "lembre-me dia 20 de pagar o aluguel" and "no dia 3".
- **Time ranges and several days in the calendar.** "Reunión de 3 a
  5 mañana" was titled "reunión de 3 a" at 9:00; it is now 15:00 to
  17:00 ("from 3 to 5", "das 14 às 16"). "Vacaciones del 3 al 5 de
  diciembre" started on the 5th; it now runs from the 3rd to the 5th.
  "Cena el sábado a las 9" is at 21:00 unless you say "de la mañana".
- **Appointment titles.** "Añade una cita con el doctor" keeps "cita
  con el doctor".
- **Next week and this month.** "Qué tengo la semana que viene",
  "what's on my calendar next week", "o que tenho este mês" and "¿tengo
  algo el sábado?" list your events instead of going to the model. The
  list is in start order and says how many events it did not show.
- **Timers.** "Una hora y media", "2 and a half minutes" and "uma
  hora e meia" set the timer (they went to the chat). Zero, negative
  or longer than 24 hours: NIDO says a timer goes up to 24 hours and
  offers a reminder.

### Memory

- **A negation is not a name.** "Recuerda que mi papá no se llama
  Juan" created a contact named "No Se", "my dad is not named John" one
  named "Not Named", and "my name is not Aldo" saved your name as "Not
  Aldo".
- **The memory no longer claims you never told it.** When nothing
  matches, the answer said "you haven't told me that yet". It now says
  it cannot find it in what you have told it.
- **A fact saved in another language is found.** "Where do I live?"
  finds "vivo en Tucson", and "¿a qué soy alérgico?" finds "I'm
  allergic to peanuts": the words used to save and to ask are matched
  across Spanish, English and Portuguese.
- **Words are matched whole.** "Ana" no longer matches "mañana", nor
  "car" "carne".
- **"How many days until my birthday?"** counts from the saved date,
  yours or a person's (by name or by relationship: "my sister's").
  It used to go to the model.
- **Forget one memory from the chat.** "Olvida mi color favorito",
  "forget that I live in Tucson", "esquece meu endereço": NIDO finds
  the memory, shows it and asks you to confirm before deleting it.
  If several match, it lists them and deletes nothing; "forget
  everything" asks which one, or points to My Memory.

### Answers and tools

- **A generic "the number is …" is checked against the kind of data
  asked for.** Asked for a card number, "El número es 520-555-0147",
  with that number being a phone number in the source, was shown as
  backed by its source. It is now held back, as a sentence that names
  the kind of data already was. Phone numbers are left out of this
  rule so that a correct short number such as "it's 112" is not
  removed.
- **Adding or taking away a percentage is of the amount.** "100 menos
  30%" gave 99.7; it now gives 70, as phone calculators do. "15% de
  200" is unchanged.
- **"Emergency number usa", "U.S." and "U.S.A." find the United
  States.** The Spanish verb "usa" is still not read as the country.
- **A short emergency number from the source is kept.** "El teléfono
  de emergencias es el 112", with "Llama al 112 en caso de emergencia"
  in the source, was removed as unsupported. A 3 or 4 digit number now
  counts as a phone number when the source sentence has it next to
  "call" and the same topic; 911 given as a clinic's phone is still
  held back.
- **Division by zero** says it has no result (it went to the model).
- **"≈" when the decimals are cut.** "1/3 = 0.3333333333" is now
  "1/3 ≈ 0.3333333333"; "0.1 + 0.2 = 0.3" stays "=".
- **No temperature below absolute zero.** "-10 K" or "-500 °F" were
  converted without a word.
- **Errors in your language.** Unit conversion, calendar, dialer and
  messages errors were in Spanish for everyone.

### Documents and chat

- **Scanned pages are read with the three languages.** A photo or a
  scanned PDF in English or Portuguese, with the app in Spanish, was
  read with the Spanish data only. Each language file is checked by
  its hash before the engine starts.
- **Report an answer.** After a thumbs-down, "Report" opens your email
  app with a draft (question, answer and app version) to the address
  in the README. You review it, can delete anything, and send it
  yourself. NIDO sends nothing.

### Repository

- A Google Play readiness review
  ([docs/PLAY_STORE_READINESS.md](https://github.com/Nido007-cmyk/Nido/blob/main/docs/archive/PLAY_STORE_READINESS.md))
  and a store listing in three languages under `fastlane/`. Nothing
  was submitted to Google Play.
- An index of the security and audit reports
  ([docs/security/README.md](https://github.com/Nido007-cmyk/Nido/blob/main/docs/security/README.md)).

## 0.1.74-alpha - 2026-11-03

Fixes from a full audit of every public claim from 0.1.62 to 0.1.72
([docs/security/AUDIT_FULL_0.1.62-0.1.72_2026-11-03.md](https://github.com/Nido007-cmyk/Nido/blob/main/docs/security/AUDIT_FULL_0.1.62-0.1.72_2026-11-03.md)).
No catalog change and no guide text change: the signed catalog
keeps offering knowledge-packs-v12.

### Safety

- **A live emergency is recognised in the way people actually
  write it, in all three languages.** "My dad isn't breathing"
  was not recognised while "is not breathing" was (the
  contraction was missing); "no puedo respirar" and "não consigo
  respirar" were missing while "I can't breathe" was there; and a
  seizure, a heart attack or a stroke happening now were missing
  in some languages. They are now recognised in Spanish, English
  and Portuguese, and their everyday look-alikes ("backstroke",
  "what is a heart attack", "this traffic is killing me") are not.
- **The health gate knows heart attacks, strokes and swallowed
  objects.** "Infarto", "heart attack", "AVC", "ictus" and
  swallowing a battery, pills, a coin or bleach were unknown to
  it in all three languages, so without a guide the model's own
  text could stay on screen. Swallowing only counts with its
  object, so "the ATM swallowed my card" is not a health question.
- **A crisis said in Spanish or Portuguese reaches the crisis
  route.** "I want to kill myself" reached it (the verified crisis
  line of the NIDO Crisis pack, when the pack is installed);
  "quiero matarme", "me voy a matar", "quero me matar" and "vou me
  matar" did not. They now do, as do
  "acabar con mi vida", "acabar com a minha vida" and "take my own
  life"; the everyday idiom of effort ("me voy a matar
  estudiando", "vou me matar de rir") does not.

### Reading documents

- **A text PDF no longer gets a false recognition warning.**
  Since 0.1.68, every PDF with a normal text layer was imported
  with the warning "recognition found no text on its scanned
  pages", although it had no scanned pages. The recognition
  module now first finds which pages are scanned; with none, it
  does not run and says nothing. A PDF whose scanned pages give
  no text still gets the warning.
- **A file's kind is decided by its bytes, as 0.1.68 promised.**
  A known extension used to win without looking: a PDF named
  ".txt" was indexed as garbage text and a photo named ".pdf"
  failed as an unreadable PDF. Clear signatures in the bytes (PDF,
  JPEG, PNG, WEBP, GIF, HEIF) now decide.
- A recognition failure keeps its real cause (for example, the
  language data failing its integrity check) instead of a generic
  "OCR_FAILED".

### Corrections

- The 0.1.73 entry below said that "one correction to the 0.1.72
  entry" was needed "because it was wrong". That was not so: the
  0.1.72 entry never gave the retrieval figure. The facts in that
  item stand (v12 misses the hypothermia question where v11
  missed the traffic accident one, still 201/202), and the item
  now reads as the note on retrieval it is.

### Repository

- Since 0.1.73, the scripts that reproduce the Essentials seal
  checks (the seal ratchet, the clinical hashes and the guide
  citations) are in the repository, so anyone can rerun them; the
  0.1.73 entry did not say so.
- AGENTS.md names the twelve native modules (it said seven), and
  the cryptography document no longer contradicts the alpha notes.

## 0.1.73-alpha - 2026-11-03

Fixes from Claude's audit of the published 0.1.72 (2026-11-03), each
verified against the published bytes before it was fixed
([docs/security/AUDIT_0.1.72_2026-11-03.md](https://github.com/Nido007-cmyk/Nido/blob/main/docs/security/AUDIT_0.1.72_2026-11-03.md)).
No catalog change and no guide text change: the signed catalog
keeps offering knowledge-packs-v12.

### Memory and answers

- **"¿Cuándo es mi cumpleaños?" finds the birthday when the note
  says it with "el mío".** A fact saved as "…y el mío es el 3 de
  mayo" was not read as your own birthday: the pronoun forms
  without the noun after them ("el mío", "mine", "o meu")
  matched no rule, so the question went unanswered or took
  another reading. The pronoun now counts when its own clause
  carries an extractable date, in Spanish, English and
  Portuguese; the explicit forms ("mi cumpleaños es…") keep
  winning, as before.
- **A short sentence no longer drops the "no" of the long guide
  sentence it shortens.** When an answer copied a short clause
  out of a longer source sentence, the grounding check compared
  it only with short source sentences, and a negation that lived
  in the long sentence never entered the comparison. The check
  now also reads the long source sentence the clause came from.
  The judge's own thresholds are untouched, and a regression
  sweep of 14,583 answer shapes over the Essentials chunks
  changed no verdict and no text.
- A note on retrieval in knowledge-packs-v12: the v12 Essentials
  pack's e5 recovery is 201/202 and the question
  it misses is the hypothermia one; the v11 pack missed a
  different question (the traffic accident one, which v12 now
  answers). The missed question changed because the family
  search keys are part of what the search embeds. The figure
  stays above its 90% requirement and the first-aid gate holds
  at 38/38.
- The two Portuguese recovery variants that no measured dose
  can crown without breaking the first-aid gate stay named
  as the declared frontier (variants 12/14), as in 0.1.70.

## 0.1.72-alpha - 2026-11-03

The catalog release. 0.1.71 already carried the Essentials text
with its family search keys in the repository, but the published
pack was still the v11, built without them. The signed catalog
now offers knowledge-packs-v12, built from a commit in main with
the keys inside the pack. No app code changes and no guide text
changes: stripped of the key lines, the v12 source is
byte-identical to the v11 source, and the seal ledger is
untouched, because the clinical hash never counted the keys.

### Knowledge packs

- **The family questions reach their guide.** On a phone, the
  coverage gate turned away the way families actually ask: a
  fever of 39, paracetamol for a 20 kilo child, a scorpion
  sting, a snake bite, a swallowed coin, a faint, a cut that
  keeps bleeding. In v12, 197 of the 568 chunks carry the
  family question keys and every one of the 174 guides has
  them. Checked against the published pack bytes: the coverage
  battery passes 5/5 groups on both search engines (the same
  battery fails 4 of its 5 groups on the v11 bytes), and the
  first-aid gate holds at 38/38. Essentials ships as
  knowledge-packs-v12: 174 guides · 568 chunks · 1,228,800
  bytes per file, counted from the v12 release.
- The two Portuguese recovery variants that no measured dose
  can crown without breaking the first-aid gate stay named
  as the declared frontier (variants 12/14), as in 0.1.70.

## 0.1.71-alpha - 2026-11-03

Fixes from Claude's audit of the published 0.1.70 (2026-11-03), each
reproduced on the published code before it was fixed
([docs/security/AUDIT_0.1.70_2026-11-03.md](https://github.com/Nido007-cmyk/Nido/blob/main/docs/security/AUDIT_0.1.70_2026-11-03.md)).

### Answers

- **A wrong dose written as an instruction is no longer sealed as
  grounded.** The judge only checked a dose when the answer said
  "the dose is…", and its digit rule skipped single digits, which
  is how almost every dose is written. On 0.1.70, "Take 5 tablets"
  against a source saying 2, "Give 6 puffs" against 2, "5 ml"
  against 10 and, with the real chest-pain guide, "chew 8 low-dose
  aspirins" against "2 to 4" came out grounded with a citation.
  Now each figure is tied to its dose unit (tablets, ml, mg, drops,
  teaspoons, puffs, inhalations, sprays, aspirins…), with ranges and
  numbers written as words, and a figure the sources contradict for
  that unit withdraws the sentence. Every numbered sentence of the
  174 Essentials guides, checked against its own guide, keeps the
  verdict it had before.
- **"Como se chama o meu pai?" answers with the saved name.** In
  Portuguese, the masculine "o meu" was missing from the question
  form, so it answered "você ainda não me contou isso" for any male
  relative already saved.
- **Saving a fact with a date in Portuguese suggests a reminder too**
  (and "setiembre" and "the 10th of May" count as dates).

### Essentials source

- **The repository now holds the Essentials text that was
  published.** The re-verified v11 guides (with their corrections,
  such as parking before the crash, not beyond it) lived only on a
  build branch; the main tree still had the older text, so the next
  build from it would have undone them. The source, its
  verification ledger and its seal baseline are now in the tree,
  the floor record points at v11, and the family question keys of
  the coverage fix (C-03) are kept on top of the v11 text. **Those
  keys were never in the published packs:** v10 and v11 were built
  from a source without them, so on a phone 11 of the 22
  questions of that battery still die at the coverage gate. They
  reach phones with the next Essentials pack, which needs the
  maintainer's catalog signature.

## 0.1.70-alpha - 2026-11-03

### Answers

- **A dose is judged even when the question never names
  one.** The datum rule used to run only when the question
  asked for the datum itself, so a wrong dose sealed as
  grounded under "how do I take the syrup?" and was
  withdrawn only under "what is the dose?". A claim that
  types itself now opens the rule on its own; the leg's
  perimeter is unchanged. (Suite at close: 5,679 tests.)
- **Portuguese doses are judged at last.** The Portuguese
  copula was read folded, so the dose leg never fired in
  Portuguese: "30 colheres" against a 20 source sealed as
  grounded. The copula is now read as written in both
  consumers. (Suite at close: 5,679 tests.)
- **Spelled-out numbers and fractions enter the judgment.**
  Figures written in words reach the judge from the same
  single source the omissions box uses, and kitchen
  fractions carry their grammar in both. A single digit
  now counts in the typed dose leg too, where before
  "the dose is 9 ml" against "take 5 ml" sealed because
  one digit was never judged. (Suite at close: 5,679
  tests; the single-digit leg closed earlier, at 5,624.)
- **Numeric dates are judged under the turn's own
  convention.** A "d/m" date is judged when the context
  decides the convention (rule R6); the bare transposition
  stands as measured ambiguity, not forced either way.
  The named-date twin now declares the turn's convention,
  and a new rule (R7) teaches a year conflict: same day
  and month, two different written years in note and
  answer, is a conflict in numeric and named form alike.
  (Suite at close: 5,679 tests; the twin and R7 closed
  later, at 5,763.)
- **English dose units join the table, the negation
  correction reaches short sentences, and the inhaler
  family is a dose unit in all three languages.** "Puffs"
  and "sprays" entered both dose tables; "inhalaciones",
  "inalações" and "inhalations" followed, censused
  against the served corpus; and the box that teaches
  omissions no longer keeps a dose list of its own — it
  consumes the judge's list, so parity holds by
  construction, not by habit. (Suite at close: 5,787
  tests.)
- **A card number is no longer taught as a phone number.**
  The omissions box presented a 15–16 digit card string
  as a phone the source had omitted, by two paths at
  once (the cluster and the generic word "number"); both
  are closed, and the emergency floor (911) is intact.
  (Suite at close: 5,763 tests.)

### Reminders and memory

- **The name you saved is the one that answers, in Spanish
  and Portuguese too.** "¿Cuál es el nombre de mi mamá?"
  had no Spanish pattern and the saved card was invisible
  to the generic route: NIDO answered "you haven't told
  me" while holding it. Facts dictated as "se chama",
  "name is" or "is called" are served by the name route,
  asking for your own name answers with what is saved,
  and the Portuguese possessive agrees with the person
  served ("Seu pai", "Sua mãe"). (Suite at close: 5,735
  tests; the first pattern closed at 5,613.)
- **Reminders and memory follow your words in the three
  languages.** Portuguese reminders set their time in
  words ("em duas horas", "daqui a duas horas"), the
  singular hour sets its own ("a la 1", "à 1"),
  "setiembre" joins the month grammars that lacked it,
  saving and forgetting in Portuguese take their route
  ("guarda na memória", object-first forgetting), and
  each request's category is detected in all three
  languages, not only in Spanish. (Suite at close: 5,735
  tests.)
- **The birthday seat learned the same discipline as the
  name seat.** With only a grandfather saved, asking for
  the grandmother now gets the honest answer in both
  directions; the possessive comes from the record
  served, and the Portuguese question for the grandfather
  enters the route at last. The Spanish and English name
  frames ("el nombre de… es", "the name of… is") serve
  their facts, and a name no longer swallows the
  conjunction after it ("João e." is "João."). (Suite at
  close: 5,799 tests.)
- **Two birthdays in one note no longer cross their
  dates.** The date is extracted from the segment of the
  person asked about, not from the note's first clause —
  with the note split by conjunctions, by periods or
  semicolons, or by exclamation and question marks, and
  asking for your own birthday over a combined note no
  longer serves your grandmother's date. A separator
  followed by a glued comma only stays an aside when the
  span it would close carries no date of its own, so a
  real separator is never disarmed by its comma. (Suite
  at close: 5,831 tests.)

### Knowledge packs

- **The pack builder's cache is named by the content it
  embeds.** The embedding cache used to be keyed by chunk
  count alone, so a green build could crown answers over
  a cache that was not its source's. The cache file now
  carries the hash of the exact embedding manifest
  (chunk text, model, dimensions), with a size guard
  that fails out loud.
- **Fourteen recovery seats corrected in the Essentials
  source.** The guides crown for the phrasings people
  actually use: twelve crowns recovered (the Heimlich
  guide and the heatstroke guide among them, in Spanish;
  bleach and disaster in English), each seat measured
  with the first-aid gate beside it — 38/38 throughout.
  Two Portuguese windows that looked closed opened with
  their measured dose: the oral-rehydration guide and
  the burns guide, each to third place with the gate
  intact. Three words of visible Portuguese text were
  corrected.
- **Essentials, re-verified guide by guide.**
  Every topic was checked claim by claim against its
  official source, with the citation layer built per
  claim (official source, exact quote, locator, check
  date); the `verified` seal stands only on the topics
  that passed, and any topic closed by correction names
  its before and after with its source. Essentials
  ships as knowledge-packs-v11: 174 guides · 568 chunks · 1,163,264 bytes per file, counted from the v11 release.
- The two Portuguese recovery variants that no
  measured dose can crown without breaking the first-aid
  gate are named in the pass's coverage (variants 12/14).

### Data and stability

- **Downloads keep their grip per file.** The wake lock
  that keeps the screen on during a download counted
  files, not holds: releasing one of two holds on the
  same file dropped the native lock and left the other
  hold dangling. Holds are now counted per file, and
  the lock releases only when the last one does.
  (Suite at close: 5,735 tests.)
- **A legacy key-rotation staging path is removed.** Its
  writer has been dead since before 0.1.69 shipped and
  the recovery window runs at every start; the reader
  now reads only the current array. English ordinal
  dates ("10th") are fixed in fixtures as the accepted
  behaviour of the date grammars. (Suite at close: 5,624
  tests.)

Battery 5,857/5,857 in 340 files (+249 over the 0.1.69
suite, every added test a fixture of this chain); jest
13/13 suites, 52/52; tsc 0. Tip `80851c9`, the frozen tip
of the fix chain; the publication act's own commits
follow it.

### Project information

- The "NIDO development" card in About (0.1.65) remains
  the project's note on voluntary contributions; NIDO is
  free and complete without contributing anything.
- The signed download catalogue is re-signed over what
  the CI published: its signature covers 14 fields of
  each of the 32 entries, and NIDO Essentials
  now points at knowledge-packs-v11 — 174
  guides, 58 in each of Spanish, English and
  Portuguese. The v11 files were counted from the
  published release itself (174 guides · 568 chunks · 1,163,264 bytes per file) before the catalogue moved, and
  NIDO Local stays on knowledge-packs-v9.

## 0.1.69-alpha - 2026-11-02

### Answers

- **The requested fact is judged by its kind.** When a question
  asks for a specific fact, only source sentences that carry that
  kind of fact compete (a room, a time, a date, a dose, a phone);
  a 15–16 digit card string no longer has the shape of a phone,
  and a tie between facts with different digit shapes is no
  longer broken by order — nothing is substituted. A kept
  sentence that names the requested kind but carries figures
  matching no fact of that kind in the evidence is replaced by
  the true fact or withdrawn, and no longer counts as a delivery
  that silences the check. A single carrier of the kind serves
  even across languages. (Suite at close: 5,067 tests.)
- **The omission check needs a topic and a category.** Function
  words no longer count as shared topic, and the sentence the
  source card teaches must carry the omitted fact's category;
  one substantive foreign word suffices when the category is
  shared, so the canonical emergency-number omission warns again
  with the true sentence. (Suite at close: 5,067 tests.)
- **The memory witness demands the datum in the promoting
  fact.** A memory-probe promotion now computes a witness from
  the saved facts themselves: for time, number and date
  questions the promoting fact must contain an instance of that
  class (a clock time, a digit run, a named or numeric date),
  not just the word for it; without the witness the grounding
  net judges the prose as before. The composition mirror
  computes the same witness. (Suite at close: 5,086 tests.)
- **Scores are normalised per corpus before fusion.** Each
  lexical source z-scores its own (gate-filtered) candidate list
  and squashes it through a sigmoid before the mix, per pack and
  for the device index alike, never over the union; raw scores
  and the fusion itself are untouched. A degenerate source
  (fewer than 3 candidates or no spread) is scaled by its
  maximum capped at the neutral point, so a lone weak chunk
  cannot crown over a genuine hit from another corpus; with a
  single source in play the order is unchanged. (Suite at
  close: 5,274 tests.)
- **The coverage gate stops killing real questions.** Every
  Esencial guide now carries a `questions:` key with the
  family's own phrasing (dictation forms, house synonyms
  child/kid and alacrán/escorpión, the brand names families
  use — Tylenol, EpiPen — in the English keys, plus 1–2
  Portuguese bridge questions per guide), and the lexical
  prefix P1 matches five-letter words by their start, so
  "me quemo" reaches the burns guide. Guides with their own
  emergency section carry section keys too, so the answering
  chunk itself passes the gate. Measured on the real gate:
  clean battery 4/14 to 14/14, human phrasing 4/11 to 11/11,
  Portuguese bridge 0/2 to 2/2; all eighteen dead questions
  revive and no control moved. Declared price: the wheel
  question now admits exactly one guide ("Terremoto", via
  the shared `camb*` prefix), frozen in the permanent
  fixture as the only tolerated admission; the fever guide
  has no mg/kg table and no key pretends it does. The
  Portuguese edition of Esencial is still its own batch
  (C-04); the bridge keys are the measured interim.
  (Suite at close: 5,280 tests.)
- **The check now compares measures in their unit and inside
  their range.** The grounding check learns the units the
  first-aid guides use (%, drops, tablets, days, months,
  years, with the dose qualifiers drops/l and ml/kg·mg/kg),
  converts the written measures (a teaspoon is 5 ml, a
  tablespoon 15 ml, a week is 7 days), reads "every N hours"
  as 24/N times a day and figures written out in words on
  the dose path, and fuses evidence ranges so a figure
  inside a range counts as the same figure. A dose or
  duration the source does not support no longer passes —
  a "3 days" claim with no measures behind it no longer
  slips through by omission — and the guide answer whose
  figure sits inside its range is no longer dropped as
  unfounded. Declared remainder: a short sentence carrying
  two figures inside one range can still be held back by
  the check's lexical novelty rule, which counts figures
  as content terms; measured and named in the batch
  report, it stands for the fresh verification to judge.
  Closing micro-batch C-08b (on the A5-03 defect the
  adversary caught inside this cure) adds the singular of
  the drop to the tables: "1 gota" and "una gota" now fire
  like "1 comprimido", in digits and in words, and "1 drop"
  forms its measure; declared remainder: "one drop"
  written out in English still does not pass the
  number-words gate — the literal border of the registered
  scope, named in the C-08 montage beside Q-ADV5.
  (Suite at close of C-08: 5,299 tests; with C-08b:
  5,337 tests.)
- **Dates are checked against the calendar, not just the
  digits.** The verifier gains a calendar of its own
  (grammars in Spanish, English and Portuguese) and a date
  leg beside the figures: a claim whose weekday contradicts
  the source ("Monday, November 10, 2026" against a note
  that says Tuesday) is withdrawn like a wrong figure, and
  relative dates are judged against the day of the turn —
  an appointment sealed as "yesterday" no longer grounds
  itself. Declared remainders: the conflicts box only shows
  a date conflict when the source has a paired sentence to
  show (the verifier leg still withdraws the unpaired one),
  and a date that does not exist in its named year (Sunday,
  February 29, 2026) is left unfixed and unjudged by the
  date rules — it never rolls into March 1; both stand for
  the fresh verification to judge.
  (Suite at close: 5,317 tests.)
- **Digits bind to their own datum kind inside a sentence.**
  The typed-datum rule now counts a figure for a kind only
  when it is bound to that kind's anchor within the same
  sentence: a measure word binds the number right before it,
  type words and date names bind nearby figures inside a
  tightened window, and phone, card, clock and date forms
  bind themselves. A compound appointment sentence therefore
  no longer lends its figures across kinds — the room is not
  sealed as the day of the month, the date is not the room
  number, the dose is not 214 ml — and a crossed claim is
  replaced by the carrier sentence, as with separate
  sentences. The phone bridge gains an owner guard: when the
  only phone in the evidence names an owner other than the
  entity asked about, the bridge does not fire and that phone
  is not served as the answer. The memory-probe witness now
  requires EVERY requested datum class (time, number, date)
  in the promoting fact, not just one; with a single class or
  none, its outcome is unchanged. Declared prices: a figure
  legitimately far from its type word stays unbound (the
  substitution serves the whole carrier sentence, where the
  true datum lives); owners named outside the closed
  constructions are not seen; two classes split across two
  facts lose the exemption and go through the net.
  (Suite at close: 5,336 tests.)
- **When a pack holds no source for what is asked, it falls
  to the honest answer.** Two presence signals now sit behind
  the coverage gate, decided per corpus: if a question's
  topic term appears nowhere in a large candidate pool and
  nothing served matches a distinctive term, that corpus
  returns nothing instead of lending a neighbour guide; and
  when a datum-shaped question (which address, what price,
  which email) names a datum kind that appears nowhere in
  the pool, that corpus falls too — unless a served item
  comes from the user's own documents, which are exempt.
  What has a source is answered as before, measured after
  the cure: "what do I do if my child has trouble breathing"
  serves the asthma guide at its head (9 through the gate,
  9 after the signal), and the wind-direction question keeps
  its hurricane guide, the datum-kind term being present in
  that corpus. Named remainder (A4-02): "How much does an
  ambulance cost?" still admits exactly the same five
  fragments (guides 11, 12, 21, 35, 41), now pinned by a
  fixture so the admitted set cannot change in silence; the
  signals do not stretch to catch it, by design.
  (Suite at close: 5,353 tests.)
- **The datum frame is read per sentence, and procedure
  vetoes it.** After adversarial pass 8 caught the datum
  signal's frame disagreeing with the settled probe set
  in both directions, the frame is now searched per
  sentence — bounded to the sentence carrying the datum
  kind, after at most three filler tokens from a closed
  list — and its inventory gains the "a qué" form and
  the dictated need ("necesito", "i need", "eu preciso":
  asking for the datum as a need is asking for it). A
  procedure opener ("qué hago…", "how…", "o que
  fazer…") vetoes the signal even when a datum kind is
  mentioned in passing, so "what do I do if the
  confirmation email never arrives?" keeps the answer
  the gate served, while the consulate question still
  falls and the symmetric-damage controls do not move.
  Declared price: the first-frame veto is deliberately
  conservative — a mixed question that opens as
  procedure is served whole even if it later asks a
  genuine datum question. (Suite at close: 5,359 tests.)

### Emergencies and Research

- **The emergency gate hears victims and events together.** The
  body-signal list grows (neighbour, patient, passenger, family
  in dictation forms, children/kids as their own entries) and
  the stems gain fainted / drowned / unconscious in Spanish,
  English and Portuguese under the same body-context discipline;
  a new telegraphic face covers subject-less reports with a sign
  word in participle or state form. Filler matches are cut by
  the remainder rule ("helpful", "babysitter", "personal" no
  longer declare a situation), and new vetoes cover product
  safety topics ("choking hazard") and the "choke back" idiom.
  Measured: 0/11 to 11/11 on the demonstrated set, no control
  moved. (Suite at close: 5,086 tests.)

### Reading documents

- **Import warnings persist, each with its own reason.** A new
  additive table keeps every file's warning (reason, recognition
  code and message, previous name) inside the existing knowledge
  database; the collection card reads them from the database on
  every refresh, replaces them per file on reimport, cascades on
  collection delete, and dismisses by (collection, reason)
  group. The single lumped "gave no text" sentence is gone: each
  reason carries its own string in Spanish, English and
  Portuguese. (Suite at close: 5,042 tests.)
- **A document's identity is the fingerprint of its content.**
  Imports are deduplicated on the SHA-256 of the normalised body
  before chunking and embedding: an identical file (renamed or
  not) does not enter and is not an error — the warning names
  the collection and the name it already lives under; a file at
  90% or more shared chunks enters whole as a new copy, flagged
  as similar, never silently substituted; a pre-existing
  duplicate registry is built lazily, best-effort, and deletes
  nothing. Recognition sinks are per file, so two files with the
  same name no longer inherit each other's marks. (Suite at
  close: 5,042 tests.)
- **The built-in encyclopedia grows from 300 to 858
  topics, and no seeded document is lost.** 540 new
  Wikipedia introductions across 185 concepts in Spanish,
  English and Portuguese (300→858 documents with 18
  capital annexes), captured from a table rebuilt
  independently of the original manifest and verified
  title by title against the Wikipedia API (555/555
  exist; the two concept drifts resolved in the table,
  not in the capture: Spanish "Ballenas" is captured as
  "Mysticeti", "Cambio climático global" as
  "Calentamiento global"). Every captured document
  carries its canonical datum inside its first 3,000
  characters (522 directly, 18 through their capital's
  annex). The 300 published documents stay byte-identical
  and the downloadable levels do not change. Seeding now
  derives a unique id per document: the old derivation
  produced 762 distinct ids for 858 documents and 96
  were silently overwritten at seeding time (INSERT OR
  REPLACE), one of them already published; the 300
  published ids are exactly unchanged. The snapshot date
  is the real capture date, 1 November 2026 (C-09).
  Declared remainders for the fresh verification, all in
  retrieval terrain and pinned by a permanent fixture
  with the measured outcomes: the Portuguese "Austrália"
  crowns for the Spanish and English capital questions
  (the served answer is correct, in the sister language);
  the coverage gate withdraws the correct Quixote
  documents for the framed "who wrote… according to the
  corpus" questions; and the fixed local harness loses
  hit@1 (60%→40%) and MRR (0.600→0.483) to competition
  from correctly seeded documents, the expected document
  staying in the top 3. (Suite at close, knowledge-packs
  repo: 4,335 tests.)

### Knowledge packs

- **Esencial's Portuguese edition gains its source,
  and knowledge-packs-v10 is built from it.** The 58
  first-aid guides now exist in the packs repo as a
  full pt-BR mirror of the Spanish — digit parity
  58/58 net and raw, structural mirror exact, every
  figure checked against the truth table in its seat
  (guide 26's oral serum with its half teaspoon of
  salt, guide 48's 5–6% bleach at 2 drops per litre)
  — and the candidate measures 174 guides (58/58/58),
  566 chunks (Spanish 192, English 183, Portuguese
  191) and 1,146,880 bytes per file, both model files
  reproduced byte-for-byte from the tip's sources.
  Retrieval checks after the batch: bge (English, as
  CI) 64/64; e5 across the three languages 196/202
  (Spanish 66/69, English 62/64, Portuguese 68/69 —
  the single Portuguese miss is named in the batch
  report and its Spanish twin fails the same way
  against pre-existing Spanish, so it is pack
  retrieval behaviour, not a Portuguese defect).
  Portuguese chunks are now attributed «baseado em»
  in the built artefact. The published v6 asset
  already served these 174 guides; what was missing
  was their source — a v10 built without it would
  have shipped 116 guides. Declared: the strict
  first-aid battery (min 1.0) reads 32/38 — see "What
  this version does not claim"; and the builder's
  embedding cache, keyed only by chunk count, is a
  named charge for a later batch (every candidate
  measured here was rebuilt with the cache cleared).
  (Suite at close, knowledge-packs repo: 4,331/4,335
  tests in 267 files — the four misses are wall-clock
  assertions in foreign zones, shown flaky in
  isolation; tsc clean.)

### Privacy and security

- **The Emergency screen's field uses the private input.** The
  last raw text field in the app now goes through the incognito
  input like every other screen, and a permanent guard test
  fails if any future field imports the raw input again.
  (Suite at close: 5,093 tests.)
- **Orphaned collection exports are swept at start.** Exports
  write a registered live name and keep their content and share
  dialog; at start, a fire-and-forget sweep removes top-level
  export files that are neither live nor the named telemetry
  file, without touching subdirectories, the database or the
  key, and without blocking start — it cleans even while the
  biometric gate is still closed. (Suite at close: 5,093 tests.)
- **Crash text is scrubbed in two layers.** The native layer
  scrubs the session record before it is written; the report
  formatter masks file paths, brace and bracket content runs and
  over-long message lines in the crash block only, keeping
  classes, frames and the diagnostic message. The card says, in
  Spanish, English and Portuguese, that the report is cleaned
  before it can be copied. Declared residue: conservative, not
  hermetic — a short user string inside the first characters of
  a message, outside braces, can still pass. (Suite at close:
  5,093 tests.)
- **PRIVACY.md says what the biometric gate is, and names the
  Bluetooth window.** Biometrics are an access gate checked by
  Android (NIDO never sees a fingerprint or a face; without a
  screen lock the app warns and does not offer it), and pairing
  can make the device's name visible for up to five minutes.
  Policy text only; the "Last updated" line is the version
  lane's. (Suite at close: 5,093 tests.)
- **The secure-screen header names its two physical checks.**
  Comment only: the FLAG_SECURE plugin's note now lists exactly
  what the owner's round verifies on the published build
  (screenshot gesture blocked or black; Recents thumbnail
  black). No behaviour change. (Suite at close: 5,093 tests.)

### Reminders and memory

- **"Remind me that…" creates the reminder, and saves no false
  fact.** The reminder extractor now peels one complementiser
  after the closed verb set in Spanish, English and Portuguese
  (polite, dictated and mixed forms included), with a double
  interrogative guard and a closed residue list; English titles
  no longer carry the "that". The composition suite pins the
  double outcome: the reminder is created and the spurious fact
  ("compre leche mañana") is not saved. Declared seam: a
  remember-family capture carrying a declared calendar date and
  no event marker is decided by memory, the same outcome the
  "remember that…" path gives it today. (Suite at close: 5,126
  tests.)
- **Facts fold accents, keep the ñ, and replace by attribute.**
  Fact comparison folds diacritics with the ñ protected by a
  private marker, so Lucía and Lucia merge while "año" and "ano"
  stay apart. A bounded attribute pass in the save path gives a
  single-value attribute's new value the place of the old one
  instead of letting both live. A typo in the trigger verb is
  repaired only under four locks (position, not a real word, a
  single distance-1 candidate between QWERTY neighbours, an
  order context behind it). (Suite at close: 5,206 tests.)
- **Forgetting works in the eleven real forms.** Every silent
  forget form now returns the memory-forget guide instead of
  falling through, with the "eso/esto" guard intact and the
  timer safe: "borra el temporizador" still deletes the timer,
  because the timer rules run first. The fused-question repair
  also reaches the generic memory shape and the fact scoring
  ("¿cómo se llama mima?" scores "mamá"). The frame "Guarda el
  teléfono de la clínica: 520-555-0147" saves the whole fact
  without a "que"; note subjects are not caught by it and "Anota
  que…" still saves a note. Spanish frame measured; the English
  and Portuguese colon forms are a named remainder, not built.
  (Suite at close: 5,206 tests.)
- **Classifiers send each question to its place.** Bare time and
  date are answered at once from an anchored set mirrored from
  the router (greetings and polite tails allowed, Portuguese
  parity new), while a time with a place, event or object
  retrieves again. Task patterns gain Spanish and Portuguese
  twins (translate, code) with labels for summarize, extract and
  compare; "código postal" stays chat. Polite creative frames
  enter creation in Spanish and Portuguese. The emergency-number
  family leaves the contact pattern for the knowledge route via
  a closed public-services guard, and the research gate narrows
  only in the number class — the emergency text check itself is
  untouched; "¿cuál es el número de Ana?" stays an action.
  "¿Recuerdas qué…?" with a document noun leaves memory for the
  document route, genuine memory untouched. (Suite at close:
  5,261 tests.)
- **Research cites only what it cites, and summaries keep the
  beginning.** Decomposition deduplicates folded lines and
  discards drift lines only when another survives — a line the
  emergency gate intercepts is never drift-discarded, and the
  sealed emergency fixture passes unedited. Citations are the
  chunks the final answer actually cites, renumbered to the
  filtered list; no citations, empty list. Session summaries are
  progressive, in chunks from the first turn, in the
  conversation's language. A pending choice still dies with the
  process, now pinned by a composition test as the design.
  (Suite at close: 5,261 tests.)

### Data and stability

- **The encrypted layer, measured against the real engine
  (B-01):** key rotation is asserted by reopening against
  real SQLCipher, the migration matrix (ten states, with a
  live WAL and built interruptions) and the staging
  convergence (ten cases) run against the engine, and the
  shared test harness imports the real handshake in 13
  suites without moving a single count or a single
  assertion. No production changes.
- **The house, cleaned on the inside (B-resto):** two dead
  pieces removed, with their death proven by two routes
  before deleting (the rotation function nobody called,
  with its test, and the brand module nobody read, with
  its directory); the live rotation is asserted by
  reopening after the deletion (21/21 with the fire
  suite, the multidb one and the boot-wiring one); a new
  guard hunts emergency-guide keys missing in any
  language against the live source (36/36 today); the CI
  branch can no longer skip the run against the real
  engine; the download wake-lock semantics, pinned by
  its test with its named deviation; and the staging's
  historical-format branch is kept as a written decision,
  working. Arithmetic re-summed from the whole diff:
  +1 net file, +7 tests, jest delta 0.

### Performance

- **The user database's vectors, in int8 (P-01 step 1):**
  each stored vector goes from 1,536 B (float32) to
  384 B (int8) — measured on disk over a test database:
  199,680 B → 49,920 B in 130 vectors; at 20,000 chunks,
  a saving of 23,040,000 B in the user database alone.
  Aptitude was measured before touching code with its
  probe (p99 |Δcos| 0.000782 against the 0.01 bar; 28/28
  served sets identical; the R-03/R-04 literals
  re-proven in float32, mixed and migrated). Dual reader
  by length, no schema change; the corrupt-length row
  is excluded with a named warning; bodies leave the
  scoring `SELECT` and hydrate only for the survivors;
  an `embedding_storage_format` stamp and an in-place
  migration by batches, idempotent and resumable, that
  parks during generation; new writes are born in int8
  from the only two producers.
- **The APK weight cuts, with their table judged exact
  piece by piece over the published 0.1.68 APK:** the
  `hexagon_opencl` pair and llama's HTP assets leave
  through the packaging plugin (the pair through its
  jniLibs layer; the HTP assets through a fourth layer
  that prunes the merged-assets intermediate, because
  the packaging exclusions never reached them in the
  real build — 18,167,464 B);
  BouncyCastle's 5 post-quantum tables leave through
  the exclusions property (4,138,070 B stored; the
  decompressed figure, 8,164,531 B, is not the saving);
  fontbox's CJK maps leave through the amended rule,
  with the correction annex's ten files inside the
  count and exact survivors Identity-H, Identity-V, H,
  V (1,201,763 B). **Total: 23,507,297 B**, confirmed by
  the second route (the simulated APK removes 99
  entries summing exactly the total; the 397,060 B of
  file difference are structural ZIP overhead) and by
  the third route, the real binary: CI run 41381127115
  built the corrected tip, the listing judge passed on
  the built APK, and its listing drops exactly those
  99 entries with the same stored bytes (the built file
  itself is 20,784,147 B lighter than the 0.1.68 file —
  the difference against the total is the JS bundle's
  growth with the 858-article corpus, +2,801,136 B
  stored, plus ZIP structure). The
  listing's judge lives in CI (`check-apk-trims.py`)
  and fails the build if anything cut returns or
  anything kept goes missing. Generation threads come
  from the device's real cores (no probe → 4 · ≤4 → 2 ·
  5–6 → 3 · 7–8 → 4 · >8 → 6; the explicit option always
  wins). Execution telemetry prunes itself to the 1,000
  most recent rows inside the same transaction as the
  insert, proven against real SQLite. P-07 verified
  without code: zero diff over P-01's ground, and its
  accounting is not charged here.

### Surface

- **About tells the truth about the network** in all three
  languages: it no longer promises that everything stays on
  this device, and its referral names the real section in
  each language, verified by program. **The guide teaches
  Emergency, Deep research and Scanned documents** — 12 new
  examples executed by the real routers, 129/129 with
  hygiene — and the documents tip stops denying that image
  scans are read. **Small-text contrast meets its bar pair
  by pair**, recomputed to the hundredth (worst corrected
  pair: 4.61 on hover, bar 4.5). **Touch targets reach the
  house bar**: composer buttons and microphone 44×44, mode
  chips, footer and country selector at 44 effective or
  more, and the panic box grows 32→44 high with its hold
  gesture byte-identical (3-second hold, release cancels,
  proven by the full-file diff). **Key-store errors speak
  plainly** in the three languages (the "Fail-closed:"
  segment replaced in exactly 24 strings, nothing else in
  them touched), **the benchmark text drops its developer
  clause** while keeping the in-app route, and **the
  pairing notice answers in the words its question
  offered**, in both sites, with the accepted tokens
  unchanged byte by byte. Battery 5,583/5,583 in 337 files
  (+12, all from the new guide examples); jest 13/13
  suites, 52/52; tsc 0. Tip `b2ebdf4`.

### Project information

- The "NIDO development" card in About (0.1.65) remains the
  project's note on voluntary contributions; NIDO is free and
  complete without contributing anything.
- The signed download catalogue is re-signed over what the
  CI published: its signature covers 14 fields of each of
  the 32 entries, and NIDO Essentials now points at
  knowledge-packs-v10 — 174 guides, 58 in each of Spanish,
  English and Portuguese. The v10 files were counted from
  the published release itself (174 guides, 566 chunks,
  1,146,880 bytes per file) before the catalogue moved, and
  NIDO Local stays on knowledge-packs-v9.

## 0.1.68-alpha - 2026-10-31

### Reading documents

- **NIDO reads photos and scans now.** Importing an image or a
  scanned PDF runs text recognition entirely on the phone
  (Tesseract, with its English, Spanish and Portuguese data
  hash-checked before the engine starts) and indexes the text
  with its provenance marked, so an answer can say it came from a
  scan. In a build without the recognition module, a scanned PDF
  names its cause instead of importing empty. A file's kind is
  decided by its own bytes, not by its name.
- **Imports no longer eat each other.** Starting a second import
  while one is running used to let the second one's cleanup
  delete the first one's pieces mid-flight; the cleanup now knows
  which collections are in flight and leaves them alone.

### Answers

- **The evidence leads.** The main source's card, with its
  best-answering sentence, now sits above the answer, and each
  source keeps one colour across the card and its markers. A
  post-check compares the answer's figures against the evidence:
  a figure that contradicts its source is flagged under the
  answer with the source's own sentence quoted.
- **An emergency typed mid-generation is answered at once.** It
  used to wait, unsendable, until the running answer finished; it
  now preempts it and takes the fixed routes immediately. The
  emergency gate also hears a live emergency told as a story, not
  only as a question, and the health gate now knows medicines and
  doses, so those questions no longer fall to the model's memory.
  A question about history no longer trips the gate: asking how
  many people the 1918 flu killed is not an emergency.
- **The fixed safety text carries the guides' substance.** When
  no guide can answer, the fixed text now gives the urgency signs
  that mean call now, six universal steps, what not to do, and
  the rule for doses (age and weight, the leaflet, no aspirin
  under 16), every line traced to NIDO's own Essentials guides.
  It still invents no numbers and dials nothing by itself.
- **Blind evaluation is now an installed practice.** Sealed sets
  of questions are judged blind against frontier reference
  answers. On the third fresh set the routing reaches 24 of 24;
  the fixed text's own ceiling is recorded with the results, not
  hidden.
- **The model load plans for the phone it is on.** Instead of
  refusing when the preferred context does not fit, the load
  takes the largest context that fits, and a load that never
  confirmed itself shrinks the next attempt's budget.

### Knowledge packs

- **NIDO Local is trilingual** (knowledge-packs-v9): its 23
  country guides now exist in Portuguese too, each checked digit
  by digit against the Spanish original, and the pack's control
  questions grow to 165 (56 Spanish, 53 English, 56 Portuguese).
  Retrieval on the measured build passes 164 of 165; the one
  miss is recorded in the pack documentation.
- **Every pack build now writes an edition card beside the
  signature**: source edition, rights, languages, counts and
  record digests, so what was published can be checked against
  what was built. The builder also publishes by writing a
  temporary file and renaming it, so a failed build never
  destroys the good edition.

### Data

- **The total delete collects the whole family.** Two files the
  app could leave behind (a settings recovery marker and a
  half-written flags file) survived a total delete; the delete's
  inventory is now a census of every file the app can produce,
  and a guard test fails if a new producer is ever left out of
  it.

### Project information

- The "NIDO development" card in About (0.1.65) remains the
  project's note on voluntary contributions; NIDO is free and
  complete without contributing anything.

## 0.1.67-alpha - 2026-10-31

### The full audit

- **The whole app was audited end to end, and this version carries
  the fixes.** Code, security, data storage, the knowledge packs,
  the signed download catalogue, the test suite itself, the build
  pipelines, the public pages and all three languages were examined:
  124 findings. 88 of them are fixed in this version and proven by
  tests; the ones that remain are recorded with their cause (design
  work and verification programmes, not defects left unmentioned).
  The full automated suite passes: 4,711 tests in 300 files, plus
  the component suite.
- **The signed catalogue now signs more of every entry.** The
  maintainer signature used to cover only part of each download
  entry, so a changed licence, capability list or architecture
  profile would have passed it. It now covers 14 fields of every
  entry, and the model pin check compares fingerprints against the
  publishers' own APIs instead of only checking that a file answers.
- **An anchored guide always keeps its first section in front.**
  When an answer is anchored to one section of a guide, the guide's
  opening section now always travels with it, as the anchoring was
  designed to do.

### Data and backups

- **Backups and restores fail out loud instead of half-way.** A
  backup now consolidates both databases or reports its failure;
  restoring never overwrites the live database without a safety
  copy; an interrupted encryption key rotation is also recovered on
  a normal start; and the app now counts a backup for the hardware
  vault's 30-day rule when it leaves the phone, which is when it
  protects you. What the backup keeps is also what the app now says
  it keeps, in Spanish, English and Portuguese.
- **The total delete proves itself.** Deleting everything now
  verifies that the private prompt, the hardware key and the
  rotation staging key are really gone, and a failed import no
  longer leaves orphaned pieces behind for the next one.

### Answers

- **Two generations at once no longer share the model's memory.**
  Starting a second answer while one is running used to let them
  write into the same context; generations are now serialized.
- **Numbers and consent read correctly.** The converter no longer
  reads "1,000" as 1, an expired negotiation now answers "expired",
  consent scope labels appear in your own language, and internal
  error texts no longer reach the alert dialogs.

### Knowledge packs

- **Corrected edition of NIDO Local** (knowledge-packs-v8): the
  Portugal fact now quotes the exact phrase of its official source,
  and the pack's own control questions were rewritten so they
  measure the search honestly.

## 0.1.66-alpha - 2026-10-31

### Knowledge packs

- **Corrected editions of three guide packs** (knowledge-packs-v7):
  NIDO Local, NIDO Crisis and NIDO Road Travel. In NIDO Local, every
  fact is now backed by a reachable official source: the Argentina
  107 and Philippines 911 numbers have a new official backing, and
  three facts that cited press reports now cite the official source
  itself. In NIDO Crisis and NIDO Road Travel, the search metadata
  of two guides was fixed, so their own questions find them again.
- **A written decision on burn cooling.** The pack documentation
  now records why NIDO Essentials says to cool a burn for at least
  10 minutes and NIDO Children and Babies says 20 minutes: each
  guide follows its own cited source, and the two do not contradict
  each other.

### Fixes

- **The app no longer asks for the launcher badge permission.** It
  came from a library bundled with notifications; no part of NIDO
  uses launcher badges, and the permission is now blocked like the
  rest of that family.
- **The project's own pages tell the truth.** The README in both
  languages says the Local pack covers 69 countries and gives the
  current test count, and the alpha notes record that 0.1.64 passed
  the owner's physical round on his tablet.
- **The Android dependencies file is the list it promises.** The
  release file `android-runtime-dependencies.txt` now contains only
  the dependency tree, without the build log that came attached
  to it.

## 0.1.65-alpha — 2026-10-31

### Answers

- **An answer no longer dies when you leave the app.** Writing continues
  in the background; if the system kills the process mid-answer, the
  chat keeps a note that the answer was cut, instead of silence.
  Before, leaving the app cancelled the answer and nothing was saved.
- **Asking for a story is creation again.** "Tell me a story"
  ("cuéntame un cuento", "conte-me uma história") is understood as a
  creative request even when you have imported documents; before, a
  document about a similar topic could swallow the request and answer
  with its facts instead.
- **Emergency numbers answer in mixed languages.** Asking a country's
  emergency number with words from two languages now takes the fixed
  route and answers from the checked table; when a country is not
  covered, NIDO says how many countries the installed packs cover
  instead of guessing.
- **Guide answers open at the section you asked about.** A question
  about carbon monoxide symptoms opens the guide at its symptoms
  section, not at the first one.

### Knowledge packs

- **Seven new guide packs**, each in Spanish, English and Portuguese:
  NIDO Children and Babies, NIDO Crisis, NIDO Without Utilities, NIDO
  Safe Home, NIDO Disasters, NIDO Field and Animals and NIDO Road
  Travel.
- **NIDO Essentials is now also in Portuguese**: 174 guides, 58 per
  language.
- **NIDO Local now covers 69 countries** (155 checked numbers), and
  the Emergency tab has a crisis-lines card fed by the NIDO Crisis
  pack (verified lines for 14 countries).
- **Guides are served in the language you read them in.** Before, the
  Portuguese text of a guide could come back in Spanish; and NIDO
  Children and Babies now answers with the guide's own words, like
  NIDO Essentials does.

### Project information

- The About screen now includes the "NIDO
  development" card, with the project's public addresses for those
  who have asked how to make a voluntary contribution. NIDO remains
  free and complete without contributing anything, and a
  contribution grants no advantages and unlocks no features.

## 0.1.64-alpha — 2026-10-29

### Security
- **A hostile PDF can no longer fill the phone's memory inside the PDF
  reader.** NIDO now reads PDFs with its own module: it refuses more than
  3,000 pages and stops reading as soon as the text passes what still fits in
  the import limit, even in the middle of one huge page. Before, the library
  returned the whole text at once and NIDO could only measure it afterwards.
  It uses the same PDF engine as before (PdfBox-Android).
- **Hardware protection now asks for a recent backup first.** Turning on the
  vault requires a backup from the last 30 days: if you ever removed the
  screen lock, Android would delete the vault key and only a backup with its
  key could bring your data back. Before, the backup was only recommended.

## 0.1.63-alpha — 2026-10-29

### Security
Lessons from every public audit of Signal and Briar, matched against NIDO
([docs/DECISIONS.md](https://github.com/Nido007-cmyk/Nido/blob/main/docs/DECISIONS.md), D12).
- **Contacts are no longer shown as "verified" unless you verified them.**
  Until 0.1.62 every paired contact showed "✓ verified", although nobody
  had compared fingerprints and the pairing code can arrive over any
  channel. Now a contact is "not verified" until you compare fingerprints
  (in person or on a call) and tap **Verify**. Contacts you already had
  start as "not verified".
- **Voice dictation only uses a recognizer that runs on the phone**, by
  default (Android 12 or later, when the phone has one). If your phone only
  has the system speech service, which may send audio over the internet,
  dictation stays off unless you turn off Settings › Voice › "On-device
  recognition only".
- **The key rotation file is encrypted.** While a key rotation runs, the
  file that lets NIDO recover from a crash no longer holds the old and new
  keys in clear; it is encrypted with a key kept in the Android Keystore.
- **Pack offers have a quota:** at most 3 unaccepted offers per contact and
  10 in total; unaccepted offers are forgotten after 30 minutes.

## 0.1.62-alpha — 2026-10-29

### Security
Fixes from the owner's security audit of 2026-10-29 (no critical or high
findings; these are the medium and low ones that needed no policy decision).
- **The network log now survives restarts.** The privacy policy and the
  About screen promised a log you could check, but it was only kept until
  the app closed. It is now stored in the encrypted database (the latest 500
  entries) and erased with everything else. The policy also named the wrong place
  for it: it is in Settings › Security and privacy › Security check and
  network log.
- **A PDF that unpacks into a huge amount of text is refused before it can
  fill the phone's memory.** The text is measured right after it is read,
  before it is split into pieces, and an import of several files stops as
  soon as the total is too big.
- **A paired contact can no longer push pieces of a pack you didn't
  accept.** Nothing was ever installed without your acceptance and the
  catalog check, but the pieces were kept in memory.
- **Restoring a backup says what will happen.** The confirmation now says
  the backup's date and that anything deleted since then (chats, notes,
  documents, removed contacts) comes back; revoked contacts stay revoked.
  Restoring with the backup key now asks for that confirmation too. A backup
  made by a newer NIDO format is refused instead of being read as an old
  one.
- **The backup checksum is now the real SHA-256 of the file.** Before, the
  value only detected corruption; it didn't match `sha256sum`. Older backups
  are still accepted.
- **The backup file size limit (100 MB) is also checked when a portable
  backup is unpacked.**
- **15 launcher badge permissions are removed from the APK.** A library
  brings them for icon badges, which NIDO doesn't use.
- **The Spanish privacy policy** now lists the on-device telemetry and the
  optional list of unrecognized commands, as the English one did.

### Decided
- The hardware vault stays an offer, "Private hello only" stays off by
  default, and three known limits are stated (short pastes, voice dictation,
  the key rotation staging file), with what would change each one
  ([docs/DECISIONS.md](https://github.com/Nido007-cmyk/Nido/blob/main/docs/DECISIONS.md), D9–D11).

## 0.1.61-alpha — 2026-10-29

### Changed
- **The second question of a new chat starts answering sooner.** NIDO used
  to ask the model for a chat title right after the first answer; that
  erased the model's cached instructions, so the next question had to read
  about 285 tokens again (about 36% of its prompt). The title now comes from
  your first question, with no model and no battery spent. The model's
  instructions are also ordered so the part that never changes stays cached
  between questions with and without sources. Measured on NIDO's default
  model ([docs/perf/PROMPT_CACHE_2026-10-29.md](https://github.com/Nido007-cmyk/Nido/blob/main/docs/perf/PROMPT_CACHE_2026-10-29.md)).

### Added
- **Where each sentence comes from.** Under an answer's sources, a line now
  says how many sentences come from the guide, from the sources, from a
  fixed NIDO text, where NIDO says it doesn't know, and how many come from
  the model with no source. A sentence the sources don't back is never
  counted as coming from them.

## 0.1.60-alpha — 2026-10-29

### Added
- **NIDO's constitution.** A document that says how the assistant should
  behave and why: what wins when being helpful, honest, safe and private
  conflict, eight firm rules (first aid shown as written, emergency numbers
  never guessed, confirmation before any action outside the app, pasted or
  document text never taken as a command…) and how each one is checked.
  CI now fails if a rule loses its check
  ([docs/NIDO_CONSTITUTION.md](https://github.com/Nido007-cmyk/Nido/blob/main/docs/NIDO_CONSTITUTION.md)).
- **A bigger evaluation, checked on every change.** 118 test questions in
  English, Spanish and Portuguese (first aid, emergency numbers, carbon
  monoxide, tools, honesty, attacks); 47 run against the real code on every
  change, and every first aid question has to find the right guide
  ([docs/eval/EVAL_V2.md](https://github.com/Nido007-cmyk/Nido/blob/main/docs/eval/EVAL_V2.md)). Its first run found the
  three problems fixed below.
- **Confirmation before actions, now proven tool by tool.** A test checks
  that every tool with an effect outside the app asks you first, and that
  text from a document, pack or note can't trigger an action without your
  confirmation.
- **A record of product decisions** ([docs/DECISIONS.md](https://github.com/Nido007-cmyk/Nido/blob/main/docs/DECISIONS.md)):
  messages only between people paired in person, no relay server, first aid
  never rewritten, the daily summary opt-in, and the plan for Android's
  developer verification, an external audit and F-Droid, each with its
  reason and what would make us revisit it.
- **Short version of a first aid guide, still in its own words.** Asking
  "summarize the CPR guide" or "resúmeme la guía de quemaduras" shows the
  start of that guide exactly as written, up to its first numbered steps,
  says that the full guide is the reference and offers to open it. No AI
  model rewrites a first aid guide, even when you ask for it shorter.

### Changed
- **The 8:00 daily summary is now optional, and off unless you turn it on.**
  Before, NIDO scheduled it on its own as soon as notifications were
  allowed. Turn it on in Settings › What I remember › Daily summary.
  NIDO's constitution says its notifications are the ones you ask for.

### Fixed
- **The daily summary was always in Spanish.** It now uses the app's
  language (English, Spanish or Portuguese).
- **Older versions of NIDO keep downloading their packs.** A new version of
  a knowledge pack now always goes to a new release instead of replacing the
  old file, and an automated check stops the catalog from pointing an
  existing address at different bytes. (Replacing NIDO Local's file for
  0.1.58 left 0.1.57 unable to download it.)
- **The README had the Wikipedia pack's size wrong.** It has about 50,000
  articles (49,832); the 116,000 it said was the number of search passages.
- **Carbon monoxide warning with gas heaters, furnaces and fireplaces.** If
  you mention one of them together with symptoms ("the gas heater is on and
  we all have a headache"), NIDO now gives the carbon monoxide warning: get
  everyone outside and call for help. Asking whether you can use them indoors,
  with no symptoms, still gets no "never use it inside" warning, because they
  are made for indoor use. "Nos duele la cabeza" now counts as a symptom too.
- **"Send Ana a NIDO message saying that…" in more words.** "Mándale un
  mensaje NIDO a Ana…" and "…un mensaje de nido a Ana…" are understood, and
  "…diciendo que llego tarde" no longer sends "que llego tarde" with an
  extra "que" (same for "saying that" and "dizendo que").

## 0.1.59-alpha — 2026-10-28

### Fixed
- **First aid answers now show the guide exactly as written.** When a
  NIDO Essentials guide is the clear best match for a question (CPR,
  choking, burns, bleeding…), NIDO shows that guide's own text, with its
  sources and an "Open the full guide" button, and no AI model rewrites it.
  On a real tablet the model's summary of the chest-pain guide dropped a
  "not" in the aspirin rule ("is bleeding" instead of "is not bleeding"),
  and the choking answer told you to keep the person at your side and
  watch. These answers are also instant: no model has to run.
- **Model answers can't flip a "not" from the sources.** If a sentence in a
  model answer copies a source sentence but loses or adds a negation ("no",
  "never", "without", "not"…), it is replaced by the source sentence word
  for word. A first aid step containing "no se lo ha prohibido" was also
  being read as "I don't know"; that is fixed.
- **The CPR question finds the CPR guide.** Question words like "how do I"
  ("cómo hago", "o que faço") no longer count as topic words, and long
  words also match their plural and longer forms ("adulto" finds
  "adultos", "atraganta" finds "atragantamiento").
- **A clearer message when the server has another version of a pack.** If
  the file on the server is bigger than this version of NIDO expects, the
  app no longer calls it "incomplete": it says it's a different version,
  that nothing was installed, and that updating NIDO fixes it. Seen when a
  phone on 0.1.57 tried to download the newer NIDO Local made for 0.1.58.

## 0.1.58-alpha — 2026-10-28

### Added
- **NIDO Local: the emergency numbers table grows to 32 countries.** Nine
  countries join the pack's checked facts table: Equatorial Guinea,
  Andorra, the Philippines, France, Italy, Germany, the United Kingdom,
  Canada and Australia. Every number keeps its official source, the exact
  quote and the date it was checked. The new countries have no guides yet:
  for them, NIDO answers from the verified table only. Japan stays out on
  purpose, so it remains the example of a country NIDO has not checked and
  will not guess. The rebuilt pack ships in knowledge-packs-v5 and its
  catalog entry is re-signed.

## 0.1.57-alpha — 2026-10-28

### Fixed
- **A pack is no longer deleted just because a newer version exists.** When
  an app update brought a new version of an installed pack (for example NIDO
  Local), the old one was deleted on the next check so it could be
  downloaded again — offline, that left the phone without the emergency
  numbers it had. Now the pack you have keeps working, offline too, and is
  shown as **Update available**. Answers with emergency numbers from it say
  they come from an older version of the pack, next to the date each source
  was checked. The new version replaces it only after it has finished
  downloading and been verified. A pack file that was modified is still
  deleted, as before.
- **The "which country?" answer lists every country with checked numbers.**
  When you ask for an emergency number without a country, or for a country
  NIDO has no checked number for, it still doesn't guess; the list of
  countries it does have now includes all the ones in your installed packs
  (23 with NIDO Local) instead of only the 8 built into the app.

## 0.1.56-alpha — 2026-10-28

### Added
- **Share a knowledge pack with a contact, without internet.** A NIDO can
  now pass a catalog pack (for example NIDO Essentials, about 0.7 MB) to a
  connected contact over Bluetooth or local Wi-Fi, from the Packs tab. The
  receiver installs it only if it is byte-for-byte the file in NIDO's
  signed catalog; anything else — a hand-made pack, a modified one — is not
  offered and not installed. The previous pack stays in place if anything
  fails. The transfer code existed since 0.1.4 but was never connected, and
  the Packs tab (NIDO › Packs) was hidden; it is visible again.
- **Read the whole guide behind an answer.** Under an answer's sources, a
  knowledge-pack source now has "Read the whole guide": it opens the full
  guide, offline, with the part NIDO used highlighted and the original
  source it was written from. Anyone can check where an answer comes from.
  Idea from BOAR (MIT).

### Changed
- **Every release checks its own reproducibility.** After publishing, the
  release workflow starts the reproducible-build check against the APK it
  just published (two independent builds of the same commit, compared file
  by file, signature aside). Before, it had to be started by hand.
- **Android libraries in the licenses.** Each release now carries
  `android-runtime-dependencies.txt`, the exact list of Android libraries
  (AndroidX, Kotlin, SQLCipher and what they pull in) compiled into that
  APK. THIRD_PARTY_NOTICES now also lists the native ML-KEM code vendored in
  the repository (mlkem-native 2.0.0, Apache-2.0 OR ISC OR MIT) with its
  license text. The license texts of the Android libraries are not
  reproduced yet.

### Fixed
- **Navigation in the new interface** (found auditing the 0.1.55 APK):
  "Try it" in the guide opened from the Library or Settings now shows the
  chat where the example was typed; "Share → NIDO" and the new-chat
  shortcut show the chat even if another tab was open; Android's Back
  button closes the open menu or screen and returns to Chat instead of
  leaving the app; "My documents" in the side menu opens the Library on My
  documents.
- **Release notes on GitHub** no longer repeat the whole notes file (with
  the 0.1.1–0.1.18 history before the new changes and the limitations
  twice).
- **"The emergency number that's used here"** is no longer taken as a
  question about the United States ("usa" is also a Spanish verb).
- **Pack sharing no longer reports "complete" for a pack it did not
  save** (when no installer was connected, the receiver said "complete").
- **Choose the contact** when several are connected, instead of sending to
  the first one in the list; only connected contacts are offered.
- **An answer is no longer lost when you leave the app.** While the AI
  writes an answer, NIDO now shows a quiet "NIDO is answering…"
  notification (an Android foreground service). Some phones closed NIDO a
  few seconds after you switched apps, and the answer stopped half-way. It
  starts with each visible answer and stops when it ends; no sound, no
  pop-up; it stops by itself after 15 minutes if nothing stops it. Idea
  seen in BOAR; NIDO's own implementation. Needs the check on the
  tablets (start an answer, switch apps, come back) before release.

### Security
- **Private hello: no identity in clear with contacts that support it.**
  Automatic Bluetooth reconnection called the contact without naming it and
  sent the old hello with the permanent identity in clear; it now seals like
  a manual call. If the contact's private-hello mark cannot be read, NIDO no
  longer falls back to the plain hello: it does not call and says why.
- **New setting "Private hello only"** (Settings → Security, off by
  default): this phone never states its identity in clear — it does not
  call contacts on NIDO older than 0.1.49 or devices that are not contacts,
  and it does not answer plain hellos. The contacts list now marks contacts
  whose private hello is not confirmed yet. Off by default because it cuts
  off contacts who have not updated. Tested in CI only; needs the two-phone
  check before release.
- **Local Wi-Fi server on the Wi-Fi interface only.** While searching for
  contacts, the Wi-Fi server used to listen on every network interface
  (filtered by private address and subnet). It now listens only on the
  Wi-Fi network the phone is on, or on the hotspot it is sharing, so it does
  not exist on the mobile-data interface. With unusual interface names it
  falls back to the previous behaviour. Needs the two-phone check (same
  Wi-Fi, one phone as hotspot, Wi-Fi change mid-search) before release.

### Safety
- **Fixed answers where a mistake could kill.** Two kinds of question are
  now answered by NIDO's own checked text, never by the AI model:
  - Running a generator, grill, brazier, charcoal or a running car inside a
    home, garage, basement or tent: "No", even with doors and windows open,
    20 feet / 6 m from the house, CO alarms, and what to do if the alarm
    sounds or someone feels sick (US CPSC and CDC). A small model can answer
    "yes, with ventilation". Idea from BOAR's Cohazard; text and rules are
    NIDO's.
  - "What's the emergency number in…": only countries checked against an
    official source (United States, Puerto Rico, Mexico, Dominican Republic,
    Cuba, Spain, Portugal, Brazil), each with its source. With the NIDO
    Local pack installed, its 23 checked countries answer first. Any other
    country: NIDO says it has not checked it and does not guess.
  In Spanish, English and Portuguese. Questions that merely mention these
  things (cleaning the kitchen grill, a car parked in the garage) are not
  caught.

## 0.1.55-alpha — 2026-10-28

### Added
- **New interface.** A bottom bar puts the five main sections one tap away:
  Chat, Emergency, Library, NIDO and Settings.
  - **Emergency** (new) shows your country's checked emergency numbers with
    their source and date. "Call" opens the phone's dialer with the number
    typed in. "Describe what's happening" and quick guides (CPR, bleeding,
    choking, burns, earthquake, hurricane) write the question into the chat.
  - **Library** (new) gathers the knowledge packs (download, remove,
    multilingual search), your documents, the guide and prompt ideas. The
    packs are still in Settings too.
  - **Settings** is grouped into nine sections (security, assistant, models,
    memory, appearance, backup, diagnostics, help, danger zone) and has a
    search box. The security check, network log, crash diagnostics, agent
    permissions and activity, skills and scheduled tasks moved there from
    About. Settings also opens My memory, the execution telemetry, About and
    the backup key screen.
  - **Chat:** tone and deep research are chips next to the input. Deep
    research can now be switched on from the chat too. An emergency-number
    answer comes with "Call" buttons; they open the dialer.
  - **Chat history** has a search box.
  - **Wipe button:** now a red shield labelled "Wipe" instead of "SOS", so it
    isn't mistaken for asking for help.
  - **No control was removed.** Every button is still there, in its new place.
- **NIDO Local knowledge pack: 23 countries.** Guides by country, in
  Spanish and English, with the emergency numbers checked against an
  official source: Cuba, Dominican Republic, Puerto Rico, Mexico, Guatemala,
  Honduras, El Salvador, Nicaragua, Costa Rica, Panama, Colombia, Venezuela,
  Ecuador, Peru, Bolivia, Chile, Argentina, Uruguay, Paraguay, Spain,
  Portugal, Brazil and the United States. Where we could check it, also who
  issues warnings and what each official alert means (Cuba's cyclone phases,
  the COE alerts, NWS watches and warnings, Mexico's hurricane colors and
  earthquake alert, Chile's SAE, Spain's ES-Alert, Brazil's Civil Defense
  SMS, US Wireless Emergency Alerts). Optional download; it can also be
  passed phone to phone. Built in knowledge-packs-v5; the catalog entry
  needs the maintainer's signature.
- **Emergency numbers answered from verified facts.** Ask "what number do I
  call for an ambulance in Chile?" and, with NIDO Local installed, the answer
  comes straight from the pack's facts table: the number you asked for first,
  the others after, and the official source with the date it was checked. No
  search ranking and no model in between, so it can't be made up.
- **Weekly source check.** Every number in the packs is stored with the exact
  quote from its official page; a weekly check reopens each page and flags
  any quote that is gone, so a changed number is caught before the next
  release.

## 0.1.54-alpha — 2026-10-23

### Fixed
- **NIDO Esencial knowledge pack v4 — fact-checked guides.** Five guides
  were corrected against the current official guidelines (AHA and
  American Red Cross 2024, ERC 2021, WHO), in Spanish and English:
  12 severe allergy / anaphylaxis (a second adrenaline dose after
  5–10 minutes, only if help has not arrived), 14 chest pain / heart
  attack (chewable aspirin 162–325 mg), 20 drowning (ERC 2021 added to
  the sources), 22 bites and stings (the jellyfish vinegar advice was
  removed: it depends on the species and can worsen some stings),
  and 23 nose, eyes, teeth and ears (nosebleed: 15 minutes of
  continuous pressure; knocked-out tooth: rinse under 10 seconds).
  The signed catalog now pins the knowledge-packs-v4 release (PRs #136
  and #137); the v3 files stay published and pinned for 0.1.53. As
  before: no medical body has reviewed the pack and the Red Cross
  does not endorse it.

## 0.1.53-alpha — 2026-10-22

### Added
- **NIDO Esencial knowledge pack.** 116 offline guides (58 in Spanish and the
  same 58 in English) on first aid, health at home, disasters and survival,
  written by NIDO from public guidance: the IFRC and the American, Canadian
  and Spanish Red Cross societies, the AHA 2025 CPR guidelines, WHO, UNICEF,
  CDC, FEMA, NOAA and USGS. Offered in the Standard, Full and Encyclopedia
  installs, with a multilingual-search variant. The signed download catalog
  (signed in the pull request that added the pack) points at the
  knowledge-packs-v3 release, whose files match the catalog pins byte for
  byte. Every guide states that it does not replace a course and that
  emergency services come first; no medical body has reviewed the pack and
  the Red Cross does not endorse it.

## 0.1.52-alpha — 2026-10-22

Fixes from an independent security review of the code added in 0.1.48–0.1.51,
done by a reviewer that had not seen the code being written.

### Security
- **The handshake flaw that 0.1.48 fixed is now also caught on the first
  connection with a contact paired before 0.1.49.** That flaw is the
  "unknown key share", where a malicious contact makes two phones share a
  session while each one believes it is talking to someone else.
  - In that case, a message that is genuine for the session but addressed
    to another person used to be dropped silently, which left a session
    that went nowhere.
  - Now the phone recognises it, drops the connection and from then on
    requires that contact's signed confirmation, so the trick cannot be
    repeated.
  - Messages could never be read or forged, because they always carried
    sender and recipient inside the encryption.
  - **Correction:** the 0.1.48 notes said the first connection was already
    covered; for this case it was not, until now.
- **The private hello can no longer be switched off by an attacker.**
  Whether a contact supports it was also learned from an unsigned hint in
  its hello. Someone in between could remove that hint, and this phone would
  go back to calling that contact with its identity in clear. Now that
  knowledge is only ever added, never removed.
- The key that encrypts the first headers of a connection is erased as soon
  as it is no longer needed.

### Tests
- **Two complete NIDO phones end to end:** pair by QR code, connect,
  private hello, signed confirmation, new key per message with encrypted
  headers, and chat in both directions. The test also checks that no byte
  on the wire contains either phone's identity.

## 0.1.51-alpha — 2026-10-22

### Security
- **ML-KEM-768 now runs natively, with formally verified code.** The
  quantum-resistant part of NIDO-to-NIDO connections now uses mlkem-native
  v2.0.0, the implementation used by AWS-LC and Open Quantum Safe (libOQS):
  - its C code is proven memory-safe with CBMC;
  - its assembly for arm64 phones is proven correct and constant-time with
    HOL-Light.

  Before, it used a JavaScript library without an independent audit and
  without constant-time guarantees, which now stays only as a fallback.
- **Checked twice that nothing breaks:**
  - CI compiles the exact code shipped in the APK, on x86 and on arm64, and
    checks that it gives exactly the same bytes as before in 300 tests.
  - The phone repeats that check once before using it, and keeps the
    JavaScript version if anything differs.

  Phones with older NIDO versions keep working with this one.
- **The hardware vault is offered on the main screen.** Before, it was only
  in Settings → Security. It explains what happens if you ever remove the
  screen lock, asks you to confirm and turns it on with your fingerprint or
  PIN. It is not turned on by itself, because it needs a screen lock and
  that is your choice. "Not now" hides it for a week.
- **Checked against the public audits of other messengers.** The findings
  published against Threema (ETH Zürich), Signal's PQXDH, Briar (Cure53)
  and Matrix were compared one by one with NIDO's code
  ([`docs/security/LESSONS_FROM_PUBLIC_AUDITS.md`](docs/security/LESSONS_FROM_PUBLIC_AUDITS.md)).
  Two things were changed as a result:
  - On Android 11 and older, NIDO now ignores taps while another app draws
    over it, as Briar did after its audit. Android 12 and later already hid
    those overlays. Side effect: with a screen-filter app on, NIDO does not
    respond to taps until the filter is turned off.
  - The system log no longer records the Bluetooth or Wi-Fi address of the
    phones NIDO connects to.
- **Scope for a professional security audit:**
  [`docs/security/AUDIT_SCOPE.md`](docs/security/AUDIT_SCOPE.md) lists what
  to review, what has already been checked and how, and the weaknesses we
  know of.

## 0.1.50-alpha — 2026-10-22

### Security
- **Encrypted headers in NIDO-to-NIDO messages.** Each message already had
  its own key. Its header still travelled in the clear: the per-message
  ratchet key, the message counters and, in the first messages, the ML-KEM
  ciphertext. Someone recording nearby could count messages and follow
  turns. Now the whole message, header included, goes inside a second
  encrypted box.
  - Signal does not encrypt these headers.
  - The box key comes from the session root, which also mixes in ML-KEM,
    so a future quantum computer cannot read those headers either. The
    only exception is the first messages, before the other phone has that
    root.
  - Used when both phones have 0.1.50 or later. With an older NIDO,
    messages go as in 0.1.49.
  - Once a connection uses encrypted headers, a message without the box is
    rejected, so nobody can force a fall back.

## 0.1.49-alpha — 2026-10-22

### Security
- **The strongest NIDO-to-NIDO protections are now on by default.** Before,
  you had to turn them on in Settings:
  - **Private hello:** the first messages of a connection are sealed, so
    nobody nearby can see who is calling.
  - **A new key for every message** (Double Ratchet) and **ML-KEM-768** in
    every connection, against future quantum computers.

  They are used when the other phone supports them. With an older NIDO,
  the connection uses what that phone supports, as before. They can still
  be turned off in Settings.
- **Protected from the very first connection.** The pairing QR code now says
  what your NIDO supports. A new contact uses the private hello and the
  signed confirmation from 0.1.48 from the first connection, instead of
  learning it during that connection, which was the one an attacker could
  try to downgrade. An older NIDO reads the QR code as always.

## 0.1.48-alpha — 2026-10-22

### Security
- **Closed a weakness that formal verification found in the NIDO-to-NIDO
  handshake.** The protocol is now checked with ProVerif, a research tool
  that proves security properties against an attacker who controls the
  whole network. It found an "unknown key share": the signatures in the
  handshake did not say *who they were meant for*, so a malicious contact
  could make one phone accept a connection "with B" that B believed it was
  having with someone else. It could not read or forge messages (every
  message names sender and recipient inside the encryption, and that is
  checked), but it was a real flaw in the handshake.
- The handshake confirmation now carries a second signature that also names
  the recipient. A confirmation made for someone else is rejected.
  - Once a contact has used it, it is always required. If someone strips it
    off, even on the very first connection, the phone notices inside the
    encrypted session, drops the connection and keeps requiring it.
  - Phones with an older NIDO still connect as before. The fix applies as
    soon as both phones have 0.1.48.
  - The formal model with the fix (`formal/nido_handshake_v2.pv`) proves
    that both sides agree on who they are talking to.
- Formal verification of the protocol runs in CI on every protocol change
  (`formal/`, see `formal/README.md`). It proves that messages stay secret
  and authentic, also against a malicious contact, and that what is sent
  with the post-quantum mode stays secret even if X25519 is broken later.

## 0.1.47-alpha — 2026-10-22

Fixes from a full audit of NIDO.

### Fixed
- **"Erase all data" and the panic button now really erase everything.**
  Before, these stayed on the phone: local backups made from Settings (all
  your chats, encrypted with the key you were shown), the copy NIDO keeps
  when restoring a backup, the list of revoked contacts, and the settings
  file that showed, for example, that the panic button was on. Now they are
  deleted too, and the erase fails loudly if any of them survives.
- **Disappearing messages no longer survive in backups.** A backup now
  leaves them out (as Signal does), and the copy kept after restoring a
  backup is deleted the next time NIDO opens normally.
- **You get a notice when a NIDO message arrives** with the app in the
  background. It says only "New NIDO message": not who wrote it, not what
  they wrote, and it is hidden on the lock screen. The privacy policy
  already promised message notifications; they did not exist.

### Security
- **Local Wi-Fi: at most 2 connections from the same device**, and a
  device that connects has 20 seconds to say hello. Before, one device on
  your network could fill all 8 connection slots and keep your contacts
  out.
- The NIDO chat no longer writes to the database every 4 seconds while it
  is open; it only does so when a disappearing message starts its timer.
- The old Bluetooth permissions are limited to Android 11 and earlier, as
  Android recommends.
- Every build now lists the final Android permissions and the parts of
  the app other apps can open, so they can be reviewed on each release.
  The first list showed things libraries added that NIDO never uses, now
  removed: the Firebase push-notification receiver and its permission,
  "display over other apps", Google Play's install referrer and permission
  to edit your contacts (NIDO only reads them, when you ask).
- **Reproducible builds:** found why two builds of the same code sometimes
  differed: React Native stored the IP address of the machine that built
  the app inside it (for its development server, unused in the released
  app). It is now fixed to the same value on every machine. Two independent
  builds of this release now match in all 1,554 files (signature excluded).

## 0.1.46-alpha — 2026-10-22

This release brings over the security features of Signal and Briar that
NIDO did not have yet. The new connection protocol is off by default until
it is tested on two phones.

### Added
- **New key for every message, and quantum-resistant connections
  (experimental, off by default)**: Settings → Security. When both phones
  have it on, every message is encrypted with its own key that is erased
  after use (the Double Ratchet design used by Signal): a key stolen from
  memory does not open earlier messages, and the conversation heals on its
  own after the next reply. Each connection also mixes in ML-KEM-768
  (FIPS 203) with the existing X25519 key, so traffic recorded today stays
  closed even to a future quantum computer. If one phone has it off or runs
  an older NIDO, the connection works exactly as before.
- **Disappearing messages**: in a NIDO-to-NIDO chat, tap the timer next to
  the contact's name (5 minutes to 4 weeks). New messages delete themselves
  on both phones: for the sender the time counts from sending, for the
  receiver from when they see it, like Signal. Either side can change it;
  the other phone takes the newest setting with the next message.
- **Panic button (off by default)**: Settings → Security → Panic button.
  It puts an SOS button on the main screen; holding it for 3 seconds erases
  all NIDO data at once, without asking for a fingerprint. Turning it on
  asks for your fingerprint or PIN.
- **Incognito keyboard**: every text field in NIDO asks the keyboard not
  to learn from what you type (no new words in its dictionary, no
  suggestions based on your chats), like Signal's incognito keyboard. Major
  keyboards respect this; NIDO cannot force one that ignores it.

### Security
- **Message padding**: NIDO-to-NIDO messages are padded to fixed sizes, so
  their length no longer gives away the length of what you wrote. Older
  versions of NIDO read padded messages normally.
- **Deleted messages are overwritten** inside the encrypted database
  instead of being left in free space.
- **Fuzzing**: everything that reads data from another phone or a QR code
  is now tested with mutated and random inputs on every change, and with
  100,000 cases per target every week. Writing these checks turned up
  three handshake parsers that failed with a raw error on inputs like
  `null`; they now reject them cleanly.
- **Towards reproducible builds**: a new check builds the APK twice on
  separate machines and compares them file by file (and, on request, against
  the published APK); `scripts/compare-apk.py` lets anyone do the same. The
  first run found 1,553 of 1,554 files identical; the compiled resource table
  (`resources.arsc`) still differs, so the build is **not reproducible yet**.

## 0.1.45-alpha — 2026-10-21

### Fixed
- **Over Bluetooth, the phone that receives a connection no longer
  reveals who it is to strangers.** It now stays silent until the caller
  proves to be one of your paired contacts, as it already did over local
  Wi-Fi. Before, any nearby device that connected to NIDO's Bluetooth
  service received your NIDO identity, signed. Our earlier notes said this
  was already fixed for Bluetooth; it was not, and the privacy policy in
  0.1.44 repeated that mistake. Phones on older versions still connect.

### Added
- **Private hello (experimental, off by default)**: Settings → Security →
  Private hello. When on, and the contact you call also has
  0.1.45 or later, the first messages of the connection are sealed, so
  nobody nearby can see who is calling or link two of your connections.
  Turn it on in both phones to test it; if connecting fails, turn it off.

### Security
- **Delegated tasks are bound to the live connection.** A task permission
  issued to a contact now only works in the same encrypted session it was
  sent in; a copied permission cannot be reused later. (Our docs already
  said this; the code did not do it.) Both phones need 0.1.45.
- **Bluetooth: at most 8 connections at once, and nothing large before the
  hello.** Before, nearby devices could open unlimited connections or send
  big frames before proving who they are.
- **Local Wi-Fi only accepts phones on the same network.** Some mobile
  carriers give their customers private addresses; another customer of the
  same carrier could reach NIDO's Wi-Fi route over mobile data while you
  were searching for contacts.
- **The security check in About shows whether hardware protection is on**
  and how to turn it on.

## 0.1.44-alpha — 2026-10-21

A security and privacy hardening release. Nothing about how NIDO-to-NIDO
connections work changed.

### Added
- **Protection against fake overlays (tapjacking).** On Android 12 and
  later, other apps can no longer draw on top of NIDO while it is on
  screen, so nobody can place a fake button over a confirmation.

### Changed
- **Erasing all data asks for your fingerprint or PIN**, like viewing the
  backup key or restoring already did. If you cancel, nothing is erased.
- **Your custom system prompt is stored encrypted** in the phone's secure
  storage instead of the plain settings file. An existing prompt moves
  there automatically the first time it is read.
- **The pairing code is copied as private**: on Android 13 and later it no
  longer shows in the clipboard preview or the keyboard's clipboard
  history.
- **The privacy policy now describes the local Wi-Fi route** (what is
  announced on the network and who can see it) and says plainly what is
  not hidden yet: the phone that starts a connection sends its public key
  in clear.

### Behind the scenes
- Every GitHub Action used to build NIDO is pinned to an exact commit.
- The dependency audit runs every week and on every change to `main`.
- Each release includes a list of its components (SBOM, CycloneDX).
- The security checklist (`docs/security/MASVS_CHECKLIST.md`) is up to
  date with this version.

## 0.1.43-alpha — 2026-10-16

This release watches the router itself. Every route a message can take
is now inventoried in the code, and the test suite fails if a route is
ever left unclassified. The phrase sweep grew from 5,871 to 6,550
generated phrases, with five more families measured — contacts,
calendar, managing reminders, deleting notes and the weekly plan, in
Spanish, English and Portuguese. Measuring them found three real bugs,
fixed below; after the fixes those families pass in full, and 120
phrases that almost sound like commands (but are conversation) now
correctly stay conversation. Ten routes still have no measured family;
they are listed in the code as pending, on purpose.

### Fixed
- **Sentences that mention a phone or a number are no longer treated
  as a contact search.** "The phone in my house stopped working", "I
  lost Juan's number" or «o telefone de casa não funciona mais» opened
  the contact search with the whole sentence as the name. Bare forms
  like "Ana's number" now only search when what follows really looks
  like a name; real searches ("what's Ana's number", «teléfono de mi
  mamá») work as before.
- **Portuguese text messages**: «envia uma mensagem de texto para a
  Ana» (with the feminine article) fell through to the AI model; it is
  handled directly now, like the masculine form already was.
- **Portuguese calendar events without a title**: «cria um evento
  amanhã» was discarded because the event had no title; it now gets
  the generic title («Evento») instead of being dropped. Questions
  disguised as events («agenda de hoy») still add nothing.

### Added
- **Dropped commands are counted on the device.** When NIDO prepares a
  command as a tappable chip and the chip is dropped without running —
  the text was edited, the language or mode changed, a new chat was
  started, another chat was opened, it was dismissed, or the tap came
  too late — Telemetry now shows "Dropped chips: N" with the count per
  reason. Only the reason is stored, never the text, and dropped chips
  do not count as messages in the router's numbers.

## 0.1.42-alpha — 2026-10-15

The router (the part that handles commands on the phone without the AI
model) was tested against 5,871 generated phrases: each of the usual
commands written the way people type them, with a filler word in front
("hey,", "by the way,", "please"), double spaces, a space before the
question mark, no accents, capitals, or a final period. Before this
release about a third of those still went to the AI model or were taken
for conversation; now nearly all of them are handled directly. The phrases
are generated, so these numbers are not what real use looks like; the log
of missed phrases on the device stays the real measure.

### Fixed
- **Filler words and extra spaces no longer break commands.** "Hey,
  remind me…", "by the way, my favourite colour is…", "please, what is
  2+2" or "set a timer  for 5 minutes ?" now work the same as without them,
  in Spanish, English and Portuguese.
- **More reminder and timer forms**: "can you remind me…", "add a
  reminder…", "set a timer for half an hour", "count 5 minutes", and
  Portuguese «timer».
- **"7 squared", "3 cubed"** are calculated on the phone.
- **More ways of telling NIDO something to remember**: "just so you know…",
  "for the record…", "I want you to remember…", "save in your memory
  that…" (no longer saved as a note), and facts such as "I have 2 kids" or
  "I'm married".
- **Questions about something you saved** are answered from your memory
  even when they are not in the first person ("where is the wifi
  password?" when you saved "the wifi password is on the fridge"), and
  "where did I leave the car?" works with the past tense.

### Added
- The phrase sweep is kept in the repository as a test
  (`src/eval/routerSweep.pure.test.ts`): it fails if a later change makes
  any family of commands drop below its current level, or if ordinary
  conversation ever triggers an action.

## 0.1.41-alpha — 2026-10-14

Fixes found by testing on a real tablet with the new "phrases the router
missed" log: every item below was a phrase that went wrong on the device.

### Fixed
- **Corrections to your memory are no longer lost.** If NIDO had "my
  birthday is May 5" saved and you said "my birthday is May 3", it kept the
  old date because the two sentences looked alike. Now the latest thing you
  say wins; repeating a fact with more detail still keeps the detailed one.
- **More ways of asking NIDO to remember things are understood without the
  AI model** (faster, and they no longer fail): "keep in mind that…",
  "from now on…" (saved as a preference; it used to answer with the time),
  "don't let me forget that…", and facts about your diet and allergies such
  as "I'm vegetarian" or "I'm allergic to peanuts", also with "by the way"
  in front. In Spanish and Portuguese as well.
- **Reminders asked as a question** ("on Friday at 6 can you remind me to
  call my aunt?") now create the reminder. A reminder title no longer keeps
  a stray leading "que" in Spanish.
- **"What day is December 25?"** is answered with the weekday, calculated
  on the phone, in Spanish, English and Portuguese.
- **Unit conversions with a typo** ("grades" for "grados") are no longer
  sent to the AI model, which could get the direction wrong.
- **"What do you know about me ?"** with a space before the question mark
  now lists what you told NIDO instead of going to the knowledge base.
- **Answers that cite sources no longer show the model looping** ("the
  trend of the generalization of the trend of…"): the repeated text is cut
  there too.

### Changed
- The "phrases the router missed" log (Execution Telemetry, off by default)
  now also keeps messages that look like a command but that NIDO took for
  conversation, which were invisible before. Its switch is easier to see
  and shows whether it is on.

## 0.1.40-alpha — 2026-10-14

### Added
- **About → Licenses.** NIDO now shows, inside the app, the licenses that
  apply to it: its own MIT license (with the notice of BOAR, the project it
  started from), the license of every AI model and knowledge pack you can
  download (with the conditions that matter, such as the LFM2.5 license's
  limit on commercial use), the credit and CC BY-SA 4.0 license of the
  Wikipedia text that comes inside the app, and the full license text of
  each open-source package the app is built with.

### Changed
- The license documents in the repository were reviewed and brought up to
  date: a refreshed model license audit (Qwen3-0.6B and the multilingual
  search model included), a new `THIRD_PARTY_NOTICES.md`, and corrections
  in `ATTRIBUTION.md` (the MIT license asks to keep the copyright notice; a
  visible credit is appreciated but not required).

## 0.1.39-alpha — 2026-10-14

### Added
- **NIDO now measures what its command router misses.** When a message
  that looks like a command ("remind me…", "save…", "convert…") is not
  recognized by NIDO's built-in router, it goes to the AI model instead.
  Until now a miss like that looked like a model mistake. The Execution
  Telemetry screen (menu) now shows, for the commands you
  send: how many were handled by the router, how many reached the model,
  how many times the model had to ask for a tool the router should have
  caught (and which tools), and how many needed a retry. Only counts and
  tool names are kept, never the text of your messages.
- **Optional: keep the phrases the router missed.** Off by default. If you
  turn it on in the same screen, NIDO keeps on your phone (encrypted) the
  last 50 commands that the model had to handle, so you can see which ones
  the router is missing, copy them and report them. They never leave the
  phone, and turning the option off deletes them.

### Fixed
- When the model failed to save something to memory ("I couldn't save
  that"), the measurement counted it as a model answer instead of as "not
  understood". It is now counted correctly.

## 0.1.38-alpha — 2026-10-14

### Changed
- **Pasted and shared text is never treated as a command.** Text you paste
  into the chat or share to NIDO from another app is treated as quoted
  content: if it says "remind me…" or "delete my notes", NIDO reads it but
  does not act on it. Before, sharing a text and tapping send ran it as if
  you had typed it. What you type, dictate with the chat microphone or pick
  from NIDO's own examples still works as a command.
- **One message, one action — and you tap to run it when there's more.** If
  a message has a command plus something else ("remind me to buy bread
  tomorrow and then write a poem"), NIDO no longer guesses: it shows the
  command as a button above the text box, and nothing runs until you tap
  it. The rest stays in the box as a draft to send separately. With two
  commands, only the first is prepared; the second stays in the draft. The
  button disappears if you edit the text, change the language or switch
  modes.
- A message that is just one command ("remind me to buy bread tomorrow at
  9", "set a 5 minute timer") still runs right away, as before. All of
  NIDO's examples keep working exactly the same.

## 0.1.37-alpha — 2026-10-14

An independent audit of everything added to the assistant since 0.1.19.
Nothing from outside (another NIDO, a document, a note, a knowledge pack) can
take control; these are the behaviour bugs it found, all fixed and tested.

### Fixed
- After "what should I remind you?", only your answer counts. A timer,
  another reminder, a question, "yes", "ok" or "no, thanks" are no longer
  turned into a reminder, and the question is forgotten after one message,
  when you start a new chat, switch conversations or change language. A
  repeating request ("every Monday") keeps repeating after you answer.
- "Create a story…", "ponme una canción…" and phrases that only quote "remind
  me" no longer create reminders or memories. "Let me know if it rains" is
  not a reminder (NIDO can't check conditions).
- "Every 8 hours", "every other day", "biweekly", "Monday to Friday": NIDO
  saves the reminder once and says so, instead of claiming it will repeat
  daily or weekly.
- After "Which one?" (deleting or reading a note), a later command with a
  number in it ("set a 2 minute timer") no longer picks a note. The question
  expires after 3 minutes.
- "Every month on the 31st" fires on the 31st (skipping shorter months), not
  on the 1st. Repeating reminders keep their time after a daylight-saving
  change. "Every year on February 30" is not saved with today's date.
- Names: "my sister is called Ana and her birthday is May 3" saves "Ana" (not
  "Ana And"), and that birthday repeats every year. With Reminders turned
  off, saving a birthday no longer creates a reminder.
- "I can't remember the capital of Peru" is answered, not saved as a memory.
  "Today is 14/10" is not calculated as a division.
- The loop guard no longer cuts code blocks, tables or separator lines.
- Showing the backup key now fails safe if the phone's lock status can't be
  read (before, it was treated as a phone with no lock).
- The release build runs the same checks as CI (component tests and download
  pins).

## 0.1.36-alpha — 2026-10-14

### Fixed
- Fewer unrelated sources under answers with multilingual search on. The
  best match now has to stand out from the rest of the results, not just
  pass a fixed score. Measured on the built-in corpus: wrong sources 20 % →
  10 %; with the Vital pack: 33 % → 22 %. No correct answers were lost.

## 0.1.35-alpha — 2026-10-14

### Added
- Reminders that repeat every month or every year: "remind me to pay rent
  on the 1st of every month", "recuérdame cada año el 15 de marzo…", "me
  lembra todo dia 5 de cada mês…". Birthdays saved to memory ("my mom's
  birthday is March 15th") now get a reminder that repeats every year
  (before, it fired only once). "Every 2 days" is still not supported and
  NIDO says so.

### Fixed
- "Ponme un recordatorio para el lunes" → NIDO asks what to remind → the
  answer ("pagar la luz") now creates the reminder. Before, that answer
  went to the model and nothing was saved. "No"/"cancel" drops it.
- Same request, every language (second sweep): "set an alarm for 7",
  "coloca um alarme às 7", "10 minute timer", "agrega una reunión el
  lunes…", "adiciona uma reunião…", "qué hay pendiente", "o que tem
  pendente", and "what's your name / cuál es tu nombre / qual é o seu
  nome" now get their direct answer instead of the model. An alarm with no
  time of day ("alarm for 7") is in the morning, like "wake me at 7".
- Reminder titles no longer keep the calendar date inside ("el 15 de marzo
  el cumpleaños…" → "el cumpleaños de mamá").

## 0.1.34-alpha — 2026-10-13

Fixes from the physical test on the Galaxy Tab A9+.

### Fixed
- The small model could get stuck repeating the same words ("…las
  aluminosas, las aluminosas, las aluminosas…") until it ran out of
  tokens. NIDO now detects the loop, stops generating (saves battery) and
  keeps only the first occurrence. Answers with sources and answers
  without sources now both use a mild repetition penalty (answers without
  sources had none at all).
- My Memory → Reminders showed raw UTC dates ("2026-10-15T01:00:00.000Z",
  which looks like the next day in the Americas). Now: "Wednesday,
  October 14 at 6:00 PM", in the phone's time and language.
- The keyboard autocorrects "Cuánto" to "Canton": "Canton falta para
  navidad" and "Canton es 15% de 200" now work like the real question.
  Countdowns to named days (Christmas, New Year…) accept loose phrasings
  ("falta mucho para navidad", "days till christmas", "falta pouco para o
  natal").
- "Ayúdame a planear mi semana…" uses the weekly-plan template instead of
  the model.

## 0.1.33-alpha — 2026-10-13

Measuring the router (the code that decides what to do with each message
before the model).

### Added
- Menu → Telemetry now shows "Route decision (no model)": how long NIDO
  takes to decide on each message (median, p95, max) and where messages
  end up — solved without the model, with the model, "didn't understand",
  or normal conversation. Only times and counts are stored on the phone,
  never the text. "Clear" also clears these.

### Fixed
- Pasting a very long run of digits ("what is 1111…+") made the calculator
  check take quadratic time (about 110 ms with 4,000 characters on a PC,
  likely seconds on a phone), paid several times per message, freezing
  the screen. Anything over 120 characters is no longer treated as a sum.
- A new CI check sends hostile 4,000-character messages (the chat maximum)
  through every router step with a time budget, so a slow pattern can't
  slip in again.

## 0.1.32-alpha — 2026-10-13

Pending items from the backlog, one by one, each with its own tests.

### Added
- Repeating reminders: "remind me every day at 8 to take my pill",
  "recuérdame cada lunes sacar la basura", "me lembra toda sexta de pagar
  a conta". Every day or every week, in Spanish, English and Portuguese.
  The phone fires them on its own (daily/weekly system alarm) even if NIDO
  is closed; the list shows "every Monday at 9:00". "Every month" is still
  not supported and NIDO says so instead of pretending.
- Countdowns: "how many days until Christmas", "cuánto falta para Navidad",
  "quanto falta para o Natal", or any date — counted on the phone, not
  guessed by the model.
- Settings → memory shows whether exact alarms are allowed (Android 12+)
  and a button to allow them; without it, reminders can arrive minutes
  late while the phone sleeps.

### Fixed
- "Ponme un recordatorio para el lunes" (a date but nothing to remind)
  now asks what to remind instead of going to the model. Same for "set a
  reminder for 5pm" and "me põe um lembrete para segunda".
- The restore-with-key screen is now protected from screenshots and
  screen recording, like the screen that shows the key.
- The exact-alarm module was never compiled into the app (it had no
  Android build file).
- NIDO messages accept the same phrasings in all three languages:
  "escríbele a Ana que…", "write to Ana that…", "diz/fala/escreve para a
  Ana que…", "send Ana a NIDO message saying…", "manda pelo NIDO para…".
  "Tell me that…" / "diz pra mim…" are no longer taken as a message to a
  contact called "me". The outbox note says the same in every language.
- Deleting a reminder from My Memory now also cancels its scheduled
  notification.

## 0.1.31-alpha — 2026-10-13

Audit of the assistant loop in Spanish, English and Portuguese: ~200
real phrases sent through the same chain the chat uses.

### Fixed
- "Manda por nido a Ana que llego tarde" — the exact phrasing NIDO itself
  suggests when the text is missing — went to the model and failed. Also
  "envía por nido a Ana: …" and "mándale a Ana por nido que …".
- "Cancel the timer" / "cancela el temporizador" / "cancela o temporizador"
  cancel it (before, the model could say it did without doing anything).
- "Forget my favorite color" / "olvida…" / "esqueça…" get an honest answer
  (where to delete it: menu → My Memory) instead of a possible fake "done".
- "My mom's birthday is March 15" is saved with its reminder in English
  too (Spanish and Portuguese already were).
- "Add a meeting on Monday at 9", "marca reunião segunda às 9", "minha
  agenda desta semana", "what's pending", "qué tengo pendiente", "hora",
  "time please", "2 to the power of 8" now reach their feature.
- Event titles ending in "-ão" before a weekday lost their last letter
  ("reunião segunda" → "reuniã").
- Spanish and Portuguese share verbs ("anota que…"): with the app in
  Portuguese the answer was in Spanish. The app language now decides when
  the phrase isn't clearly the other language.
- Dates and messages from notes, NIDO inbox, calendar and conversion
  errors are in the app language (they were always Spanish).
- Conversions show 4 decimals ("3.1069 mi", not "3.1068559612 mi").
- The weekly plan uses 24-hour times in Spanish and Portuguese.
- Saving a person says "I'll remember Marta (mom)" instead of "saved to my
  contacts", which sounded like the phone's contacts.

## 0.1.30-alpha — 2026-10-13

Everyday phrases that went to the small model (which can invent the time
or a result) now have a direct, exact answer.

### Fixed
- "Tell me the time" / "dime la hora" / "me diz as horas" read the clock
  instead of asking the model.
- "How many miles are 10 km" also in the feminine Spanish and Portuguese
  forms ("cuántas millas son 10 km", "quantas milhas são 10 km").
- "Open youtube.com" works without typing https:// (the confirmation still
  shows the full address). File names like "notas.pdf" are not links.
- "Set a reminder for 5pm", "pon una alarma a las 7", "don't let me
  forget to call mom", "no me dejes olvidar comprar pan" create the
  reminder directly.
- "La raíz de 16" without "cuadrada" is the square root.

## 0.1.29-alpha — 2026-10-13

Security and privacy fixes from the October 13 audit, plus the
maintenance updates (Dependabot) already on main.

### Security
- Deleting a note or reminder through the assistant now only happens if
  what you confirmed is what is stored. The confirmation showed the name
  the model sent; text hidden in a document or message could make it ask
  to delete one note while showing you another name.
- The backup key is shown in a layer of the app's own window, which is
  protected from screenshots, screen recording and the Recents preview.
  The shared key dialog from 0.1.27 used a separate window that the
  protection might not cover.
- Restoring a backup on a phone without an encryption key is refused (use
  "Restore with the backup's key"): there was no way to check the file,
  and a crafted one could be accepted. With a key, a backup is only
  accepted if it actually opens with it.
- Files extracted from a backup bundle are deleted after restoring.
- Release builds use third-party GitHub Actions pinned to exact commits:
  the job that signs the APK no longer trusts a movable tag.

### Privacy
- Notifications sent right away (scheduled task results, overdue
  reminders at startup) use the reminders channel, hidden on the lock
  screen. They used the default channel, which showed the text — and
  scheduled tasks can read your notes since 0.1.24.

### Changed
- One rule for every backup-key gate (create, view, rotate, restore, in
  Backup and in Settings): unlock with your fingerprint or PIN; if the
  phone has neither, NIDO warns you clearly and continues, instead of
  blocking in some places and not in others.
- Android version code bumped again (it had stayed at 19 since 0.1.18);
  backups record the right app version.

## 0.1.28-alpha — 2026-10-12

Everything the full audit found, fixed. Mostly words in the wrong language.

### Fixed
- NIDO-to-NIDO errors now always speak your language. A few screens
  still showed the transport's raw technical Spanish; they now use
  the same plain-language error mapping as the rest of the NIDO
  screen, in Spanish, English and Portuguese.
- The overdue-reminder notification shown at startup always had a
  Spanish title; it now uses the localized title, like every other
  notification.
- The crash report you can copy from About is written in your
  language too (its headings used to be Spanish only).
- The guide and the empty Contacts state no longer tell you to scan
  the other person's code: there is no camera in the app yet.
  Pairing is show your code, paste theirs as text — which is what
  the pairing screen already said.

### Under the hood
- The component test suites run in CI again. They had been red and
  invisible since October 10 (stale test mocks and untransformed
  Expo modules); all 5 suites pass now, and CI fails if they break.
- Corrected the security roadmap's baseline table: it still said
  "not done" for screenshot/clipboard protection, data-extraction
  rules and physical two-device tests. All three were already in.

## 0.1.27-alpha — 2026-10-12

One backup flow, the same from every entry point.

### Fixed
- Creating a backup from Settings showed the encryption key in a
  system alert whose text cannot be copied: the key could only be
  written down by hand or photographed, and that screen had no way
  to save the backup to a folder. Settings now uses the same
  copyable key dialog as the backup screen (secure copy that clears
  itself after 60 seconds, with a visible confirmation) and adds
  the "Save to Downloads" button, which stores the encrypted backup
  files in a folder you pick. The key itself is never written to
  that folder, and the unlock check before showing it is unchanged.

## 0.1.26-alpha — 2026-10-12

Security fix for devices without biometric hardware.

### Fixed
- The access gate only asked Android about biometrics. On a device
  with no fingerprint or face hardware (for example a Galaxy Tab A9+),
  setting a system PIN was invisible to the gate: the lock screen
  claimed "no biometrics or PIN set up" with the PIN in place, and
  protected actions such as creating a backup failed with
  "Authentication cancelled." The gate now also reads the enrolled
  security level, so a device credential (PIN, pattern or password)
  counts as enrollment and the system prompt accepts it — the
  fallback the gate's policy always documented.

## 0.1.25-alpha — 2026-10-12

The in-app guide learns everything the last versions added, and the
loose ends found while physically testing 0.1.24 are fixed.

### The guide
- The Memory lesson now explains how your memory is organized
  (Facts, People, Notes, Reminders) and teaches by doing: tap a
  save example, then the matching question ("My mom's name is
  Marta" → "What's my mom's name?", your favorite color, where you
  live, your birthday), in Spanish, English and Portuguese.
- The Reminders lesson includes the timer, the Notes lesson the
  quick "note: …" form, and the Privacy lesson answers "Where do
  you store my data?" — every guide example is verified by an
  automated test against the real routers in the three languages.

### Fixed
- "Which one?" now waits for your answer. When reading or deleting
  matched several notes or reminders, the reply ("cumpleaños",
  "the first one", "cancel") started a new turn and the choice was
  lost; the question now keeps its state between messages.
- Dictation fusions in memory questions: "mima" (a fused "mi
  mamá") and its family now reach the memory answer ("Tu mamá se
  llama Marta.") instead of falling through to the model.
- The create-event confirmation dialog showed the raw UTC instant
  ("2026-10-16T17:00:00.000Z"); it now shows the local date and
  time in your language.

### Documentation
- The Bluetooth identity limitation is closed: the fix (NIDO does
  not speak first on incoming connections) is verified on two
  physical devices. Backup wording matches the shipped
  restore-with-key, and the README and roadmap reflect the current
  physical validation status.

## 0.1.24-alpha — 2026-10-12

Fixes from a full reachability audit: every responder the in-app
guide teaches was probed end to end in Spanish, English and
Portuguese, and the phrases that silently fell through were fixed.

### Fixed
- "Where do you store my data?" (and its Spanish/Portuguese forms)
  now reaches the deterministic privacy answer instead of falling
  through: the natural second-person phrasing was not covered, only
  the impersonal one.
- Deleting in natural English works: "delete the birthday note" and
  "delete the dentist reminder" now reach the delete flow with
  confirmation, instead of being deflected to general knowledge.
- The guide's own example "schedule dentist on Friday at 10" now
  creates the event titled "dentist" (it was saved as "dentist on").
- Sending "a message to Juan por nido: …" no longer swallows the
  channel mark into the recipient's name, and the "vía nido" form
  is understood too.
- Notes can be found across languages: a note saved as "cumpleaños
  de Ana" is now read, searched and deleted when you ask for the
  "birthday" note, and searching for "flowers" finds "flores".
- The weekly plan answers in Portuguese when you ask in Portuguese,
  including Portuguese work hours ("trabalho das 8 às 17") and
  family time ("família").
- "Don't forget that Friday is Ana's birthday" (Spanish, English,
  Portuguese) now creates the reminder as well as saving the fact;
  before, the weekday-only date was silently dropped.
- Scheduled tasks can actually read your notes (a task asking to
  "search my notes" answered "you have no notes" even when you
  did), and they answer in your language, Portuguese included.
- Note search ignores filler openings ("busca en mis notas algo
  sobre flores" now searches for "flores").
- The English birthday answer for a relative no longer starts with
  a lowercase letter.

### Internal
- The audit's 118 probes now live in the test suite as permanent
  end-to-end composition tests (chat and scheduled tasks), so a
  responder can no longer be green piece by piece while the
  composed path is broken.

## 0.1.23-alpha — 2026-10-12

### Fixed
- Asking back about your own life now works in your own words, not
  just in a few fixed phrasings. Since 0.1.22, telling NIDO things
  saves them ("My favorite color is green" is stored), but generic
  questions like "What's my favorite color?", "Where do I live?" or
  "What car do I have?" still fell through to the offline knowledge
  base, which knows nothing about you. For first-person questions
  the chat now checks your saved memory first: when a saved fact
  clearly matches, the answer quotes it ("From what you told me:
  …") in Spanish, English and Portuguese. When nothing matches,
  the question follows the exact same path as before, so questions
  about your documents and ordinary small talk are untouched.

## 0.1.22-alpha — 2026-10-12

### Fixed
- Telling NIDO about your life in plain words now actually saves it.
  The chat only sent a message to the agent when it sounded like an
  explicit command ("remember that…"), so natural statements fell
  through to the offline knowledge base instead: "My mom's name is
  Marta" was answered with a Madrid Metro station, "What's my mom's
  name?" could not be answered from memory, and even "Set a timer for
  2 minutes" was treated as small talk. The intent gate now checks
  the same detectors the agent itself uses — people, your own name,
  implicit facts, memory questions, timers, reminders and weekly
  plans — in Spanish, English and Portuguese.

## 0.1.21-alpha — 2026-10-12

A new model in the catalog, and a full audit of how NIDO treats every
model it ships. Each catalog entry was checked against its maker's
official specs, and the mismatches were fixed: memory estimates that
were far too optimistic, chat templates not being used on every route,
and manufacturer sampling recipes that never reached the engine.

### Added
- Qwen3-0.6B (Q4_K_M) in the model catalog as an optional download:
  the newest generation of the light model, stronger at following
  instructions than Qwen2.5-0.5B at the same ~0.4GB size. It runs with
  its thinking mode switched off, so it answers directly like the
  other models.
- Manufacturer sampling recipes are now applied per model, under the
  app's per-task settings: Qwen models get their published
  top_p 0.8 / top_k 20, Gemma 4 its top_p 0.95 / top_k 64, and
  LFM2.5 its full official recipe (temperature 0.2, top_k 80,
  repetition penalty 1.05).

### Fixed
- Memory (RAM) estimates before loading a model were far too
  optimistic for the heavy models, because three catalog entries did
  not declare their real architecture. Phi-3.5-mini's context cache
  is about 13x larger than the old estimate (~1.5GB at 4k context),
  Qwen2.5-7B's about 2x. All entries now declare their real profile,
  so the pre-flight check can refuse a load the device cannot hold
  instead of dying mid-conversation.
- Phi-3.5-mini and Qwen2.5-7B now use their own chat templates on the
  adaptive route too, not just in direct chat — the same model no
  longer behaves differently depending on the route.
- LFM2.5-8B-A1B is a reasoning-only model and was treated like a
  plain chat model: with the normal answer budget its replies could
  spend every token thinking and never produce an answer. It now
  gets a 2048-token floor on answer paths, its official sampling
  recipe, and its chain of thought is kept out of the saved answer
  text (the model still reasons; you just read the answer).
- Release notes are now composed from this changelog for the exact
  version being published. Earlier alphas shipped with the previous
  version's notes because the workflow read a static file; the job
  now refuses to publish if the version has no changelog section.

## 0.1.20-alpha — 2026-10-12

Memory that actually saves and answers back, the audit's remaining
routing gaps (P3), and a timer. Every fix came from real phrases —
several from the tablet — and ships with its exact phrase as a
regression test.

### Added
- Timer: "pon un temporizador de 10 minutos" (EN/PT too). A timer is a
  reminder whose time is now + duration, so it rings with the same
  notification and lives in the same list.
- Delete by chat: "borra la nota de la receta", "cancela el
  recordatorio de mañana", "borra todos mis recordatorios". Every
  delete confirms first, naming the item; bulk deletes go one by one
  and stop at the first "no".
- Search inside notes: "busca en mis notas la receta" searches titles
  and bodies.
- Memory queries answered from what you saved: "¿cómo se llama mi
  mamá?", "¿cómo me llamo?", "¿cuándo es mi cumpleaños?", "¿qué coche
  tengo?" — and an honest "you haven't told me that yet" when the data
  isn't there, instead of a made-up answer with a fake source.

### Fixed
- People now save the way people actually type: "Mi mama se llama
  Marta" (no accent), lowercase names, Portuguese forms, more
  relationships (cuñado, suegra, nieto, mejor amigo), and two people
  at once ("mis hijos se llaman Leo y Max"). Introducing yourself
  ("Yo me llamo Ruben", "my name is Ruben") saves your name too.
- Facts without the word "recuerda" now save when they're clearly
  about you ("mi cumpleaños es el 3 de mayo", "vivo en Tucson", "mi
  coche es un Toyota") — birthdays still create their reminder.
  Sensitive numbers are never auto-saved implicitly.
- Numeric dates ("05/11", "11/05/2027") now produce birthday
  reminders, not just spelled-out months.
- Calculator named forms in English and Portuguese: "half of 80",
  "square root of 144", "a metade de 80". Before, they fell to the
  model and came back with an absurd sources panel.
- "Avísame a las 3 de estudiar" and "despiértame a las 7" now create
  reminders (a wake-up at 7 means 7 AM, not 7 PM).
- "Manda un mensaje a Juan" works without saying "por NIDO".
- "Hazme un plan semanal" generates the weekly plan, like
  "planifica mi semana" already did.
- Currency questions ("¿cuántos dólares son 100 pesos?") get the
  honest offline answer instead of an invented exchange rate.
- A note whose body repeats its title is no longer shown twice
  (existing notes are fixed on read; nothing to migrate).
- Source numbers (1, 2, 3…) were clipped inside their circle; the
  badge is now sized for the glyph.

## 0.1.19-alpha — 2026-10-12

Routing audit: normal phrases that never reached the right tool and fell
to the small model instead.

### Fixed
- Reminder lists with a day: "what reminders do I have today / tomorrow"
  (and the Spanish and Portuguese forms) now list that day's reminders.
  Before, the phrase fell to the model and answered from the knowledge
  base — the exact failure seen on the tablet.
- Calculator without a trigger phrase: "15% of 200", "245*38", "9 por 7",
  "45 más 67", "suma 45 y 67", "la mitad de 80", "el doble de 35",
  "raíz cuadrada de 144", "2 elevado a 10", "cuánto es 1,5 por 4",
  "cuánto son 3 docenas", "cuánto sería la propina del 15% de 230".
  A date typed on its own ("12/10/2026") is not treated as a division.
- Conversions asked as questions: "cuántos pies son 2 metros", "cuánto
  es 70 kg en libras", "how many feet are in 2 meters", "quantos pés são
  2 metros". The imperative forms already worked; the question forms
  depended on the model.
- Reminders with the time first ("mañana recuérdame comprar pan", "en
  media hora recuérdame la junta") were saved with no time and would
  never have rung. The time is now read from the whole phrase.
- "Recuerda que mañana tengo dentista" was stored as a memory fact and
  no reminder existed; with a future date and a first-person event it is
  now a reminder. And "recuérdame cómo se llama la capital de Francia"
  is a question again: it no longer creates a junk reminder (or a junk
  memory fact).
- Repeating reminders ("cada día recuérdame tomar la pastilla") were
  silently saved as one-time. Repeats are not supported yet, and the
  confirmation now says so instead of letting you believe it repeats.
- "Ponme un recordatorio para el viernes" no longer saves a reminder
  titled "para".

## 0.1.18-alpha — 2026-10-12

Offensive audit: trying to break the app.

### Fixed
- Reminders at the wrong time: "at 7 in the morning" (es/pt: "de la
  mañana", "da manhã") rang TOMORROW at 19:00; "9 at night" rang at 9:00,
  "2 in the early morning" at 14:00. "In half an hour", "at noon" and "at
  midnight" now work. 29 February no longer becomes 1 March; a date with a
  past year is not moved to next year.
- Calculator: "-2^2" is -4 (was 4); "3!" is no longer answered as 3; huge
  integers are shown as approximate instead of with invented last digits.
  Now understands "15% of 200", "7 x 8", "12 ÷ 4" and decimal commas.
- Settings: two changes close together could erase each other (a tool just
  switched off could come back on), and a write interrupted by the app being
  killed reset every setting. Changes are now queued and written atomically.
- Backup key: copying it now marks it as sensitive (hidden from keyboard
  clipboard history on Android 13+) and clears it after a minute; the key
  shown after creating a backup is in a screenshot-protected dialog.
- Importing documents: files over 25 MB (text) / 100 MB (PDF) are refused
  instead of risking a crash; a PDF without text says so instead of creating
  an empty collection; a failed import no longer leaves hidden data behind.
  Import errors are in the app language.
- Text fields have limits (P2P proposals longer than the other NIDO accepts
  were silently dropped).

## 0.1.17-alpha — 2026-10-12

### Fixed
- NIDO messages (P2P): connection, pairing and QR errors are explained in
  plain words and in the app language ("Bluetooth is off", "bring the
  devices closer…") instead of the transport's technical message.
- Rotating the encryption key: the fingerprint prompt and the errors are in
  the app language (they were always in Spanish).
- Knowledge base: leftover debug instrumentation no longer adds
  "[seed-stage:…]" to errors shown on screen (it only goes to the log now).

## 0.1.16-alpha — 2026-10-12

### Fixed
- Dates and numbers on a dozen screens (network log, agent permissions,
  scheduled tasks, remote tasks, telemetry, negotiations, message times,
  indexing counters) no longer go through Android's Intl. On some devices
  that path can close the app (same crash class fixed for reminders in
  0.1.10). Same format on every phone, in the app language.
- "Remember that…" and saving a person answered in Spanish whatever the app
  language; now in English / Portuguese too. "I'll create a reminder" now
  says "I created" (it was already created).
- Backup errors (wrong key, invalid file, cancelled unlock…) are shown in the
  app language instead of always in Spanish.
- Untranslated labels: "Contacto:" / "Propuesta:" in Negotiations and
  "Backup" in Settings.

## 0.1.15-alpha — 2026-10-12

### Added
- NIDO messages: when you use P2P and Android is still battery-optimizing
  NIDO, the NIDO screen offers to let it run in the background (system
  dialog). Android's battery saver froze NIDO after a while with the app
  closed and the link dropped until it was opened again.

## 0.1.14-alpha — 2026-10-12

### Added
- User guide "Learn to use NIDO" (Settings → Help, and the menu): short
  lessons in six modules with examples you tap to try. Examples are typed
  into the chat, never sent on their own. Lessons say when a tool is
  switched off. A test sends every example of every language through the
  real routers, so the guide can't promise something that doesn't work.
- First-run onboarding (three screens, skippable) on new installs.
- "What reminders do I have" lists pending reminders (es/en/pt).
- Calculator, reminders and memory now also understand English and
  Portuguese phrasing ("what is 245 * 38", "remind me to…", "me lembra
  de…", "lembre que…").

### Fixed
- Reminder confirmations were always in Spanish; now in the app language.

## 0.1.13-alpha — 2026-10-12

Includes 0.1.12, which was not published as a separate release.

### Fixed
- Settings → usage: the knowledge base size now includes the vector index
  built next to a knowledge pack for multilingual search (~45 MB for
  Wikipedia Vital), which wasn't counted.

## 0.1.12-alpha — 2026-10-12

### Fixed
- New installs in Spanish or Portuguese went back to the setup wizard on
  every launch: the start-up check only looked for the English search
  model, which those installs don't download.
- Turning Spanish & Portuguese search on and off quickly could lose the
  second request; requests now run in order and the last one wins.
- A download that failed and was retrying automatically showed an error
  while it was still working; the search setting now waits for the retries.
- Choosing the search model that is already active no longer rebuilds the
  search index.
- Packs declaring a different vector size are searched by keywords only.

## 0.1.11-alpha — 2026-10-12

### Added
- Search in Spanish and Portuguese (Settings → Knowledge base): a
  multilingual search model (multilingual-e5-small, 126 MB, optional) finds
  the right article even when it's written in English. On by default for
  new installs in Spanish or Portuguese; existing installs choose. Search
  index rebuilt in the background; keyword search keeps working meanwhile.
- Wikipedia Vital pack for multilingual search (CC BY-SA 4.0, compiled by
  NIDO), searched in full with a native vector index.

### Fixed
- Dates like "tomorrow" in agent tool requests now use the request's
  reference time (a test failed depending on the day CI ran).

## 0.1.10-alpha — 2026-10-11

### Added
- Share text from any app to NIDO (Android share menu): it opens a new chat
  with the text ready to send; nothing is sent automatically.
- Long-press the NIDO icon: "New chat" and "NIDO messages" shortcuts.
- Quick Settings tile "Ask NIDO" (asks to unlock first if the device is locked).

## 0.1.9-alpha — 2026-10-11

### Changed
- Hardware protection moved to Settings → Security.

### Fixed
- The hardware protection card could disappear without explanation; it
  now always shows and says why it can't be used.
- Agent replies for NIDO messages, pairing code and files are translated
  to English and Portuguese.

## 0.1.8-alpha — 2026-10-11

### Fixed
- The agent handles notes, time and date, unit conversions, the calendar,
  NIDO messages, links and files by code, in Spanish, English and
  Portuguese, without depending on the small model. Notes are read by
  title.
- "Create a note…" and "create an event…" were saved as reminders.
- The knowledge base no longer re-checks every topic on every start.
  Removing a pack also removes its index.
- Settings says "indexing" until a pack is really ready.
- Agent tools no longer format dates through Intl (possible crash on
  Android).

## 0.1.7-alpha — 2026-10-11

### Added
- Optional hardware protection (Android 11+): NIDO's data key is sealed by
  the device's security chip and only opens with PIN, pattern or
  fingerprint. Optional maximum security mode closes NIDO after 30 s, 1 min
  or 5 min in the background. Make a backup before turning it on.

### Fixed
- Contacts: searching contacts never worked on Android (the code used an
  iOS-only API). Search now ignores accents ("Ruben" finds "Rubén").
- Contacts, calls and SMS work in Spanish, English and Portuguese without
  depending on the small model: "find contact Ana", "call Ana",
  "text Ana that I'm late". "Call Ana" looks her up and asks you to confirm
  the number.
- Asking for a contact, the calendar or a file no longer sends you to the
  lock screen. NIDO checks the permission first and only asks when it is
  missing.
- Call and SMS confirmations now show the number and the full text, in
  your language.
- Small talk ("good, and you?", "thanks", "ok") gets a direct answer, with
  no source search and no "no sources" note.
- Answers with offline sources stick to the sources. Sentences the sources
  don't support are removed, and if nothing is left NIDO says it doesn't
  know and shows what the source does say.
- Factual questions with no sources get an honest "I don't know" instead
  of an invented answer.
- NIDO never answers with an empty bubble or a fake "Done.".

## 0.1.4-alpha — 2026-10-10

### Added
- The agent action history is kept (encrypted) between sessions, and you can
  delete it.
- Undo for notes and reminders the agent created, from the history.
- `docs/security/MASVS_CHECKLIST.md`: self-assessment against OWASP MASVS,
  with the open gaps listed.

## 0.1.3-alpha — 2026-10-10

### Added
- Scheduled tasks now work. Create one in About → Scheduled tasks: a name,
  what the agent should do, a time and the days. The agent runs it on its
  own and the result is shown in the card and in a notification.
- Schedules accept specific weekdays (for example Monday to Friday).

### Notes
- Tasks run while NIDO is open. If the app is closed at the scheduled time
  the phone shows a notice and the task runs once when the app is opened.
- A scheduled task can read notes, calendar and inbox and save notes. It can
  never send messages, call, pair, open other apps or approve anything.

## 0.1.2-alpha — 2026-10-10

### Added
- Backup screen is reachable from About: create an encrypted backup, view
  and copy your encryption key, rotate the key.
- Security check card in About: verifies on the phone that the database is
  encrypted and that key storage and biometric lock work.
- Agent skills list in About.
- "What the agent did" history in About: every tool the agent used or tried
  to use in the session, with the outcome. Content is never stored.
- Agent permissions in About: turn any tool off. A disabled tool is never
  run, and confirmations cannot be relaxed.
- Restore a backup made with a different key (another phone, an earlier
  install, or before rotating): Settings → Restore with the backup's key.
- "Know its limits" notice and a privacy summary in About.
- Privacy policy (`PRIVACY.md`) and terms of use (`TERMS.md`).
- Test that keeps the three languages in sync and forbids untranslated
  dialog text.

### Changed
- Every button declares its role for screen readers; icon-only buttons
  (delete chat, delete collection, voice input) have spoken labels.
- Backup dialogs are translated to English, Spanish and Portuguese, and the
  encryption key is shown in a dialog you can copy from.
- All screens share one look with the chat: warm page background, light
  rounded cards, pill buttons, sentence-case section titles.
- Tone, memory and voice settings follow the light and dark themes (they
  were fixed dark cards before), as does the whole Settings screen.
- Button text on the lock and key-recovery screens has proper contrast.
- The network log shows the newest connections first.
- Screens take their colors from the theme instead of fixed values.
- Dependabot groups minor and patch updates into one weekly pull request.

### Removed
- Unused usage-stats screen.
- Remaining non-legal mentions of the upstream project in comments and
  documents. Licence and attribution are unchanged.

## 0.1.1-alpha — 2026-10-10

### Added
- Remote tasks sent by a paired contact are visible in the NIDO screen, with
  approve and reject buttons.
- Delete a paired contact from the Contacts tab.
- The network log is shown in the About screen.
- Tappable suggestions on the first chat screen.
- Each release ships an `app-release.apk.sha256` file generated by CI.

### Changed
- New look for the chat: theme background, solid bubble for your messages,
  the mascot as NIDO's avatar, rounded composer.
- The header shows "Offline · private" instead of the model's technical name.
- NIDO screen tabs are a segmented control.
- The agent recognizes many more everyday requests in Spanish, English and
  Portuguese.
- Saving a note or creating a reminder right after reading outside content
  asks for confirmation.
- Releases are published once per version; a published APK is never replaced.
- The knowledge-pack sharing tab is hidden until sending and receiving are
  wired.

### Fixed
- Outside content can no longer break out of the block that marks it as
  data for the agent.
- Pairing codes reject names with invisible, control or mixed-alphabet
  look-alike characters, and all-zero keys.
- The handshake rejects a null shared secret.
- Delegation tokens no longer accept unsigned extra content.
- Backups include the knowledge database; an unverifiable file is no longer
  accepted for restore.
- Error and pairing dialogs that showed raw text keys show real text.
- The quick calculator no longer reads "1.000 + 1" as 2.
- "Today at 8" said in the afternoon is scheduled for today, not tomorrow.
- The mascot image has a transparent background (it showed as a white box on
  the dark theme).

### Known limitations
See [docs/ALPHA_RELEASE_NOTES.md](docs/ALPHA_RELEASE_NOTES.md#known-limitations).

## 0.1.0-alpha — 2026-10-10

First public alpha: offline chat, encrypted memory, reminders, document
search, NIDO-to-NIDO messaging over Bluetooth, backup and restore.
