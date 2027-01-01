> **Language:** English · [Español](es/KNOWLEDGE_PACKS.md)

# Knowledge packs

NIDO answers from an offline knowledge base on the phone. It always has the small
built-in one (3,806 topics in Spanish, 3,855 in English and 3,717 in Portuguese). A **knowledge pack**
adds many more articles in one ready-made file: text, a keyword search index and
embeddings, all built on a computer so the phone doesn't have to index anything.

## Using the ready-made pack

The setup wizard offers the Wikipedia Vital Articles pack as an optional
download, and Settings → Offline Knowledge Base lists it too. You don't need
anything below unless you want a bigger or custom pack.

## Building your own

You need a computer with Node.js and this repository (`npm install` done), and an
internet connection for the build (the phone stays offline).

```bash
npm run pack:build                        # Wikipedia Vital Articles level 5 (~50k articles, ~2-3 hours)
npm run pack:build -- --level 4           # level 4 (~10k articles, ~30 minutes)
npm run pack:build -- --titles my.txt     # your own list: one Wikipedia article title per line
npm run pack:build -- --limit 200         # a quick test build
npm run pack:build -- --help              # all options
```

Or with make: `make knowledge-pack` (level 5) or `make knowledge-pack-small` (level 4).

What the builder does:

1. Gets the list of titles: every article linked from Wikipedia's
   [Vital Articles](https://en.wikipedia.org/wiki/Wikipedia:Vital_articles) lists
   at the chosen level, or your own list.
2. Downloads each article's introduction through the Wikipedia API.
3. Splits the introductions into chunks of about 600 characters (at most 3 per
   article).
4. Embeds every chunk with the same bge-small-en-v1.5 model the app uses
   (`assets/models/embedding.gguf`, downloaded and checksum-verified if missing),
   using llama.cpp through `node-llama-cpp`. Desktop and phone embeddings match
   (cosine similarity 0.9999).
5. Writes one SQLite file with the chunks, an FTS5 keyword index and the
   embeddings (8-bit), plus metadata.

During embedding, `node-llama-cpp` may warn that tokenizing and detokenizing the
model "resulted in a different text". That's expected for this model (its
tokenizer lowercases text) and doesn't affect the embeddings.

Every step is cached in `build/knowledge-pack/<id>/`, so if the build stops you
can run the same command again and it continues where it left off.

Publishing is atomic: the pack and its JSON sidecars are built on a `.tmp`
sibling and renamed over the destination only when complete, so a build that
fails halfway never destroys the good edition already sitting at that path.

The result:

```
build/knowledge-pack/<id>.sqlite        the pack
build/knowledge-pack/<id>.sqlite.json   its size, SHA-256, article and chunk counts
```

Wikipedia text is CC BY-SA 4.0; keep the attribution if you share a pack.

### Packs from your own guides

The builder can also take Markdown guides instead of Wikipedia titles:

```bash
npm run pack:build -- --guides knowledge-packs/nido-esencial --id nido-esencial --embedding e5
```

Each guide is a `.md` file with front matter (`title`, `lang`, `sources`, and
optionally `category`) and sections that start with `##`. Every section becomes
one or more chunks named "Guide title — Section"; very short sections (a
one-line intro, the closing note) are folded into a neighbour. The pack's
license and attribution say the text was written by NIDO from the cited
sources (CC BY 4.0).

`knowledge-packs/nido-esencial/` is NIDO's own pack: 58 guides in each of
Spanish, English and Portuguese (Portuguese added in 0.1.65) on first aid,
health at home, disasters and survival, written from Red Cross, AHA, WHO,
UNICEF, CDC, FEMA and other public guidance (each guide cites its sources).
`scripts/check-pack-retrieval.mjs` checks that real questions
(`retrieval-checks.json`) find the right guide, and CI
(`.github/workflows/knowledge-pack.yml`) builds and checks it. It is the
first of a family of guide packs, all published together in the release
`knowledge-packs-v6`: `nido-local` (emergency numbers and alerts for 69
countries, in Spanish and English, and in Portuguese since
knowledge-packs-v9, with a verified-facts table),
`nido-ninos`, `nido-crisis` (with verified crisis lines for 14 countries),
`nido-sin-servicios`, `nido-hogar`, `nido-desastres`, `nido-campo` and
`nido-viaje`, each in Spanish, English and Portuguese. Corrected editions
of `nido-local`, `nido-crisis` and `nido-viaje` were published in the
release `knowledge-packs-v7` with 0.1.66: in `nido-local` every fact is
cited to a reachable official source, and in `nido-crisis` and
`nido-viaje` the search metadata of one guide in each was corrected.
A further corrected edition of `nido-local` was published in the
release `knowledge-packs-v8` with 0.1.67: its Portugal fact now
quotes the exact phrase of its source.
A trilingual edition of `nido-local` is published in the release
`knowledge-packs-v9` with 0.1.68: its 23 country guides now exist
in Portuguese as well (digit parity with the Spanish originals
checked guide by guide), and its control questions grow to 165
(56 Spanish, 53 English, 56 Portuguese), with retrieval passing
164 of 165 on the measured build (the one miss, a question about
Havana's fire number that does not name Cuba, is recorded as a
known weak point).
A rebuilt edition of `nido-esencial` is published in the release
`knowledge-packs-v10` with 0.1.69: its Portuguese guides were
recreated from their own source (174 guides in the three
languages), after the Portuguese edition was found to derive
from the Spanish text. `nido-local` stays at its v9 edition.
A re-verified edition of `nido-esencial` is published in the
release `knowledge-packs-v11` with 0.1.70: every one of its 58
topics was re-checked citation by citation against its official
sources in the three languages (174 guides, 568 chunks), and
the edition carries the corrections that re-verification
landed. `nido-local` stays at its v9 edition.
An edition of `nido-esencial` with the family questions is
published in the release `knowledge-packs-v12` with 0.1.72: the
clinical text is the re-verified v11 text, unchanged (the seal
hashes of the re-verification still match), and every guide now
carries its declared family questions — the `questions:` header
and the per-section question comments — so a concrete family
question (a 39-degree fever, paracetamol for a 20-kilo child, a
scorpion sting, a swallowed coin) reaches its guide instead of
dying at the coverage gate. Built from `main` by the knowledge
pack workflow (174 guides, 568 chunks); on the published bytes
the C-03 coverage battery passes in full and first-aid
retrieval is 38/38 on the multilingual build. `nido-local`
stays at its v9 edition.
A corrected edition of `nido-esencial` is published in the
release `knowledge-packs-v14`: the clinical text is the v12
text, unchanged, and the Spanish hypothermia guide gains
symptom questions in its search metadata (the `questions:`
header of the guide and a question comment in the hypothermia
section), so a question that describes the symptom without
naming the illness (someone who is very cold and cannot stop
shivering) reaches the hypothermia guide. The Portuguese
guide already carried a symptom key and needed no change.
Built from `main` by the knowledge pack workflow (174 guides,
568 chunks); on the CI product bytes, multilingual retrieval
passes 202/202 and first-aid retrieval is 38/38 on the
multilingual build and 6/6 on the English build. The signed
catalog on `main` offers this edition; the 0.1.76 app keeps
the v12 edition until the next app version. `nido-local`
stays at its v9 edition.
A re-checked edition of `nido-esencial` is published in the
release `knowledge-packs-v15`: the guides that cited the
IFRC 2020 guidelines, the Canadian Red Cross 2020 standards
or the ERC 2021 guidelines were re-checked line by line
against the editions that supersede them (IFRC 2025; the
Canadian Red Cross programme standards of 2026, based on
IFRC 2025; ERC 2025, in Resuscitation 2025;215 Suppl. 1).
Almost every re-checked statement stands as it was; the
changes of substance are these. The wait after sugar for
low blood sugar is now 15 minutes, with the call for help
at around 30 minutes (guide 17). A bee sting is removed
only by scraping with something flat, and tweezers are no
longer offered as an equivalent (guide 12). The mental
health guide gains a short panic attack section and a
longer acute grief passage from the Mental distress
chapter of IFRC 2025 (guide 31). And a knocked-out tooth
is rinsed gently in milk, saline or the patient's own
saliva, following the IADT guideline, the authority the
owner chose for that guide over the contrary IFRC 2025
line (guide 23). An independent audit re-verified the
changed guides and re-sealed every touched guide. Built
by the knowledge pack workflow (174 guides, 574 chunks);
on the CI product bytes, multilingual retrieval passes
202/202, the English build passes 64/64, and first-aid
retrieval is 38/38 on the multilingual build and 6/6 on
the English build. The signed catalog on `main` offers
this edition; the 0.1.80 app keeps the v14 edition until
the next app version. `nido-local` stays at its v9
edition.
A further edition of `nido-esencial` is published in the
release `knowledge-packs-v16`: the clinical text is the
v15 text, unchanged, and its search metadata gains new
question forms in the three languages, so questions asked
the way people actually phrase them (the street-question
bank: 83 questions in Spanish, English and Portuguese)
reach their guide in both builds. Built by the knowledge
pack workflow (174 guides, 576 chunks); on the final
bytes, multilingual retrieval passes 202/202, the English
build passes 64/64, and first-aid retrieval is 38/38 on
the multilingual build and 6/6 on the English build. The
signed catalog on `main` offers this edition from the
0.1.81 app; the 0.1.80 app keeps the v14 edition.
`nido-local` stays at its v9 edition.
A further edition of `nido-esencial` is published in the
release `knowledge-packs-v18`: the clinical text is the
v16 text, unchanged, and the search questions of guide
21 (poisoning and carbon monoxide) gain the
soap-in-the-mouth forms in the three languages ("my
baby got soap in his mouth", "mi bebé se puso jabón en
la boca", "o bebê pôs sabão na boca" and their family),
so asking about a baby who put soap in his mouth
reaches the poisoning guide. Built by the knowledge
pack workflow (174 guides, 574 chunks). The signed
catalog on `main` offers this edition from the 0.1.133
app; the 0.1.132 app keeps the v16 edition.
`nido-local` stays at its v9 edition.
A further edition of `nido-esencial` is published in the
release `knowledge-packs-v22`: the clinical text is the
v18 text, unchanged, except for ten wording fixes the
owner approved: nine Spanish phrases that spoke of
«vosotros» now speak of «tú» and «ustedes», and one
Portuguese phrase loses a cedilla it should not have
(«pince»).
What each guide says to do does not change. The signed
catalog on `main` offers this edition from the 0.1.161
app; the 0.1.160 app keeps the v18 edition.
`nido-local` stays at its v9 edition.
The release `knowledge-packs-v25` carries four packs with the
rest of those Spanish phrases reworded: 3 in `nido-esencial`,
7 passages in `nido-desastres`, 3 in `nido-sin-servicios` and
2 in `nido-viaje`. Every other passage, and every question,
source and fact, is identical to the edition before it. What
each guide says to do does not change. The signed catalog on
`main` offers them from the app after 0.1.165.

### Format v2: indexed questions and verified facts (0.1.55)

A guide can also declare, in its front matter, `id` (stable across languages,
e.g. `local-chile`), `region` (ISO 3166-1 code), `verified` (the date it was
last checked) and `questions` (real questions it answers, separated by `|`).
A section can list its own with a line `<!-- preguntas: … | … -->` (or
`questions:`). These questions are indexed with the section (full-text and
embedding) but never shown; keep the questions in `retrieval-checks.json`
different from them, so the check still measures real retrieval.

A pack folder can carry `facts.json`: regions (names, "in X" phrases, aliases)
and facts, each with `key`, `region`, `value`, `label` in es/en/pt and a
`source` with `title`, `url`, the exact `quote` from that page and the
`checked` date. The builder refuses a fact without all of it. The app answers
"what number do I call in X?" from this table, without retrieval or the model,
and cites the source and date. `scripts/check-pack-claims.mjs` reopens every
source and checks the quote is still there; `.github/workflows/pack-claims.yml`
runs it weekly.

Two numbers in this pack look inconsistent and are both right. The
nido-local guides cover 23 countries and territories (edition.json):
those are the places with a full written guide. Its verified-facts
table (facts.json) reaches further, with 155 checked facts across 69
regions (release-ledger.json), because a single verified fact, like an
emergency number, does not need a full guide behind it.

A v2 pack (`meta.formatVersion = 2`) adds the tables `guides`, `regions`,
`facts` and the column `chunks.keys`; older app versions keep reading it as
before.

Since 0.1.109 the builder library validates as it reads: a manifest with a
missing or malformed field, an impossible `verified` or `checked` date, a
fact whose quote does not match its source text, a chunk vector with the
wrong length or damaged values, and a guide whose declared counts disagree
with its content are all refused with an error that names the problem,
instead of being packed in silence. A very short introduction still yields
its chunk: a section is never dropped just for being short.

## Putting a pack on your phone

**For testing, over USB** (a development build of NIDO, USB debugging on):

```bash
npm run pack:push -- build/knowledge-pack/<id>.sqlite
```

It copies the file into the app's storage and verifies the copy. That
alone no longer makes the app use it: a pack is only opened if its
integrity is proven against a pin: the signed catalog's pin for
catalog packs, or the import registry entry written when the signed
import door verified it. A `.sqlite` file that merely sits in
`corpus/` is not a pack and is never opened. The development shortcut
`pack:push` no longer opens anything by itself; development packs
enter through the catalog or the signed door, like any other pack.

**For everyone who installs your build**, add it to the catalog so the app can
download it:

1. Upload the `.sqlite` file somewhere public, for example as a GitHub Release
   asset (files over 100 MB can't go in the git repository itself).
2. Add an entry to `CORPUS_CATALOG` in `src/models/manifest.ts` with
   `kind: "corpus"`, `format: "sqlite-pack"`, `filename: "corpus/<id>.sqlite"`,
   and the size and SHA-256 from the `.json` summary.
3. To offer it in the setup wizard, add its id to a tier's `corpusPackIds`
   (`TIERS` in the same file).

## Adding a signed pack from a file

A user can also add a pack from a file — **Settings → Knowledge Base → "Add a
pack from a file"** — for example a pack bought at SALVORA PACKS. This door is
deliberately narrow: by the owner's decision (2026-11-07) the app only accepts
packs **signed by us**, so that nobody can put just anything into the app.

The pack travels with its signed companion manifest (`<pack>.sqlite.json`).
Before anything is copied, the app checks, in order:

1. the manifest is present and legible;
2. the file's SHA-256 is exactly the hash the manifest declares;
3. the manifest proves one of the app's two origins — an Ed25519 signature
   from SALVORA PACKS over the manifest's canonical form (verified against
   the public key embedded in the app, never against a key the manifest
   itself presents), or, for NIDO's own packs, a SHA-256 that is a pin of
   the signed catalog the app verifies at startup;
4. the file passes the same `meta` format checks the app applies when it
   opens any pack.

Only then does the app name who signed it and ask for confirmation; on
acceptance the file is promoted into `corpus/` and listed with its
"S[PII_EN_PERSON_NAME_1ef0d1cf268a_LEN5] by NIDO" / "Signed by SALVORA PACKS" mark. Anything else — unsigned,
signed by someone else, or changed by a single byte after signing — is
rejected with the reason in plain words, and nothing is copied. A signature
proves origin and integrity, not quality: the house signs only what it has
verified first. Added packs can be removed from the same list, and the
app's total wipe deletes them with the rest of `corpus/`. The technical
core lives in `src/models/packImport.ts` and `src/services/packImporter.ts`.

## When a pack gets a new version

A new app version can ship a new version of a catalog pack (new size and
SHA-256 in the signed catalog). The pack already on the phone is not deleted:
it is still exactly the file that was verified when it was installed, so the
app keeps using it, also offline, and the Packs list shows **Update
available**. Answers with emergency numbers from it say that they come from an
older version of the pack, next to the date each source was checked. The new
version replaces the old file only once it has finished downloading and its
SHA-256 has been verified; if the download fails or is cut off, the old pack
stays. A pack file that changed after it was installed (any other bytes) is
not treated as an older version: it is deleted, as before. Models keep the
strict check.

## Publishing a new version of a pack

A file in a published NIDO release is never replaced. Each app version only
accepts the exact bytes its own signed catalog names, so overwriting a file
under the same address breaks every older app that points to it (it happened
once, when `knowledge-packs-v5/nido-local.sqlite` was republished for 0.1.58
and 0.1.57 could no longer download it). A new pack version goes to a new
release tag (`knowledge-packs-v6`, `v7`…): set `RELEASE_TAG` in
`.github/workflows/knowledge-pack.yml`, point the `sourceUrl` in
`src/models/manifest.ts` to it, re-sign the catalog, and add the new address
and SHA-256 to `knowledge-packs/release-ledger.json`. Never edit an existing
line there: `src/models/packReleaseLedger.test.ts` fails if a catalog address
already in the ledger has a different fingerprint.

## The edition card

Every build writes an **edition card** next to the pack —
`<pack>.sqlite.edition.json` — and the build summary
(`<pack>.sqlite.json`, the document the signed catalog takes the
size and SHA-256 from) names the card's own digest, the edition
and its state. The card is the edition's editorial record, the
catalog standard of Blobs (see ATTRIBUTION.md): what source
edition it was built from and its lock, the redistribution
rights, the languages actually present, the publisher, the update
policy, the document and record counts, the archive size, the
package digest, a **normalized digest of the record set** (which
identifies exactly which records went in, without hashing
gigabytes on a phone), the attribution, the known limitations,
and the **versioned retrieval cases** that test the edition
(each checks file with its SHA-256 and case count).

Half the card is human, half is computed. The human half lives in
an **`edition.json` descriptor** in the pack's own tree (or
`--edition FILE`): source edition, rights, update policy, known
limitations and the checks files. The builder computes the rest
and validates the whole: a card missing anything is written
anyway, marked **`draft`**; a complete one is **`release-ready`**.
Draft is the registry's honest state for planned or unreviewed
editions — it is never presented as ready. A published edition
stays immutable (see the release ledger above): a corrected pack
is a new edition with a new card, never an edited one.

## Passing a pack to another phone (no internet)

Since 0.1.56 a NIDO can hand a catalog pack (for example NIDO Essentials,
about 1.1 MB) to a connected contact over Bluetooth or local Wi-Fi: Packs tab
→ Share. The rules:

- Only **catalog packs** travel: the ones with a SHA-256 in NIDO's signed
  catalog. Packs built by hand (`local-…`) are never offered.
- The sender checks that its installed file still matches the catalog
  SHA-256 before offering it.
- The receiver only sees offers for catalog packs, and installs the file
  only if its bytes match the catalog SHA-256 exactly — the same file it
  would have downloaded. A pack with a single byte changed (say, an altered
  first-aid instruction) is rejected.
- The new file is written next to the old one and swapped in at the end; if
  anything fails, the previous pack stays in place.
- The two phones must run versions with the same catalog: a pack from a
  different catalog version is refused.
- **Maps and packs over 100 MB** travel straight from disk to disk instead
  of through memory. If the connection drops, the transfer resumes from the
  last whole piece, even after closing the app (unfinished files are kept
  for a week). The receiver checks free space first and installs only if the
  whole file matches the SHA-256 in its own signed catalog.
- **How long it takes:** a map is hundreds of megabytes. Over Bluetooth expect
  an hour or more; that is an estimate from typical Bluetooth speeds, not a
  measurement. Local Wi-Fi is much faster. NIDO has to stay open on both
  phones.
- Older NIDO versions ignore offers of maps and large packs: both phones need
  a version that includes this.

## How the app searches a pack

For each question, the pack's keyword index picks up to 400 candidate chunks, and
only those are compared with the question's embedding. The results are merged
with the built-in knowledge base, keeping at most 2 chunks per article so one
article can't crowd out another topic. Since 0.1.142 that cap counts across all
packs together: the same article in two or three installed packs still gives at
most 2 chunks (the article is matched by its title; your own documents keep
their cap per document). Comparing a question against every
embedding in a 100k-chunk pack would take seconds on the phone, so candidates
come from keywords first. A pack built with a different embedding model is
ignored with a warning, since its embeddings wouldn't match the app's.

### With multilingual search on

With multilingual search on (Settings → Offline Knowledge Base), NIDO uses the
multilingual-e5-small embedding model and the multilingual version of the
Vital pack (`wiki-vital5-e5`). A question in Spanish shares no keywords with an
English article, so keyword candidates aren't enough: the app builds, once and
in the background, a vector index of the whole pack and searches all of it.
Until that index is ready it falls back to keyword-first search.

e5 gives a high similarity to almost any pair of texts, so a fixed score floor
alone let unrelated articles through. Since 0.1.36 the best match must also
**stand out**: it has to beat the average of results 10–50 for the same
question by a margin (`distinctGap` / `packDistinctGap` in
`src/rag/embeddingProfile.ts`). If nothing stands out, the question has no
answer in the pack and no source is shown. The margin is calibrated in CI
(`.github/workflows/multilingual-e5.yml`, `scripts/multilingual/e5_pipeline.py`)
against questions in Spanish, English and Portuguese, including questions with
no answer in the base. At the chosen value (0.03), wrong sources dropped from
20 % to 10 % on the built-in base and from 33 % to 22 % with the Vital pack,
with no correct answers lost.

## Content decisions

### Burn cooling: at least 10 minutes in Essentials, 20 minutes in Children (decided 2026-10-31)

The Essentials burn guide says to cool a burn under running water for **at
least 10 minutes**; the Children burn guide says **20 minutes**. Both figures
stay, by the decision recorded here, because each guide follows its own cited
source and the two do not contradict each other in practice:

- Essentials cites the Red Cross family. The IFRC *International First Aid,
  Resuscitation and Education Guidelines 2020* set the key action for burns
  as: "Cool the burn with running water for at least 10 minutes, ideally 20
  minutes." The guide states that floor.
- The Children guide cites the NHS. *Burns and scalds* (NHS, page last
  reviewed 31 March 2026) instructs: "Hold the burn or scald under cool
  running water for 20 minutes. Do this as soon as possible, within 3 hours
  of it happening." The guide follows that fixed instruction whole,
  including the 3-hour window, for the reader it serves.

Twenty minutes satisfies "at least 10 minutes", so a reader who cools a
child's burn by the Children guide also meets the Essentials floor. The
Children guide already carries a note naming the difference and telling the
reader to follow its 20 minutes for a child. Rule for future guides: state
the figure of the source you cite; where two packs cover the same act for
different readers, the specific guide carries its own source's figure and a
note pointing at the difference, instead of forcing one number on both.
