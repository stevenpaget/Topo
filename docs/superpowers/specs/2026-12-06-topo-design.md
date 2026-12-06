# Topo — Design

Date: 2026-12-06
Status: draft for review

## 1. Intent

Topo is a curriculum planning tool for a teacher who teaches every subject to one Grade 7 class in an integrated, outdoor-based resilience program (Alberta) and integrates them under overarching themes.

It replaces three things the teacher uses today:

- **The master schedule** (a yearly spreadsheet, one row per week, one column per subject: Dates, Off/Notes, R2 Theme, Social, LA, Science, Math, PE Unit, Wellness, Trips/Capstones). This is the big-picture plan.
- **Google Calendar as a planning tool**. This is the week-level plan. The calendar the teacher shares with others stays; Topo replaces only the private planning use.
- **Subject trackers** (e.g. the Mathspace tracker: one row per class with outcome codes and lesson prompts). Topo holds lesson-level detail for every subject, so per-subject trackers are no longer needed. *(Teacher: "all subjects in the one planner".)*
- **Planning scattered across Drive documents and AI chat outputs**. Topo becomes the one home that links or holds all of it.

**Timing:** the main use is planning the **2027–28** year (now: December 2026). Importing 2026–27 data is a seeding step so next year starts from this year's plan, not a priority in its own right.

### Why

- The master schedule is laid out by time, not by how much content a unit holds. It has one block per unit per week and no link to the curriculum. To understand a unit, the teacher opens three documents (unit, curriculum, project).
- Teaching does not follow the plan exactly. Lessons get cut, concepts get expanded, units run a week long and the next one gets squeezed. The plan is a starting point, not a commitment. A spreadsheet doesn't absorb this; it just drifts out of step.
- Integration across subjects is the hard part. Single-subject planning tools (e.g. Atlas) assume one course per teacher. The teacher's earlier method, whiteboard mind maps with sticky notes, worked but never outlived a photo.
- The teacher depends on seeing the whole year and zooming into a unit's specifics.

### What success looks like

- The teacher opens Topo instead of the master schedule, the tracker and Google Calendar when planning.
- Year view shows every subject's units, capstones, trips and themes on one timeline.
- Clicking a unit (e.g. "Couch to 5K") opens its sub-headings, its lessons by week, its outcome codes, linked Drive files and lesson prompts.
- When a unit runs long, the teacher moves it and the units after it follow, while fixed events (trips, capstones, non-instructional days) stay put.
- Setup is forgiving: a unit can be just a name plus a few bullets, and it is immediately usable.
- Next year's plan can start from this year's.

## 2. Users

- **Primary, now:** the teacher (single user).
- **Later:** other teachers who enter their own curriculum and plan their own year. Each has separate data. Not built in v1, but nothing in v1 may rule it out.

## 3. Goals, non-goals, anti-goals

### Goals (v1)

1. A yearly timeline by week, with one lane per subject, plus lanes for capstones/trips and themes.
2. Units that hold sub-headings, lessons (assigned to weeks), outcome links, notes, Drive links and lesson prompts. Only the name is required.
3. Week view: what is planned this week in every subject, with notes and prompts one click away.
4. Hybrid scheduling: fixed anchors stay put; units flow around them; moving a unit can push the units after it.
5. A curriculum store with full outcome codes and text, searchable and filterable.
6. Theme layers: a theme tints a span of weeks and carries its own content (journal prompts, reflection tools, capstone).
7. Import from the existing master schedule and Mathspace tracker (.xlsx), and from pasted assignment blocks (format in §7.4).
8. Search and filters across everything; flags/highlights; subject colour coding.
9. "Copy prompt" buttons that build an AI prompt from Topo data for the teacher to paste into Claude.
10. Data stored in the teacher's own Google Drive.

### Non-goals (v1)

- Period-level or time-of-day scheduling. The smallest time unit is the **week**. Lessons within a week are unordered (an optional manual order is fine).
- Logging every lesson taught. Unplanned, responsive lessons are not expected to appear in Topo.
- Built-in AI calls. AI use is through copied prompts only.
- Google Calendar sync (planned later; see §10).
- Multi-teacher distribution, accounts beyond Google sign-in, sharing plans between teachers.
- Student data of any kind: no names, marks or rosters.
- Storing copies of Drive documents. Topo links to them.

### Anti-goals (failure even if it technically works)

- **Required fields.** If a unit or lesson cannot be created without outcomes, dates or descriptions, Topo will be abandoned like the whiteboard. Everything but a name is optional.
- **Workload judgements.** No heavy/light/over-capacity colouring or warnings about how much is in a week. Topo shows what is placed where; the teacher judges.
- **Coverage auditing.** Topo must not push towards ticking off every outcome. Coverage information is a glance ("Social 7 has few outcomes linked in spring"), never a compliance checklist.
- **The plan as a contract.** Moving, shortening, cutting and extending units must be quick and must not feel like breaking something.
- **Losing data.** One bad update or cleared cache must not lose a year of planning.

## 4. Constraints

- British/Canadian spelling in all UI text (colour, organize/organise per Canadian usage, centre, program).
- Subject colours (fixed palette):

  | Subject | Accent | Light fill | Text |
  |---|---|---|---|
  | Math | #1D9E75 | #E1F5EE | #085041 |
  | Science | #639922 | #EAF3DE | #27500A |
  | Social Studies | #BA7517 | #FAEEDA | #633806 |
  | Language Arts | #7F77DD | #EEEDFE | #3C3489 |
  | Outdoor Ed / Peaks / PE | #D85A30 | #FAECE7 | #712B13 |
  | IMBY / Elective / other | #5F5E5A | #F1EFE8 | #2C2C2A |

  Subjects are user-defined; these are defaults. Theme tints must be distinguishable from subject colours.
- Runs in a desktop browser (school laptop) as the main target. Should be readable on a tablet; phone is not a target in v1.
- Must be maintainable by an AI coding assistant in later sessions: straightforward structure, tests on the data layer, no exotic tooling.
- Mark scale used elsewhere is M/P/U/D. Topo does not record marks.

## 5. Approaches considered

| | Approach | Trade-offs | Verdict |
|---|---|---|---|
| A | **Static web app; data saved as a file in the teacher's Google Drive** via Google sign-in | Smooth visual UI with no limits on look; any device with a browser; data in the teacher's own Drive; same sign-in later covers Calendar; clean path to other teachers (each gets their own Drive file). Needs a Google Cloud project; distribution later needs Google brand verification. Most build effort. | **Chosen** |
| B | Google Sheet + Apps Script web app | Easiest setup and distribution ("Make a copy"); 1–2 s latency per action; dragging and zooming feel clumsy; awkward to maintain; ceiling is "master schedule with a better screen". | Rejected |
| C | Claude artifact with built-in storage | Fastest to build; ties the tool and data to Claude; other teachers would need Claude accounts. | Rejected |
| — | Browser-only storage | One cleared cache loses the year. | Dropped |
| — | Full backend with own accounts | Overkill for one teacher; A can grow into it. | Dropped |

The teacher chose A after asking about visual limits and ease of change. Answers given: no visual limits; changes are made in code, pushed, and the live site updates; the data file is separate from the app, so app updates do not touch data except for structured migrations (§8.3).

## 6. Core concepts (data model)

Names below are conceptual; the builder chooses the exact schema.

- **Year (Plan):** a school year. Start date, list of **weeks** (week number, Monday date, label such as "Sep 1–4"), and the subject list. A new year can be created by copying a previous one (units and themes carried over, placed in order, weeks recalculated).
- **Week:** the atomic time unit. Can carry notes and an **off-day note** (e.g. "Sep 7 Labour Day", "Nov break"). A week can be marked as a **break** (no instruction). Partial weeks are just notes; no capacity maths.
- **Subject:** name, colour set, display order. Defaults: Math 7, Math 8, Science, Social Studies, Language Arts, PE, Wellness, Peaks/Outdoor Ed, Career Ed. Math 7 and Math 8 are separate subjects (the class is split for Math).
- **Curriculum outcome:** code (e.g. `M7.N10.1`), subject, text, optional grouping (strand/organising idea derived from the code or entered). Read-only reference data, editable by the teacher.
- **Unit:** belongs to one subject *or* is **integrated** (belongs to several subjects). Has a name (required), sub-headings (the 4–5 bullets the teacher thinks in), notes, links (Drive URLs), linked outcomes (optional), lesson prompts, flags, and a placement on the timeline: start week and length in weeks. Placement can be **pinned** (fixed dates) or **flowing**.
- **Lesson:** belongs to a unit; has a title, optional week (within or outside the unit's span), optional outcomes, optional prompt, optional notes, a done tick. Week-level only.
- **Event (anchor):** capstones, field trips, non-instructional days, school events. Has a name, a week span (start and end week; optional exact dates as text), type, notes, links. Always **pinned**. May link to units (e.g. Couch to 5K → 5 km run).
- **Theme (layer):** name, tint colour, week span, content (journal prompts, reflection tools, capstone link, free notes), and per-unit notes ("how this unit carries the theme"). The seven recurring R2 themes are the default set.
- **Assignment:** imported from a pasted block (§7.4) or created by hand: name, subject, start, due, phases (with optional goal dates), criteria. Placed on the timeline in the weeks it spans; may belong to a unit.
- **Flag:** a coloured marker with a short label ("rework", "new this year", "needs a resource") that can go on a unit, lesson, outcome, event or week.
- **Collection:** a named set of outcomes from any subjects (e.g. "Measurement + Fitness + Data"). Can be turned into an integrated unit. (v1 if time allows; otherwise v2.)

## 7. Features

### 7.1 Timeline (main screen)

Two zoom levels of one timeline:

```
YEAR     Sep ──────── Dec ──────── Mar ──────── Jun
Math 7   [Ratios ][Integers ][Stats ]...
Science  [Structures   ][Heat & Temp]...
Social   [U1 State Building    ][Fur Trade]...
Events   ▲Bikepack      ▲Mobile    ▲XC  ▲Camp
Theme    ░Belonging░░░░░Adaptability░░░...

WEEK 7 (Oct 13–16)  — note: 4-day week (Thanksgiving)
Math 7   3.10 · 3.11
Math 8   Quiz #1 prep · Quiz #1 · 3.08
Science  Bridge testing
Theme    Supporting Adaptability — prompt: …
```

- **Year view:** columns are weeks, rows are subject lanes plus an Events lane and a Themes lane. Units are bars. Breaks are shaded. Current week is marked. Horizontal scroll; the whole year should fit on a laptop screen at the narrowest zoom.
- **Week view:** one week, every subject, listing the lessons and assignments planned, events and theme for that week. Previous/next week navigation. "This week" is the default landing.
- **Unit detail:** clicking a unit opens a side panel: sub-headings, lessons by week, linked outcomes, notes, links, prompts, theme notes, flags. All editable in place.
- **Editing on the timeline:** drag a bar to move it; drag its end to resize. Create a unit by clicking an empty cell in a lane.
- **Theme layers:** toggle on/off; each theme tints its weeks across all lanes. Clicking a theme heading opens the theme panel (§7.5).
- **Filters on the timeline:** show/hide subjects; highlight units with a given flag or linked to a given outcome.

### 7.2 Hybrid scheduling

- Events and pinned units never move automatically.
- Flowing units in a lane keep their order. When a flowing unit is moved or lengthened, the teacher chooses (or a modifier key chooses) between **push** (later flowing units in that lane move later by the same amount) and **move only this one**.
- A flowing unit's length counts break weeks as not used: a 3-week unit that starts the week before a break ends one teaching week after it.
- Overlap with an event is allowed (trips happen during units). Topo shows the overlap visually; it does not warn or block.
- A unit pushed past the end of the year stays visible in a "beyond June" area, not deleted.
- Integrated units appear in every lane they belong to and move as one. Pushing an integrated unit pushes the later flowing units in **every** lane it sits in. *(Design call.)*
- **Pinned units in the same lane:** pushed flowing units skip over a pinned unit and resume after it; they do not overlap it. *(Design call.)*
- **Shortening, cutting or deleting a unit:** the teacher chooses **close the gap** (later flowing units in the lane move earlier) or **leave the gap**. Same interaction as push / move-only. *(Design call.)*
- **Lessons move with their unit.** A lesson's week is stored relative to its unit's start, counted in teaching weeks (breaks skipped). Lessons deliberately placed outside the unit's span keep that offset. *(Design call.)*
- **Assignments keep their dates** when a unit moves, because dates may already have been given to students. If an attached assignment ends up outside its unit's new span, Topo shows it as out of span and offers a one-click "shift with unit". *(Design call.)*

### 7.3 Curriculum browser and search

- Lists all outcomes, grouped by subject and strand. Filters: subject, linked/not linked, linked in a given term, flag.
- Each outcome shows the units and lessons it is linked to and their weeks.
- **Global search** (one box) across outcome codes and text, unit names, sub-headings, lesson titles, notes, events, themes and assignments.
- A coverage glance: per subject, a simple strip showing which strands have linked units in which terms. No percentages, no red.

### 7.4 Import

All imports show a preview and let the teacher fix or skip rows before anything is saved. Imports never overwrite existing data without confirmation.

1. **Outcome catalogue.** Seed the curriculum from the teacher's existing catalogue: a Markdown file with `### Subject` headings and lines of the form `CODE: description`. It covers Math 7, Math 8, Science 7, Language Arts 7, Social Studies 7, PE & Wellness 7, Career Ed & Financial Literacy 7, Peaks Outcomes. The builder should accept this format generally (any file shaped like it), plus CSV with code/subject/text columns, so other teachers can bring theirs.
2. **Master schedule (.xlsx).** Rows are weeks; columns are Wk, Dates, Off/Notes, R2 Theme, then one column per subject, then Trips/Capstones. Topo maps columns to subjects (with a column-mapping step, since column names vary year to year) and turns runs of consecutive weeks with the same text in a subject column into one unit. Off/Notes → week notes. R2 Theme runs → themes. Trips/Capstones → events. Reference file: `PEAKS_Master-Schedule_2026-10-09-1635.xlsx` (sheet "Overview"). The current file has a single Math column with cells like "Ratios (7) · Number (8)": text tagged `(7)` goes to Math 7, `(8)` to Math 8, untagged text to both. *(Design call.)* Older years' files (21/22–25/26) have different columns, e.g. "Math7" and "8" as separate columns, which the column-mapping step handles.
3. **Mathspace tracker (.xlsx)** — a one-time migration so Math lessons move into Topo; after import, Topo replaces the tracker. Sheets "Math 7" and "Math 8": one row per class with Done, Wk, Dates, Term, Block, Mathspace #, Lesson, LMT code(s), Indicator codes, Task/assessment, Lesson prompt, Date taught, Notes. Block header rows (e.g. "B1 · Fall · Unit 3 finish…") define units. Rows become lessons in those units, with week, outcomes (LMT codes), prompt, done tick and notes. Rows whose Wk is a range (e.g. "1–6") go to the first week of the range. Reference file: `Math_7_8_Mathspace_Tracker_v5.xlsx`.
4. **Pasted assignment block.** The teacher's AI chats end assignments with a code block. Real example (confirmed):
   ```
   # Baking Lab
   Subject: Science

   ## Phases
   Know the Stove
   The Bake Plan
   Bake Day
   Cut It Open

   ## Criteria
   Uses heat and temperature to interpret how a camp stove setup controls the heat reaching food
   Describes conduction, convection, radiation and change of state using evidence from a baked cross-section
   ...
   Solves problems involving subtraction of integers to find a temperature change across zero
   ```
   Rules: first line `# ` is the name; optional `Subject:`, `Start:`, `Due:` lines (dates YYYY-MM-DD); `## Phases` section (optional; omitted for single-sitting tasks), one phase per line, optionally ending ` · YYYY-MM-DD`; `## Criteria` section, one criterion per line. Be lenient: accept `Phases:` / `Criteria:` as well, ignore blank lines and stray bullets, and accept the block with or without surrounding code fences.
   - Pasting creates an assignment. If Start/Due are missing (as above), the teacher places it at paste time by choosing a unit and/or weeks.
   - **Criteria can span subjects** (the example is a Science lab with Math integer criteria). An assignment has a primary subject; each criterion can be linked to outcomes in any subject. *(Design call.)* Suggesting outcome links from criterion text (keyword match against outcome text) is a v2 nicety.
5. **Google Calendar import:** deferred with Calendar sync (§10).

**Import rules across sources** *(design calls)*:
- Imported units start as **flowing**; imported trips/capstones start as **pinned events**; themes are pinned to their weeks.
- If the Mathspace tracker is imported, it defines the Math 7 and Math 8 units and lessons. The master schedule importer then skips its Math column (the column-mapping step offers this by default when Math units already exist).
- Fixtures: the builder can read the real files from the teacher's Google Drive (via the session's Drive connector) to build anonymised test fixtures with the same layout. Strip colleague names or initials and any other personal details from fixtures. **The repository is public** (§8.1): nothing personal may be committed — no real files, no names, no email addresses.

### 7.5 Themes (layers)

- Default themes: Sense of Belonging, Supporting Adaptability, Positive Identity, Fostering Resourcefulness, Trust & Social Skills, Promoting Optimism & Hope, Celebrating Success (≈5 weeks each). Editable; more can be added; other teachers will have their own.
- Theme panel: description, journal prompts, reflection tools, linked capstone event, free notes, and the list of units in its span with each unit's theme note.
- "Copy prompt" on a unit's theme note: builds a prompt with the theme's description, the unit's name and sub-headings and its linked outcomes, asking how the unit carries the theme.
- "Copy prompt" on the theme panel: asks which units in the year could fit the theme. This is a starting list only.

### 7.6 Prompts

- A lesson can store a prompt (as in the Mathspace tracker's "Lesson prompt" column).
- Prompt buttons assemble context from Topo (unit, sub-headings, outcomes with text, theme, week, linked assignments) into text and copy it to the clipboard. No API calls.
- Prompt templates are editable text with placeholders, so the teacher can tune the wording.

### 7.7 Visual tools

- Subject colours as in §4.
- Flags (user-defined label + colour) on units, lessons, outcomes, events, weeks; filter and highlight by flag.
- Theme tints as layers.

### 7.8 Year rollover

- "Start next year from this one": copies subjects, units (with sub-headings, outcomes, prompts, links), events and themes into a new year, clears lesson done ticks and week notes, and asks for the new start date and break weeks. Units keep their order and lengths; the teacher then adjusts.

## 8. Storage and app structure

### 8.1 Hosting and sign-in

- Static single-page web app. No server of our own.
- Google sign-in (Google Identity Services) with the `drive.file` scope only, so Topo can see only files it created or the teacher opened with it.
- **Account:** the teacher's school Google Workspace account. *(Teacher's decision.)* The school's admin may block unverified third-party apps, so **the first build task is a sign-in spike**: a one-page app that signs in with `drive.file` and creates one empty file in a "Topo" folder. If sign-in is blocked, stop and report; the fallback is a personal Gmail account or an IT approval request.
- **Hosting:** GitHub Pages from the `stevenpaget/topo` repository, which will be made **public**. *(Teacher's decision.)* Code is public; planning data stays private in Drive. Consequence: no personal data, real school files, names or email addresses in the repository or its history. The OAuth client ID is public by design; no client secret is used (browser-only flow).
- A Google Cloud project with an OAuth client is needed. Until brand verification, Google shows an "unverified app" warning on sign-in; acceptable for the single user in v1.

### 8.2 Data storage

- One JSON file per school year in a "Topo" folder in the teacher's Drive (e.g. `Topo – 2026-27.json`), plus a small settings file (subjects, flags, prompt templates, curriculum).
- Load on open; autosave after edits (debounced). Keep a local cache (IndexedDB) so the app opens fast and survives brief offline periods; Drive is the source of truth.
- Conflict handling: single user, but possibly two open tabs/devices. On save, check the Drive file's modified time/version; if it changed since load, do not overwrite silently — offer reload or keep-mine.
- **Backups:** before any schema migration and once a day on first save, write a dated copy to `Topo/backups/`. Keep the last ~30.
- Export: download the year as JSON, and the year view as CSV/XLSX shaped like the master schedule (so the teacher can still print or share a grid).

### 8.3 Data versioning

- Every data file carries a schema version.
- Each app update that changes the schema includes a migration from the previous version, runs automatically on load after a backup, and is covered by tests using a sample file.

### 8.4 Code

- The builder chooses the framework and libraries. Requirements: typed, tested data layer (model, scheduling rules, importers, migrations); UI components separated from data logic; the importers and scheduling rules have unit tests with fixtures derived from the real files' structure (no personal data in fixtures).

## 9. Decisions made with the teacher (record)

- Planning core first. Calendar sync later. AI lesson builder minimal (copy prompts). Distribution later, not ruled out.
- Hybrid scheduling (anchors fixed, units flow, push on overrun).
- Smallest time unit is the week. Periods are too fine.
- Timeline is the primary interface; the drag-and-snap concept map is secondary and deferred.
- Map granularity: units and their 4–5 sub-headings, linked loosely to a few curriculum ideas each. Full outcomes are stored, shown on zoom-in.
- No workload heaviness indicators.
- Coverage is a glance, not an audit.
- Themes tint the timeline; clicking a theme shows its prompts and reflection tools; AI help via copied prompts, with suggestions treated as drafts.
- Approach A (web app + Drive).

## 10. Later phases (not in v1; keep the door open)

- **v2 — Map view:** the curriculum and units as draggable bubbles on a canvas; dragging one near another snaps them into a cluster and suggests a link (rule-based: shared outcome codes, shared keywords in outcome text, shared tags; plus an "ask Claude" copy-prompt). Collections, if not in v1.
- **v2 — Google Calendar:** export Topo events/units/assignments to a chosen calendar (including the shared one), and one-off import of planning events. Same Google sign-in, extra scope.
- **v3 — Other teachers:** onboarding flow (enter or import curriculum, set subjects and themes, set year dates), Google brand verification, help pages. Each teacher's data stays in their own Drive.

## 11. Open items

- None blocking. (Assignment block format confirmed; account and hosting decided.)

## 12. Left to the builder

- Framework, libraries, component structure, and the exact JSON schema.
- Exact visual design within the colour constraints.
- Keyboard shortcuts and the push/move-only interaction for drag.
- How strands are derived from outcome codes per subject.
- Prompt template default wording.
