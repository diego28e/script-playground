# Lesson levels

A course whose lessons say who they're for (the interview challenges course, for example) gets a level filter on its
page: **All · Junior · Mid · Senior**, each with its number of lessons. Other courses look exactly as before.

## Where a level comes from

The importer (`scripts/import-course.ts`) reads it from the lesson's header, the line before its first `##` heading:

```markdown
**Difficulty:** Medium–Hard · **Target level:** Mid-Senior / Senior · **Topics:** Promises, concurrency
```

- `targetLevel` keeps the wording after `**Target level:**` ("Mid-Senior / Senior"), and `difficulty` the wording after
  `**Difficulty:**` ("Medium–Hard"). The expanded lesson row shows both as written.
- `levels` is what the filter uses: the wording turned into `junior`, `mid` and `senior` (`levelsOf` in
  `lib/lesson-level.ts`). Each word counts, so a lesson shows under every level it names:

| Target level | Levels |
|---|---|
| Junior, Junior+ | junior |
| Junior+ / Mid-Level | junior, mid |
| Mid, Mid-Level, Intermediate | mid |
| Mid / Mid-Senior, Mid-Senior / Senior | mid, senior |
| Senior, Senior / Advanced TypeScript | senior |

- A lesson without the line, or a notebook or video lesson, has no level. It's hidden while a level is chosen.
- A wording with none of these words ("Staff", say) gets no level, and the dry run lists it: `a "Target level" with no
  junior, mid or senior in it: …`.
- The dry run prints the counts the filter will show: `levels (the course page's filter): junior 5, mid 13, senior 21`.

## The page

- The filter appears only when at least one lesson has a level, and offers only the levels the course has.
- Choosing a level hides the other lessons, and any module left empty. A line under the filter says how many of the
  course's lessons are shown.
- The choice is kept in the address, `/courses/<course>?level=mid`, so a filtered page can be bookmarked or shared.
  Changing it doesn't reload the page. An unknown `?level=` shows every lesson.
- Each lesson row shows its levels as small badges on wider screens.
- The course's totals, progress and **Continue** button still count every lesson: the filter only changes what's
  listed.

## Changing levels

Edit the lesson's header line and import the course again. A re-import updates `levels`, `targetLevel` and
`difficulty` in place; progress and boards are untouched. Like any edit to a lesson's text, it also marks the lesson
changed in Admin → Practice (docs/practice.md, "When a lesson changes").

A course imported before this feature existed has no levels yet: import it again once the migration
`20261130120000_lesson_levels` is applied, and its lessons get them without any other change.
