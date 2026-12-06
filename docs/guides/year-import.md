# Importing a year from text

Topo can build a whole year from plain text: on the year list choose **Import year**, paste the text (or load a `.txt` file), check the preview, then **Create year**. **Export year text** (top right of a year) writes the same format, so a year can go out to a chat, be changed, and come back in as a new year.

## The format

```
# 2026-27
First Monday: 2026-08-31
Last day: 2027-06-24
Break: 2026-12-21 · Winter break
Break: 2026-12-28 · Winter break

## Week notes
wk 2: Sep 7 Labour Day

## Themes
Sense of Belonging · wk 1–6

## Social Studies
U1 State Building · wk 1–15
  outcomes: SS7.TP1.1, SS7.TP1.2
  note: Anchor assessment: Canada mapping
  sub: Confederation story
  - wk 2: Confederation conferences and the BNA Act
  - Timeline task

## Math 7
Ratios · wk 1–8
C25K statistics · wk 11–13 · with: PE · pinned

## Events
Bikepacking camp · wk 5 · capstone · Sep 29–Oct 2
Mobile Days · wk 9–10 · trip
```

Rules:

- **wk N counts teaching weeks.** Break weeks are not numbered, exactly as on a master schedule. `wk 16` is the 16th week with classes.
- `Break:` takes the Monday (or any date) of a calendar week with no classes. List each break week separately.
- `## <class name>` starts a class. Use the class names Topo uses (Math 7, Math 8, Science, Social Studies, Language Arts, PE, Wellness, Peaks / Outdoor Ed, Career Ed). Any other name becomes a new class.
- A unit line is `Name · wk A–B`. Add `· with: Other class` for an integrated unit and `· pinned` for one that must not move.
- Lines under a unit: `outcomes:`, `note:`, `sub:` (sub-heading), `prompt:`, `link: label | https://…`, and lessons as `- wk N: title` (or `- title` for an unscheduled lesson).
- An event line is `Name · wk A[–B] · type · dates`. Type is one of `capstone`, `trip`, `non-instructional`, `school`.
- `Themes` replaces the default R2 themes for that year.
- Lines starting `//` are ignored. Anything Topo cannot read is listed in the preview before you create the year.

## Prompt for turning a master schedule into this format

> I need my master schedule turned into a text file for a planning tool called Topo. I will paste (or attach) the schedule after this message.
>
> Write it in exactly this format and give it to me in a single code block:
>
> ```
> # 2026-27
> First Monday: YYYY-MM-DD
> Last day: YYYY-MM-DD
> Break: YYYY-MM-DD · note
>
> ## Week notes
> wk N: note
>
> ## Themes
> Theme name · wk A–B
>
> ## Class name
> Unit name · wk A–B
>   outcomes: CODE, CODE
>   note: text
>   - wk N: lesson or concept for that week
>
> ## Events
> Event name · wk A–B · capstone|trip|non-instructional|school · dates as written
> ```
>
> Rules:
> - "wk N" counts teaching weeks only. Do not number break weeks. Use the schedule's own week numbers if it has them.
> - First Monday is the Monday of the first school week, even if classes start on the Tuesday. Last day is the last day of school.
> - Write one `Break:` line for every calendar week with no classes at all, using that week's Monday.
> - Put single days off (holidays, non-instructional days) under Week notes, not as breaks.
> - Class names must be exactly one of: [list your class names]. If a column covers two classes (for example "Ratios (7) · Number (8)"), split it into separate classes.
> - A unit is a run of consecutive weeks with the same topic. Do not create a unit for weeks marked as no class, trip weeks, or blanks.
> - Put each week's concepts, projects and labs as lessons under the unit that is running that week, with that week's number. Skip a lesson that repeats the week before.
> - Add outcome codes only where the schedule gives them. Do not invent codes.
> - Trips and capstones go under Events with the dates as written.
> - Copy wording as written. Do not add commentary outside the code block format.
