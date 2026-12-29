# Virtual Olympiad Database website

The browsing and search site for the problem database: SvelteKit 3, Svelte 5 (runes), Vite 8,
Tailwind 4, shadcn-svelte 1.8 (bits-ui 2), TypeScript 6. Every page is rendered on the server and
every piece of state lives in the URL. The browser never receives the problem table, an answer it
did not ask for, or anything from another host: fonts, KaTeX CSS and figures are all self-hosted and
a Content-Security-Policy enforces it.

The site reads its data through one module, `src/lib/server/vodb.ts`. It has two
backends that pass the same tests: **Postgres** on the v2 schema, and a **fixture**, one file built
from the legacy export, for work without a database (see "The seam").

**What a clone can do.** This repository holds the code of the site and none of the problems. Paths that begin with `../`
lead to parts of the project that are not public: `../data` (the problems, the schema, the local database),
`../vodb-admin` (their import and typesetting) and `../rudis` (one shared file, of which a copy is here). Without them
`npm run check`, `lint`, `test:unit`, `build` and `dev` work, and the site shows its text pages and answers 503 where it
needs problems. The fixture, the browser tests and the tests on Postgres need `../data`.

## Commands

Requirements: Node 24, npm 11. Use npm (not pnpm). All versions in `package.json` are exact.

```sh
cd database
npm ci                              # install
npx playwright install chromium     # once, for the browser tests
npm run fixture                     # build .fixture/ from ../data/raw/legacy (about 2 s)
npm run dev                         # http://localhost:5173
```

| Command                     | What it does                                                                   |
| --------------------------- | ------------------------------------------------------------------------------ |
| `npm run dev`               | Dev server                                                                     |
| `npm run build`             | Production build                                                               |
| `npm run preview`           | Serve the production build on http://localhost:4173                            |
| `npm run fixture`           | Rebuild `.fixture/vodb.json` from the legacy export                            |
| `npm run fixture:ensure`    | The same, only when the fixture is missing or was built by older code          |
| `npm run shared:sync`       | Copy the names of the answer types from `../rudis` (see "What a page says")    |
| `npm run shared:check`      | Fails when that copy differs; passes with a note where rudis is not there      |
| `npm run check`             | `svelte-check` (must report 0 errors, 0 warnings)                              |
| `npm run lint`              | Prettier check (`npm run format` to fix)                                       |
| `npm run test:unit`         | Vitest: URL state, fixture backend, statement conversion                       |
| `npm run test:e2e`          | Builds, then runs the Playwright tests against the build (ports 4319-21)       |
| `npm run verify`            | All of it: shared copy, fixture, check, lint, unit tests, build, browser tests |
| `npm test`                  | The same as `npm run verify`                                                   |
| `npm run db:local`          | Make or update a local database, `site_local` by default                       |
| `npm run test:postgres`     | The backend contract, and the tests of the Postgres backend                    |
| `npm run test:e2e:postgres` | The browser tests on `site_local`                                              |
| `npm run verify:postgres`   | The three above, in this order                                                 |

`npm run verify` is the gate and needs no database; after a change to a backend, the seam or
`../data/schema/v2.sql` run `npm run verify:postgres` too. `verify` needs the fixture, so on a machine without `../data/raw/legacy`
pass the directory once: `npm run fixture -- /path/to/legacy`.

The browser tests start three servers over one build, on `E2E_PORT` (default 4319) and the two
ports after it: one with data, one whose fixture is missing and one whose database cannot be
reached; on Postgres a fourth, with the whole library, for the lists that are short in the small one
(`VODB_LIBRARY`, see below; its test is skipped where that is missing). They run next to a
`npm run dev` or `npm run preview` of your own.

## Running on Postgres locally

The site runs on a copy of an imported database. The small one, 3,000 problems of one origin, is imported in a minute:

```sh
(cd ../vodb-admin/import
 PY=../../data/.venv/bin/python
 $PY -I cli.py create imp_legacy
 $PY -I cli.py stage legacy
 $PY -I cli.py load ../../data/staged/legacy.jsonl --bulk \
   --dsn "$(sed 's#/postgres$#/imp_legacy#' ../../data/localdb/DB_URL.txt)")
npm run db:local                    # -- --fresh to copy again
npm run db:local -- --from vodb_night --to site_full    # the whole library, beside site_local
```

`db:local` copies `imp_legacy` to `site_local`,
applies `../data/schema/v2.sql` once more, renders the statements with `../vodb-admin/render`, makes the read model anew and
prints the command line that runs the site on it. The scripts take the server from
`../data/localdb/DB_URL.txt` and refuse any host but this machine. The schema file does not migrate:
when it fails on a missing column, the source was imported under an older version and has to be imported again, then
copied with `--fresh`.

Give `DATABASE_URL` on the command line, as the printed command does, and not in a `.env`, which every later start would
read too. The tests always set it themselves.

`whole-library.pg.ts` is a table of what people type with the problem that has to come first. It is asked of the whole
library, in the database `VODB_LIBRARY` names (default `vodb_night`), and skipped where that is missing.

`node scripts/explain-queries.ts` runs the queries of the hot pages through `EXPLAIN ANALYZE`; it
fails when one reads a large table only to discard nearly all of it.

## Deploying

With Postgres: apply `../data/schema/v2.sql`, which makes the role `vodb_site`, give that role a
password with `\password`, load the problems with `../vodb-admin/import`, which also fills `vodb.statement_renders` and
the read model, put the figure store on the host, and set `VODB_BACKEND=postgres`, `DATABASE_URL` and
`VODB_FIGURE_STORE`. A statement that may be read and has no HTML is an error.

With the fixture, which is not in the repository (it is third-party problem text; the repository is
public), the data is a directory put on the host:

```sh
# 1. on a machine that has the legacy export
npm ci
npm run fixture -- /path/to/legacy /path/to/out    # writes out/vodb.json (about 29 MB) and out/assets

# 2. copy that directory to the host, outside the checkout, and point the site at it
VODB_BACKEND=fixture VODB_FIXTURE_DIR=/srv/vodb-fixture <start command of the host>

# 3. gate the release on the health check
curl -fsS http://localhost:<port>/healthz    # {"status":"ok","backend":"fixture","problems":3231}
```

`/healthz` answers 200 only when a backend is loaded and holds problems, and 503 otherwise
(`{"status":"unavailable"}` or `{"status":"empty"}`). Make it the health check of the host, so
that a release without data never replaces one that has it.

A server without data does not fall over. `/about`, `/contribute` and `/rights` (with the takedown
contact) are served as usual; every page that needs data answers 503 "The Database is down right now";
the cause is written to the server log once; and the next request tries to load the data again,
so the site recovers without a restart when the fixture arrives or the database is back.

A fixture that did load is kept for the life of the process and never read again: after rebuilding
it, restart the server. The Postgres backend reads the database on every
request, except for facets, counts, the table of sources and the candidates for the problems of the day, which it keeps for a few minutes.

Pages carry their mathematics twice, as KaTeX markup and as MathML, and shrink to about a tenth when
compressed. The site does not compress: let the proxy in front of it do so (`gzip` or `br`, for HTML
and for `__data.json`).

`npm run build` writes `build/`, and `node build` serves it (`@sveltejs/adapter-node`). The `Dockerfile` makes an
image of both that listens on port 3000 as a user without rights and checks its own `/healthz`. Set
`ORIGIN=https://<this site>`; without it the site believes whatever host name a request claims.
Mount the figure store read-only. On SIGTERM it answers the requests it has, closes its connections to the database and
ends.

## Environment

All optional, all server-only, declared in `src/env.ts`.

| Variable            | Default    | Meaning                                                              |
| ------------------- | ---------- | -------------------------------------------------------------------- |
| `VODB_BACKEND`      | `fixture`  | `fixture` or `postgres`                                              |
| `VODB_FIXTURE_DIR`  | `.fixture` | Where the fixture backend reads `vodb.json` and `assets/`            |
| `DATABASE_URL`      | none       | `postgres` backend: connection string of the role `vodb_site`        |
| `VODB_FIGURE_STORE` | none       | `postgres` backend: directory of the figures, named by their SHA-256 |

`.env.example` lists the four. `VODB_LEGACY_DIR` (default `../data/raw/legacy`) and
`VODB_FIGURES_DIR` (default `../data/figures/legacy`) are read by `scripts/build-fixture.ts` only.

## Routes

| Route                            | Content                                                                            |
| -------------------------------- | ---------------------------------------------------------------------------------- |
| `/`                              | Search field, topics, well-known contests, a row of problems of the day            |
| `/search`                        | Filtered, sorted, keyset-paginated list, with a problem beside it on a wide screen |
| `/search/suggestions`            | How a query may go on, as JSON for the search field                                |
| `/print`                         | The first 20, 50 or 100 problems of a search in full (`first`), as a sheet         |
| `/problem/[...slug]`             | Text, answer behind a button, its neighbors, the other papers it was set in        |
| `/latex/[language]/[...slug]`    | The text of a problem as LaTeX, for the button that copies it                      |
| `/latex/contest/[...slug]`       | The texts of a whole paper as a numbered list (`lang`), for the same button        |
| `/competitions`                  | Popular contests, all of them behind their countries, and a box to find one (`q`)  |
| `/competition/[...slug]`         | The years of a contest (`years.ts`); one without papers leads to its problems      |
| `/contest/[...slug]`             | One paper (`lang`): its problems, its answers when asked, to print, copy or take   |
| `/about` `/contribute` `/rights` | Prose pages; `/rights` lists the sources with their license, and whom to write to  |
| `/assets/[file]`                 | Figures, served from our own origin                                                |
| `/healthz`                       | Deploy check: 200 with the problem count, 503 without data                         |

The code and the library call a contest a `competition` and the paper of one year a `contest`; the pages say
"contest" for both, and nothing else.

A page may return a `preview` (`src/lib/link-preview.ts`): the title and the first words that a chat shows of a link to
it. That of a problem is the beginning of its text as plain text (`server/plain-text.ts`).

Search parameters (`src/lib/search-params.ts`): `q`, `competition` (repeatable), `from`, `to`,
`topic` (repeatable; any of them, or all with `topics=all`), `dmin`, `dmax`, `answer` (repeatable), `lang`, `sort`
(`relevance|known|newest|oldest|easiest|hardest`), `cursor`, `problem` (the one chosen from the list) and `text`
(the language it is read in, when not the usual one). Invalid values are dropped and the request is
redirected to the canonical URL, so one result list has one address.

The same holds for the pages of a list. Every page has one canonical cursor (`Page.cursor`: "after
the row before its first row"; none for the first page), whichever way it was reached. A request
with any other cursor - a `Previous` link, a stale or made-up cursor, one from another sort order,
one past the end of the list - is redirected (307) to the canonical address; an unusable cursor
leads to the first page.

### Filters

Six filters of one kind stand in one row on a wide screen, and are folded behind one button on a narrow one: Topic,
Contest, Difficulty, Years, Answer and Language. Each is a `Menu` that says its name, or what is chosen, with a
cross that takes it back. `Picker` is one with boxes to tick, which can be typed into when it holds more than are seen at
a glance (`choices.ts`); `RangeMenu` has two numbers and a few ranges that are ready (`range-steps.ts`). The form is a
plain GET form (`FilterPanel.svelte`); with script a filter acts when it is changed, and what was open stays open. "Topic"
begins with the great ones, and the smaller ones follow below their names. A topic goes without the one it is in
(`lowestTopics`): who asks for circles asks for geometry. While the filters are folded
away, those in effect stand below as links that take them away (`active-filters.ts`).

The page of a problem leads back to the results it was opened from, and on to the next of them. Its address does not say
so, since a problem has one address: `way-back.ts` keeps it for the tab.

### A problem beside the list

A list of results holds rows, not whole problems: name, difficulty and the beginning of the text (`excerptOf`, about two
lines, formulas whole). The kind of answer is there when the problems of the page have several (`result-row.ts`), and a
subject never, since it is a hint. Below 64rem a row opens the page of its problem. On a wider screen it
leads to the same list with `problem` in the address, and the problem is shown beside it; until one is chosen it is
the first. Each row therefore has two links, and CSS alone shows the one that fits, so that this works without script.
On a narrow screen an address with `problem` shows the problem and a link back to its list.

With script the list is one stop of the Tab key. The arrow keys go from row to row, and the problem beside the list
follows after a short pause, in place of the last address, so that Back leads out of the list.

`search/(results)/+layout.server.ts` loads the list and does not read the choice, so that choosing a problem neither
searches again nor sends the list again; `+page.server.ts` loads the problem. The "Show answer" button posts to the
page of the problem, wherever it stands. A row carries no credit: the problem it opens does.

### What a query means

Names in a query are read as filters before anything is searched: `usamo geometry` is the USAMO and geometry,
`easy combinatorics` combinatorics up to difficulty 3, `aime 2020` a competition and a year. The address keeps the words
as they were typed, `q=usamo+geometry`, and holds only the filters set by hand, so that the next thing typed is not
looked for inside the last one. The page shows both kinds; a filter that was read goes with its words, or by itself, and
the other words are then filters of the address (`asked-search.ts`). The rules are in `backends/query-reading.ts`, and
`query-reading.spec.ts` is a table of real queries with what each means:

- A query in quotation marks, one with TeX in it and one of more than ten words is left as it is.
- One that names a paper or a problem to the end, `2020 AIME I`, `imo 1988 p6`, stays a query: see "a name" below.
- A contest whose name is a word of mathematics or of English (`fermat`, `limit`, `pen`) is meant only when that is the
  whole query, with or without a year: `fermat primes` is about primes. The words are in `place-names.ts`.
- One word names a topic only when it is its title or one of its other names (`topic-names.ts`), to the letter: `circles`
  is the topic, `circle` a word, beside which the topic is offered. A narrow name, `euler line` or `ceva`, is only ever
  looked for, and its topic offered.
- A topic between other words is one of them: `infinitely many primes of the form 4n+3` is a sentence.
- `easy`, `medium` and `hard` are a range of difficulty, and beside a contest an order: easy for the IMO is not easy.
  `beginner` is very easy. Alone, easy ones begin with the easiest.
- A year alone, `2015`, is that year when a paper is of it, and the number is one click away: "Also: “2015” in the text
  of a problem". Beside words that are no name it is a number, and so it is in `divisors of 2020`.
- What one wants of the paper of a year is no word to look for: `2019 amc 8 answer key` is the 2019 AMC 8.
- "usamo from 2015" is the year 2015; "since 2015", "from 2015 on" and "after 2015" have no end.
- A name typed beside filters narrows them: a topic is asked for as well, a contest or a year replaces the other.

The same names (`backends/directory.ts`) give what is offered above the results, a paper before its problems
(`offers.ts`), and what is suggested while typing (`suggestions.ts`). A search that finds nothing offers the same words
without its filters (`searches-instead.ts`), and one for a contest that is not there, or not in that year, says so
instead of showing the closest (`missing-years.ts`). A well-known contest that the library leaves out is called by its
name, "MATHCOUNTS isn’t in the Database"; those are listed in `left-out.ts`. "Did you mean" (`didYouMean` in `vodb.ts`) is for a word a letter or two away
from a name we know or from one of the common words of the problems (`statement-words.ts`, made by
`scripts/statement-words.ts`), where that finds many more. A new name of a contest belongs into the registry, one of a
topic into `topic-names.ts`, and a line for it into the table.

### What a text query finds

What is left in `q` is put into one question for the library, a `LibraryQuery` (`backends/library-query.ts`), which Judge
asks in the same way: the places it can name and the terms a text must have. `vodb.found_problems()` answers it in
Postgres (`../data/schema/v2.md` has the rules and the points), `fixture-found.ts` in the fixture. It finds, in this order:

1. **An address**: the slug of a problem, its code or a retired slug.
2. **A name**: `2018 AMC 10A Problem 8`, `ISL 2010 N5`, `putnam b6 1985`, `imo88 6`. `backends/place-names.ts` holds the
   names of every competition (title, short name, slug, aliases of the registry) and paper. A place is meant when every
   word of the query is a whole word of its one name; one of them, or two or three together, may be the number of a
   problem (`place-readings.ts`); what people call the papers of a contest is in `paper-names.ts`. The place whose name
   says least beyond the query comes first, and each is listed in printed order. A country stands for its people, and
   first for its olympiad: `poland 2003 2` is of the Polish MO; "math" is "mathematics" and a contest a competition; `aime 2` is the AIME II; and `isl 2005 algebra 3` is A3,
   for a shortlist numbers its problems by subject, and `isl 2005 g` is all of its geometry. A code in the registry's
   aliases, `ARMO`, is a name where one contest alone has it (`aliases.ts`). A day that no paper has is passed over: `usamo 2019 day 2`
   (`query-reading.ts`). Where a paper or a problem is named to the end, no text is searched. When the query is only a
   part of a name and only words from the names of topics, "circle" or "number", its places come after the words:
   "circle" is about circles before it is about the Berkeley Math Circle.
3. **Words, phrases and formulas** (`query-terms.ts`), all of which a text must have. First come texts in English, then
   those with the formula as it was typed, with the words one after the other, with all of them whole in the statement
   and not in its choices; among equals problems of contests people know, those with a difficulty, and those that say the
   words most often for their length. A formula is the same however it is written (`formula-key.ts`): `\dfrac{a}{b}`,
   `a / b` and `{a \over b}`; `3x3`, `3 x 3` and `3 \times 3`. But `2^n-1` is not `2^{n-1}`, and `n^2+1` is not in
   `n^2+100`. A formula that few texts have is enough without the words beside it: nobody remembers whether it said
   "divisible" or "an integer". Without `lang` the texts of every language are searched, and a problem is listed once. A word that begins
   a word matches, one typed with accents also without them; the words of a title find a problem, but do not count.
4. **The closest** (`Page.isClosest`): the problems of a paper that has none of the number asked for; or, when nothing
   has every one of several words, those with most of them, and of two with the one that is there, counted by how rare
   a word is, up to one text in a thousand, and not by numbers alone. Where the words read like the name of a contest, `japan mo 2010`, a page says
   that there is none instead of showing these (`unknown-contest.ts`).

A contest and years in the filters hold for one and the same appearance, and a problem is listed under the name and the
number it has there; so a list of one contest is in the order of that contest.

Without a query a list begins with the contests people know (`sort=known`, `src/lib/well-known.ts`), newest paper
first; the list of one competition with its newest paper (`defaultSort`).

Problem addresses are the schema's citation slugs: `/problem/amc10-2018-a-8`. A problem set in two
papers answers at both addresses, shows that paper's numbering and neighbours, and declares one
canonical URL, that of its primary appearance: of an AMC 10 and an AMC 12, the AMC 12. Case is
forgiven (`/problem/AMC10-2018-A-8`), and retired slugs redirect.

The **usual text** of a problem is the English one where there is a sound one that may be shown, else the default of
the schema, which is mostly the original (`postgres/usual-text.ts`). `lang` asks for another one
(`/problem/imo-1988-6?lang=pt`), and the page says which is the original.

### Problems whose place is known in part

Of two problems in five our sources do not say the number, and of some not even the paper. There is
one rule for all: **a problem is listed at its place, as deep as that is known**, and nothing leaves
it out for what is missing.

- `Appearance.label` is `null` when the number is not known, `Appearance.contest` when the paper is
  not. The competition is always there.
- Its title is the name of the deepest known place, with the mark of the source where the mark names
  the problem: "FCML 2026/27, Match 1 Right Triangles 5-3" (`titleFrom`). Its page
  quotes any other mark (`printedLabel`, `placeNote`).
- Its address is the canonical one of the problem: the permanent code, `/problem/7zag58sf82ns`. Once
  the number is found, that address redirects to the citation.
- In a list it comes after the numbered problems of its paper, or after the papers of its
  competition (`problem_cards.year_rank`). A year that is not known is in no range of years.
- Problems known to be of a year and of none of its papers are not a paper: where a year has papers, an edition with
  neither a name nor a number in it is listed below them as "Other problems of 2025", and no search offers it as a
  paper (`tellPapers` in `backends/browse-order.ts`, `ContestSummary.isPaper`).

### Seasons, and papers of next year

A contest that runs over a school year is dated by its second half, so a paper can be of a year that has not begun.
The library names its edition after the season, "Tournament of Towns 2026/27 Fall", and the page of a paper, of a problem
and of the competition say that season for the year (`editionName` in `labels.ts`). In lists
over all contests, `newest` and `known`, papers dated after the current year come last until their year begins; in the
list of one competition they are where they belong (`newestYear` in `backends/browse-order.ts`).

### The page of a paper

- The arrows above and below the problems go to the paper before and after, in one order, the one of the page of the
  contest (`linkTo` in `backends/browse-order.ts`). A line below the title names what they do not lead to: the other
  papers of the year, the same paper of the years before and after, and the other languages that most of the paper is in
  (`OtherPapers.svelte`, `entries.ts`). `lang` stays in every link from there.
- A paper that lacks problems says so: "15 of 25 problems" (`paperSize` in `labels.ts`). How many there really were is
  `vodb.sources.problem_count` (`fullCount`), and `null` where nobody has counted them.
- "Start mock on Judge" stands on every paper that lacks at most one problem in five (`canBeMock` in `entries.ts`), also
  without a known time, numbers or answers. What is of a year and of none of its papers is no paper.
- "Show answers", where one of its problems has an answer, gets the answers of all its problems with one request (`server/answer-key.ts`, the action `answers`);
  they stand in one place (`AnswerKey.svelte`), and on paper on a sheet of their own. "Hide answers" leads back to the
  page without them. Beside a proof is no answer.
- A card says how difficult a problem is, how it is answered where the paper has several kinds, and nothing that gives
  away a solution. A problem without a number of ours goes by the number its source gives, where those numbers complete
  ours: whole numbers, none twice and none beyond the end of the paper (`inOrder` in `entries.ts`).

### What a page says of a problem

- **How it is answered**, always in the same way: the heading "Answer", and directly below it the kind of answer
  (`components/problem/AnswerHead.svelte`). The names of the kinds are in one file for all sites,
  `src/lib/catalogue/answer-types.ts`. It is a copy of `../rudis/src/catalogue/answer-types.ts`: change it there, then run
  `npm run shared:sync`. There are five, whatever the library stores: a root, an ordered list and an estimate are "Numerical"
  as well. A test fails when another file writes such a name. A problem whose kind is not known has none.
- **A proof** has no such part at all: the word "Proof" stands beside its difficulty. That is any problem that needs a
  written argument (`requires_proof`), whatever its answer is, on its page and in the filter.
- **"Show answer"** is there exactly when there is an answer to show (`hasAnswer`); otherwise it says "No answer yet".
- **How difficult it is**, with one decimal: "Estimated difficulty 6.3". An "i" behind it opens what the number means and
  the way to the section of About that says how it is estimated (`components/EstimatedDifficulty.svelte`, on
  `components/InfoPopover.svelte`; Judge copies both). In a list there is the number alone, with these words as its title.
- **Its topics only to who asks**: they are a hint. On the page of a problem and in the index of a paper they are folded
  behind "Show topics", and a list of results has none. So is a number elsewhere that tells the subject, "C5" on a
  shortlist: "Also in" names that paper alone (`src/lib/telling-places.ts`).
- **The way to Judge** (`src/lib/judge.ts`) leads to the same problem there. Judge leads to `/problem/<slug>#report` with a mistake that a member finds, so the link has that `id`.

### Printing

`src/routes/print.css` turns any page into black on white without menus. What is only for the screen says so with
`print:hidden`, which leaves of a paper the title, the problems with their figures and the credits, and of a problem its
title, text and credit, with the answer once it is shown. The Print button loads the figures first, which are
otherwise fetched as one scrolls. The problems of a paper of which no number is known are counted on the sheet, and it
says so (`counted-in-print`). `/print` is a search as such a sheet: titled with what was searched for (`searchName`), up to 100
problems, numbered, with their names and one credit at the end. Any of them can be left out before it is printed, and the
answers come on a last sheet when they are asked for.

### Keys

`/` goes to the search field of any page, and `n` and `p`, or the arrows, to the next and the previous problem
(`src/lib/keys.ts`, which says when a key is for the page and when for what has the focus).

## Before the scripts have loaded

A page is drawn on the server and usable before its scripts arrive, which on a slow device takes
seconds. Nothing a reader does in that time may be lost:

- Links and forms are real links and forms: they work without script, and script only makes them
  faster. The search form belongs to the reader once it is drawn. Its lists mark the chosen option
  `selected` and its boxes `defaultChecked`, and are given no `value`, which Svelte would write back on hydration. After
  a new search the form is reset to those defaults, but for a field somebody is typing in. A changed filter submits the
  form only once the scripts run; before that the choice stays and goes out with the Search button.
- A control that only script can work (the theme switch, the phone menu) is **disabled** until the
  page listens: `interactive` in `+layout.svelte`. On a page, `ScriptButton` is a button of that kind.

That state is also what the browser tests wait for (`interactive` in `tests/support.ts`), and
`holdScripts` there keeps a page in it.

## The seam

`src/lib/vodb-model.ts` defines the data model (organisation > competition > contest (paper) >
appearance > canonical problem, with statements per language, answer type, difficulty, topics,
provenance and display policy). It has no imports, so pages, components, the server and the build
scripts all take their types and constants from it. `src/lib/server/vodb.ts` defines the
`VodbBackend` interface, loads the backend and exports the sixteen functions below. Server code reads
the database through them and through nothing else:

```ts
searchProblems(filters: ProblemFilters, page?: PageRequest): Promise<Page<ProblemSummary>>
understand(filters: ProblemFilters): Promise<ProblemFilters>
listOffers(asked: ProblemFilters): Promise<Offer[]>
didYouMean(asked: ProblemFilters, total: number): Promise<Meant | null>
suggest(typed: string, filters: ProblemFilters): Promise<Suggestion[]>
getProblem(slug: string, options?: { language?: LanguageCode }): Promise<ProblemDetail | null>
getSource(slug: string, language: LanguageCode): Promise<StatementSource | null>
getContest(slug: string, options?: { language?: LanguageCode }): Promise<ContestDetail | null>
getCompetition(slug: string): Promise<CompetitionDetail | null>
listCompetitions(): Promise<CompetitionGroup[]>
listFacets(): Promise<Facets>
getStats(): Promise<DatabaseStats>
listSources(): Promise<SourceSummary[]>
listFeatured(day: string): Promise<ProblemSummary[]>
revealAnswer(problemId: Id): Promise<Answer | null>
readAsset(file: string): Promise<AssetFile | null>
```

Rules every backend keeps:

- `hidden` problems are never returned; `link_only` problems are listed with `statementHtml: null`
  and their text is not searchable.
- Answers leave the server only through `revealAnswer` (the `?/reveal` form action). In Postgres
  the role enforces it: `vodb_site` reads what the public API's `anon` reads, cannot enter
  `vodb_private`, and gets the key of one problem per call from `vodb_site.reveal_answer`. The
  backend refuses to start with a role that can do more, and on a database whose schema is older
  than the site needs.
- Pagination is keyset: `nextCursor` / `prevCursor` are opaque strings, never offsets. Every page
  also reports its canonical `cursor`, and with `start` how many problems come before it ("21–40 of 727"); an
  unusable cursor is answered with the first page, never with an empty one.
- `understand` returns the same object when there is no name in the query, and what it returns has nothing left to
  understand. `searchProblems` takes what it returns, `listOffers` the search as it was typed.
- A text passes through up to three hands (holder, intermediary, data set) and each may state a
  licence. `licences` names every one with its layer, and the pages say whose it is: the licence of a
  data set is never printed as if it covered the problem, and where none is stated the credit does not mention it.
- `provenance.credit` is the credit of all three, and the page of a problem prints it whole. It names the source even
  where no hand asks for a credit, and in Postgres `postgres/credit.ts` puts the registry's lines into words a reader
  understands. `src/lib/credit.ts` finds the source, the licenses and the addresses in it, to link them. `attribution`
  goes wherever else the statement is shown: the credit of the holder, and of another hand only where its
  terms ask for credit beside the text (`listCreditOf`: class `attribute`, and not CC0, MIT or Apache).
  The title is left out of it, because a card has it as its heading. Where all texts of a paper have the same one,
  its page gives it once, below the problems.
- Holder, year and name in a credit line are always of one contest. A problem set in several has the text of one of them:
  a line about another paper than the one on the page names it, "HMMT February 2009 Algebra Problem 8. © 2009 HMMT." on
  the page of 1990 AIME Problem 15. Where the contest of the holder is none of the places we know, the line has no year
  (`placeUnder` in `postgres/credit.ts`).
- A figure has its width and height in the page, so nothing moves when it arrives: from `vodb.figures`, and in the
  fixture from the build. One that is much wider than high keeps a readable height and scrolls; a very high one is
  scaled down (`resolveFigures`).
- `ContestDetail` has the time of a paper in `time`, or in `days` where each day of an olympiad has its own. The page
  says it in words (`timeText` in `src/lib/times.ts`): "75 min", "2 days, 4 h 30 min each", and "usually" where the
  database has only what the contest gives in other years. The fixture knows no times.
- `revealAnswer` returns the key as text with TeX in it; the reveal action typesets it
  (`src/lib/server/answer-html.ts`), so the browser gets HTML and no KaTeX script. The letter of an option comes with
  what the option says, in the language on the page.
- `getSource` returns a text as it is stored, Markdown with TeX in it, and only one that the pages show. It is not in
  the data of any page: `/latex/` serves it, turned into LaTeX by `src/lib/server/latex.ts`, when a reader copies it.
- The topics of a problem come in the order of their weight where that is known. In Postgres they are those of
  `vodb.shown_topics`: of our own reading where there is one, else the labels a problem came with. The search asks for the
  same ones, so a problem is in the list of every topic its page names.
- `listSources` counts the served problems by source, with the licenses of the copies we hold (`backends/sources.ts`).
  `/rights` prints that list, so the page says about our sources exactly what the data says. Do not add a sentence
  of policy to that page that the list does not bear out.
- `listFeatured` picks the problems of the day for the home page, one of each main subject, by a rule and
  not by hand (`backends/featured.ts`): from a well-known contest (`src/lib/well-known.ts`), of a known kind of answer, short,
  of one subject, with a known difficulty, without a figure or a defect. The same day gives the same
  problems.
- When no backend can be loaded, every function fails with HTTP 503 (`UNAVAILABLE_MESSAGE`);
  `whenAvailable(...)` turns that into `null` for pages that work without data.
- `statementHtml` is already sanitised HTML with KaTeX markup; figures are `<figure data-asset>`
  placeholders in storage and are resolved to image URLs by `src/lib/server/statement.ts`. A short formula is
  wrapped together with the marks written on to it, a long one takes them into its last part
  (`src/lib/server/formulas.ts`), so that no line begins with a full stop; a stray space before the mark goes first. The
  renderer of `vodb-admin` could do the same once and for all.

### The Postgres backend

`src/lib/server/backends/postgres.ts` puts together one module per concern from `postgres/`. Every
query is a tagged template of `postgres.js`, so values are parameters and never text. Every row goes
through `readRows` (`row.ts`) with a reader per column: a changed view fails with the name of the
query and the column. A lost connection is a `BackendUnavailable`, which the seam answers with 503, and a search that
is ended after three seconds a `SearchTooLong`, of which the page says so.

A search runs on materialized views, `vodb.problem_cards` (filters), `vodb.problem_places` (contests, years and sort
orders), `vodb.problem_texts` and `vodb.text_formulas` (what a query finds), and loads the text of the 20 problems of a
page afterwards, under row-level security. They are as fresh as the last `vodb.refresh_read_model()`; row-level security
has the last word. Until the refresh, a problem withdrawn or withheld since is left out of a list or
shown without its text, and the counts still include it.

A page of a list starts at its cursor's place in the index of its sort order. That needs the
expressions of `sort-orders.ts` to be those of the indexes in `../data/schema/v2.sql`, and each part of the
key to be compared as the type of its column; a test reads the plans. The order `known` has no index: it reads all
cards, 30 ms on the full catalogue. The numbers of a key go into the cursor as text, and a server may print fewer than
all digits of one (`extra_float_digits`), so a relevance is a whole number of millionths.

A common word is in tens of thousands of problems. What a query finds is found once, by one statement that gives the
page, its place and the total together, in any order (`postgres/found-list.ts`); without a query a page is read from the
index of its order (`postgres/indexed-list.ts`). `scripts/explain-queries.ts` prints what every kind of search costs.

To add a filter: the type in `vodb-model.ts`, the parameter in `search-params.ts`, a case in
`contract.ts`, then `matching()` in `postgres/search.ts` and its twin in `fixture.ts`.

## The fixture

`npm run fixture` reads `vodb_problems_new.jsonl`, `vodb_sources.jsonl`, `vodb_collections.jsonl`
and `vodb_organizations.jsonl` and writes `.fixture/vodb.json` (about 29 MB) and the diagrams in
`.fixture/assets/`. `scripts/build-fixture.ts` only reads and writes files; the work is
in `scripts/lib/`, one module per job, each pure and with its spec beside it:

| Module              | Job                                                                       |
| ------------------- | ------------------------------------------------------------------------- |
| `legacy.ts`         | The rows of the export: their types, and the guards every line must pass  |
| `assemble.ts`       | Rows to fixture: the hierarchy, shared problems, display policy, aliases  |
| `sanitise.ts`       | Wiki HTML to the stored statement (tag allowlist, figures, formulas)      |
| `tex.ts`            | Repairs to the TeX source, and rendering one formula with KaTeX           |
| `defects.ts`        | Rows whose statement is not a statement (a solution, a cross-reference)   |
| `answers.ts`        | Legacy answer keys to typed answers                                       |
| `topics.ts`         | The topic tree, and the topics a wiki category stands for                 |
| `svg-size.ts`       | The width and height a diagram gives itself                               |
| `conversion-log.ts` | What one run counts and collects (formulas, KaTeX errors, figure sources) |

The build

- sanitises the wiki HTML through a tag allowlist and renders every formula image
  (`<img class="latex" alt="$..$">`) with KaTeX at build time, so the browser runs no maths code;
- repairs currency dollars, `tabular`, `eqnarray` and a few macros KaTeX does not know
  (`\mbox`, `\cent`, `\mathdollar`, `\setlength`);
- lets lines of answer options wrap on a narrow screen: every top-level `\quad`/`\qquad` of an
  inline formula becomes a permitted line break, a centred option line is set as a wrapping line,
  and options written as sentences inside `\text{}` are moved out of the formula into ordinary text;
- replaces diagrams and wiki images by `<figure data-asset="ID">` placeholders (nothing is
  hot-linked);
- merges problems shared between AMC 10 and AMC 12 into one problem with two appearances;
- derives topics from the wiki category, and a difficulty from the number of the problem and a range for each contest
  (only here: Postgres has the table of all contests, `vodb.difficulty_bands`);
- measures every diagram, so that a page can leave the room for it;
- marks rows whose statement is missing or broken `link_only` and does not store their text:
  empty rows and wiki navigation boxes (23), rows that only point at another paper (2), a row that
  holds the solution and prints its own answer (1), and any row with a formula KaTeX rejects (0).

Current output: 3,231 problems (3,205 with a statement, 26 link-only), 3,649 appearances,
166 papers, 4 competitions, 21,454 formulas, 0 KaTeX errors. A formula counts as an error when
KaTeX rejects it for any reason, an unknown command included; the build also stops if any stored
statement carries KaTeX's error markup.

The export is untrusted input. The build stops, naming the file and line or the row, when a line
is not JSON or lacks a field the build uses, when a collection names an organisation that is not
in the export, when a paper's slug names no four-digit year, and when an integer answer key is not an integer.

The file records the fingerprint of the code that built it (`meta.builder`: `build-fixture.ts`,
every module of `scripts/lib/`, the fixture format and the KaTeX version). `npm run fixture:ensure`,
and so `npm run verify`, rebuilds a fixture whose fingerprint differs, so tests never run against a
fixture from older conversion code. Apart from `meta.builtAt` and `meta.builder` the output is
deterministic: the same export gives the same bytes.

The fixture backend checks the file when it loads it: the version, that every reference between
its tables resolves, and that no id or slug occurs twice. A file that fails is reported in the
server log with its path and the row at fault, and the site answers 503 as it does without data.

The diagrams are not rendered here: the build copies the SVG files of `../data/figures/legacy`,
which `../vodb-admin/figures` makes and files under the SHA-256 of their Asymptote code. A diagram
that is not there, and a raster image of the wiki, is served as a labelled placeholder.

`.fixture/` is not committed: it contains third-party problem text, and the repository is public.
A deployment therefore needs either the Postgres backend or a fixture built at deploy time.

## Tests

Unit tests (Vitest) sit beside the module they specify:

- `src/lib/search-params.spec.ts`: URL parsing, canonical form, round trips.
- `src/lib/active-filters.spec.ts`: the filters of a search in words, and the search without each.
- `src/lib/choices.spec.ts`: what the lists of contests and topics hold, and what typing into them finds.
- `src/lib/way-back.spec.ts`: from which pages there is a way back to the results.
- `src/routes/search/(results)/offer-links.spec.ts`: how papers, contests and topics are offered.
- `src/routes/search/(results)/missing-years.spec.ts`: what is said for a year that a contest does not have.
- `src/lib/subjects.spec.ts`: the great topics on the home page, with their largest topics.
- `src/routes/competitions/page.spec.ts`: the contests it begins with, a line for every country, what is found.
- `src/lib/find-competitions.spec.ts`: contests by country, which ones a query finds and which of them comes first.
- `src/lib/report.spec.ts`: what the form for a mistake is filled with.
- `src/lib/judge.spec.ts`: where a problem is at Judge, whatever name it goes by here.
- `src/lib/answer-names.spec.ts`: the names of the answer types are written in one file only.
- `src/lib/hover.spec.ts`: no background under the pointer but that of a solid button.
- `src/lib/look/topic-colors.spec.ts`: the colors of the four subjects, and their contrast in both themes.
- `src/lib/labels.spec.ts`, `src/lib/season.spec.ts`, `src/lib/components/ProblemCard.spec.ts`: how topics, places,
  years and holdings are worded, and that what is not known is left out of a card.
- `src/lib/times.spec.ts`: the time of a paper in words, and of an olympiad that of its days.
- `src/routes/contest/[...slug]/page.spec.ts`, `entries.spec.ts`: problems without a number stand apart in a paper; when
  it shows how hard they are; its time; a credit that all share is given once, and on paper every credit; the ways to
  Judge and to other years.
- `src/routes/competition/[...slug]/years.spec.ts`: the papers of a year, their season, what is of none of them; the
  decades of the grid, and when years are a list instead.
- `src/routes/print/page.server.spec.ts`: the problems, name, sizes and answers of a sheet.
- `src/lib/server/excerpt.spec.ts`, `src/routes/search/(results)/result-row.spec.ts`: the beginning of a text, and
  what a row of the results holds.
- `src/lib/server/formulas.spec.ts`: whole formulas in rendered HTML, and what is tied to them.
- `src/lib/site.spec.ts`: which item of the menu a page belongs to.
- `src/routes/problem/[...slug]/page.server.spec.ts`, `page.spec.ts`: the language of the statement,
  redirects, the answer once it is asked for; the source and licences of the credit line, the head of every kind of
  answer, the topics folded away, what is said of the difficulty, of the original language and of a problem without a
  number.
- `src/lib/server/backends/contract.ts`: the contract of `VodbBackend` as tests against the
  interface alone, on a small hand-written database (`fixture.testdata.ts`): filters, sort orders,
  cursors in both directions, display policy, shared problems, problems whose place is known in
  part, answers, assets.
- `src/lib/server/backends/postgres.pg.ts` (`npm run test:postgres`): runs the contract on the
  Postgres backend, with the same rows loaded into a database of their own, then what only Postgres
  has: the role and what it cannot read, figures, an unreachable database. The databases are named
  `site_test_*` and dropped at the end.
- `src/lib/server/backends/fixture.spec.ts`: runs the contract on the fixture backend, then what is
  true of that backend only: the shape of its cursors, figure URLs and placeholders, and the checks
  a fixture file must pass to be loaded.
- `src/lib/server/backends/whole-library.pg.ts`: what people type, and the problem that comes first in the whole library.
- `src/lib/server/backends/keyset.spec.ts`: the cursor codec and the cut of a page.
- `src/lib/server/backends/query-terms.spec.ts`, `formula-key.spec.ts`: the words, phrases and formulas of a query; the
  ways to type one formula, which Postgres has to read alike.
- `src/lib/server/backends/query-reading.spec.ts`: real queries, and the filters each becomes.
- `src/lib/asked-search.spec.ts`: the words of a search beside the filters they stand for, through the form.
- `src/lib/server/backends/spelling.spec.ts`: words that are a letter or two away, and when to ask what was meant.
- `src/lib/server/backends/directory.spec.ts`: what a search is offered, and what is suggested while typing.
- `src/lib/server/backends/place-names.spec.ts`, `postgres/names.spec.ts`: which places a query
  names, in which order; which aliases of the registry are names.
- `src/lib/server/backends/postgres/credit.spec.ts`: credit lines, what of them a list shows, and the licences of each hand.
- `src/lib/server/backends/featured.spec.ts`: which problems are fit for the home page, and the choice of
  a day.
- `src/lib/server/answer-html.spec.ts`: answers with and without TeX to HTML.
- `src/lib/server/answer-key.spec.ts`: the answers of a list in one place, without the proofs.
- `src/lib/server/latex.spec.ts`: a stored text to LaTeX: formulas untouched, emphasis, lists, tables, code, quotations,
  characters to escape; a list of texts with its credits.
- `src/lib/server/plain-text.spec.ts`: the beginning of a text without markup, for the preview of a link.
- `src/lib/credit.spec.ts`: what is a link in a credit line.
- `src/lib/server/backends/browse-order.spec.ts`: the order of names and papers, neighbors, stray problems.
- `src/lib/server/statement.spec.ts`: figure placeholders to images, and their size; the options below a statement.
- `scripts/lib/*.spec.ts`: one per module of the fixture build (see "The fixture").

Browser tests (Playwright, `tests/*.e2e.ts`) run against the production build and the real fixture,
or with `VODB_BACKEND=postgres` against `site_local`, one file per feature. What holds for the rows
of one backend only is in `corpus.fixture.e2e.ts` and `corpus.postgres.e2e.ts`. `tests/support.ts` holds the `test` they all import: it fails a test on a
console error, a page error, a failed request or a request to another host. Open a page with its
`open`, which waits until the page is interactive; `page.goto` alone is for tests without script or
before it has loaded.

- `routes.e2e.ts`: every route answers with its page, the header links, 404 pages.
- `search.e2e.ts`: filters in the URL and back, canonical addresses, paging by cursor in both
  directions, unusable cursors, filters that act and keep the focus, the form without JavaScript, before it has
  loaded and on a phone.
- `search-names.e2e.ts`: names in a query, a year alone, papers offered first, suggestions by keyboard and mouse, the
  menus of the filters by keys, pointer and finger, the way back from a problem.
- `split-view.e2e.ts`: a problem beside the list: choosing, back and forward, reload, the keyboard, what is sent and
  when, on a phone and without JavaScript.
- `problem.e2e.ts`: formulas, figures, currency dollars, the answer behind its button, the topics behind theirs, shared
  problems, attribution, legacy addresses, both without JavaScript, previous and next with links and keys, copying as
  LaTeX, the preview of a link, reporting a mistake.
- `corpus.*.e2e.ts`: rows without a text (listed in the fixture, unpublished in Postgres), and no
  raw TeX in any statement.
- `browse.e2e.ts`: all contests down to a problem, the box that finds a contest, papers, the search and the links of the
  home page, the problem marked in the index of a paper, other years, the answers of a paper and its LaTeX, a printed
  paper, and one that keeps its length while its figures load.
- `shell.e2e.ts`: the search field in the header and its key, light and dark theme, the name beside the logo, the phone menu, controls disabled until they work,
  headings and the skip link, the policy for assets, the header without JavaScript, no page wider than its window
  where the layout changes, the footer of a short page.
- `frame.e2e.ts`: header, content and footer have the same edges on every page, long or short, and behind an open
  menu; an icon under the pointer. All suites run with scroll bars that take room, which Playwright hides otherwise.
- `scrollbars.e2e.ts`: the site's own scroll bar on the page and in what scrolls inside it: place, dragging, wheel and
  keys, the way back, nothing moves when the script starts. `scrollbar-checks.ts` is the same file on every site.
- `statements-on-a-phone.e2e.ts`: at 375 px every answer option is on screen, no statement is
  clipped, and a wide formula can be read in a text from right to left.
- `rights.e2e.ts`: the list of sources on `/rights` agrees with the database.
- `print.e2e.ts`: a search as a sheet, its sizes, what is left out, its answers, and the list on paper without its
  controls.
- `nodata.e2e.ts`: the same build with no data: health check, prose pages, honest 503s.

## Layout

```
src/env.ts                       environment variables
src/hooks.server.ts              headers every response gets
src/lib/vodb-model.ts            the data model: types and constants, no imports
src/lib/server/vodb.ts           THE SEAM: backend interface, loader, the sixteen functions
src/lib/server/backends/         fixture.ts (reference: projections and queries), fixture-index.ts
                                 (tables joined and checked), fixture-aggregates.ts (facets,
                                 counts, sources), keyset.ts (cursors, pages),
                                 fixture-found.ts (what a query finds); for both backends query-reading.ts
                                 with query-segments.ts and topic-names.ts (the filters in a query),
                                 place-names.ts with place-readings.ts (the papers and problems it names),
                                 query-terms.ts and formula-key.ts (what a text must have), library-query.ts
                                 (all of it as the library is asked), offers.ts, suggestions.ts, spelling.ts,
                                 and directory.ts, which puts them together; fixture-format.ts (the file), browse-order.ts
                                 (order of names and papers), postgres.ts and postgres/,
                                 contract.ts (the tests a backend passes), fixture.testdata.ts
src/lib/server/statement.ts      figure placeholders to <img>, answer options below the text
src/lib/server/formulas.ts       whole formulas in rendered HTML
src/lib/server/answer-html.ts    answer keys to HTML
src/lib/server/latex.ts          a stored text to LaTeX
src/lib/server/excerpt.ts        the beginning of a statement, for a row of a list
src/lib/server/plain-text.ts     the same without markup, for the preview of a link
src/lib/server/answer-key.ts     the answers of a list
src/lib/name-words.ts            the words of a name, however it is written, and which of them is a year
src/lib/search-params.ts         URL <-> filters
src/lib/labels.ts, season.ts     wording for values of the model, and the school year in the name of a paper
src/lib/times.ts                 the time of a paper in words
src/lib/telling-label.ts         whether a number like "C5" tells the subject of a problem, which Judge copies
src/lib/telling-places.ts        which numbers of a problem its page keeps back with the topics
src/lib/find-competitions.ts     competitions by country, and the filter over them
src/lib/asked-search.ts          a search as it was typed, and what it means
src/lib/active-filters.ts        the filters of a search in words, and the name of a search
src/lib/choices.ts               what the filters offer to choose from
src/lib/keys.ts                  the keys that act on a whole page
src/lib/link-preview.ts          what is shown of a link elsewhere
src/lib/suggestions.svelte.ts    the suggestions below the search field
src/lib/way-back.ts              from a problem to the results it was opened from
src/lib/subjects.ts, well-known.ts   the great topics and the contests the home page shows
src/lib/site.ts                  names, links and navigation of the site
src/lib/report.ts                the filled-in form for a mistake in a problem
src/lib/judge.ts                 where a problem is at Judge
src/lib/catalogue/               a copy of what rudis calls the kinds of answers; never edit it here
src/lib/credit.ts                the links in a credit line, and the credits of a printed sheet
src/lib/competition-names.ts     which of the two names of a contest to say
src/lib/left-out.ts              the well-known contests of which the library holds nothing
src/lib/look/                    fonts.css, tokens.css, look.css, statement.css (the typography of problems): the
                                 look all four sites share, see "Look"
src/lib/scrollbar/               the scroll bar of all four sites, see "Look"
src/lib/components/              the pieces pages share, one file each; ui/ holds shadcn, problem/ the parts of a
                                 problem that its page and the search show
src/routes/                      pages; layout.css imports Tailwind, the look and print.css
src/routes/search/(results)/     the search page: FilterPanel, ActiveFilters, Offers, ResultList, Preview
src/routes/healthz/              deploy and uptime check
scripts/                         build-fixture.ts (see "The fixture"), sync-shared.ts, statement-words.ts,
                                 local-database.ts, explain-queries.ts, lib/
static/                          favicon.svg (the mark, simpler for 16 px), apple-touch-icon.png,
                                 link-preview.png (its words are those of og:image:alt, the last
                                 line in Libre Caslon Display at 34 px), fonts/ (Geist, and
                                 subsets of New Computer Modern and Libre Caslon)
tests/                           one *.e2e.ts per feature, support.ts
vite.config.ts                   SvelteKit config (adapter-node, CSP), Tailwind, Vitest
```

## Look

The four sites of Virtual Olympiad share one look: ink on paper, and four flat colors, each for something it means.
`src/lib/look/`, `src/lib/scrollbar/` with `tests/scrollbar-checks.ts`, `tests/hover-backgrounds.ts`, `Mark`, `Wordmark`,
`SubjectMark`, `closes-itself.ts` and the button and input in `ui/` belong to this repository. The other sites have copies of
what they use, and the `verify` of each fails when its copy differs.

- **A problem is plain.** Its text is New Computer Modern (`font-math`), the letters of the formulas, in ink on the
  background of the page. Nothing is colored, framed or enlarged in it.
- **Libre Caslon** is for the name, titles and headings, by the classes `title-page`, `title-section`, `title-item` and
  on the front page `title-front`, `title-part`. **Geist** is for everything else.
- **Color** is the shape of a subject (`SubjectMark`: red square for algebra, yellow circle for combinatorics, green
  triangle for geometry, blue diamond for number theory, gray ring for any other; always beside its name, or with it as
  a label and a `SubjectLegend` above the list), and the yellow of this site: the band above the header, the line under
  the current item of the menu, the panel of the front page, which is dark in the dark theme and leaves the color to its
  figure.
  `data-site` in `app.html` chooses it. The main button is ink.
- Problems are divided by hairlines; names with counts are lines of an index (`index-line`). Corners are square, and
  only menus have a shadow.
- **Under the pointer** nothing gets another background but a solid button, which becomes a shade darker. The words are
  underlined, an icon turns from gray to ink. The item of a list that the keyboard is on has a bar at its left edge, or
  the underline. `src/lib/hover.spec.ts` looks for such backgrounds in the source.
- Focus is one outline for everything, in `look.css`. Do not take it away from a control.
- **The scroll bar** is our own, drawn over the content where it takes no room, so every page is equally wide. It serves the
  page and whatever has `overflow: auto` in it, also in HTML from the server; there is nothing to mark. Text that would run
  to the edge of such a box gets `pr-4`. Without scripts, on touch screens and with forced colors the browser's bar stays.

## Conventions

- Own modules are imported through `#lib/*`, a `package.json` import, not SvelteKit's `$lib`:
  Node resolves it too, and the scripts and Playwright run the same files without Vite.
- Imports of own TypeScript files carry the `.ts` extension, for the same reason: the scripts run
  under Node's type stripping, which resolves nothing for you.
- Anything a script imports must not import `$app/*` at runtime. That is why the model
  (`src/lib/vodb-model.ts`) is apart from the seam (`src/lib/server/vodb.ts`, which reads the
  environment); types alone may be imported from anywhere.
- The parameter names of a search exist once, as `PARAM` in `src/lib/search-params.ts`.

## Not done

- A search for a word that is in tens of thousands of problems ("number") takes 200 to 300 ms on the full
  catalogue, because every match is ranked.
- A long paper is one page. `/contest/` does not split it.
- Postgres holds 45 legacy rows as drafts, so some papers are shorter there than in the fixture.
- Figures of the fixture: 444 of 445 diagrams have their drawing; the last one and the 30 raster
  images of the wiki are served as labelled placeholders. The build prints which.
- A problem of no competition at all would be counted and in no list. The import makes none.
- The fixture has English statements only, no proof problems and no problem without a number: these
  are tested on the hand-written data of the contract and, by hand, on `site_full`.

Adding a shadcn component: `npx shadcn-svelte@1.8.2 add <name>` (aliases are in `components.json`).

## License

The code in this repository is under the MIT License (`LICENSE`). Two folders hold the work of others, under their own
licenses, with the text beside each:

- `static/fonts/`: Geist and Libre Caslon under the SIL Open Font License, New Computer Modern under the GUST Font License.
- `src/lib/components/ui/`: made from components of shadcn-svelte, under the MIT License.

The license does not cover the problems, not even the few lines of them that a test quotes. They belong to the people and
contests named on their pages.
