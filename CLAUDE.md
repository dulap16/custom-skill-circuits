# Custom Skill Circuits

A personal web app in the style of TU Delft's Skill Circuits: each course is a
graph of nodes, each node a checklist of tasks (some with "do one of these"
alternatives). A node unlocks when all the nodes it requires are complete. Nodes and
tasks can be optional extras, which never lock or count.

## Layout

- `courses/*.yaml`: the courses, including their deadlines. **This is where almost
  all AI work happens.**
- `schedule.yaml`: minutes available per weekday and per-date exceptions; the
  daily plan is built from this and the deadlines.
- `books.yaml`: the books tasks refer to (`book` + `sections`). The PDFs are
  `books/<id>.pdf`: only on the owner's computer, gitignored. This repo is public, so never
  commit a PDF.
- `docs/STYLE_GUIDE.md`: how a course must read. **Read it in full before
  creating or editing any course.**
- `docs/COURSE_FORMAT.md`: the YAML format and its rules.
- `src/model.ts`: parsing, validation, unlock logic, YAML writer (shared with the validator).
- `src/planner.ts`: turns deadlines + availability + progress into a day-by-day plan.
- `scripts/devApi.ts`: dev-server endpoint the app uses to save those YAML files.
- `src/bookLinks.ts`: recognises books in task texts (Edit mode, import, validators) and
  merges the books an imported course brings.
- `src/MissingBooks.tsx`: asks the owner for PDFs that tasks need and nobody offers for free.
- `src/books.ts` (format, section lookup), `src/BooksPage.tsx`, `src/BookPage.tsx`,
  `src/ReaderPage.tsx` + `src/pdf.ts` (pdf.js, loaded only when needed),
  `scripts/booksApi.ts` (stores and downloads PDFs): books.
- `progress.json`: the owner's checked tasks (`"nodeId/taskId": ISO time` per
  course), written by the app through `scripts/devApi.ts`, mirrored in the browser's
  localStorage (`src/storage.ts`, `src/store.ts`). Don't edit it unless asked.
- `explanations/<course>/<node>--<task>.yaml`: what the owner wrote for `explain`
  tasks, and Claude's questions. Their own words: don't edit them, and don't write an
  explanation for them.
- `src/explain.ts` (file format and the sceptic's instructions), `src/ExplainPage.tsx`,
  `scripts/explainApi.ts` (runs `claude -p`): explain tasks.
- `src/`: React + React Flow UI.
- `scripts/start.mjs`: `npm start`; installs dependencies when the lockfile changed,
  then starts the dev server and opens the browser. `Skill Circuits.command` runs it
  from Finder.
- `scripts/validate.ts`: `npm run validate` checks every course.
- `claude-skill/SKILL.md`: the skill the owner uploads to the Claude app so any
  chat or project can write a course; `npm run skill` bundles it with the style
  guide, the format, an example course and a validator into
  `skill-dist/skill-circuits-course.zip`. They bring the result in with
  "Import course" on the home page (`src/ImportCourse.tsx`).

## Creating or changing a course

1. Read `docs/STYLE_GUIDE.md` and `docs/COURSE_FORMAT.md`, and look at one
   existing course in `courses/` as a reference for tone and granularity.
2. If the goal, current level or resources are unclear, ask the owner the short
   questions in the style guide. Otherwise build straight away.
3. Write `courses/<id>.yaml`.
   Every task that uses a book gets `book` and `sections`; look a new book up and add it
   to `books.yaml` ("Books" in the style guide).
4. Run `npm run validate` and fix every error. Fix warnings unless there's a
   reason not to.
5. Never rename an existing node id or task id: that erases the owner's progress
   for it. Change titles and text freely.
6. The owner also edits courses, deadlines and `schedule.yaml` in the app. Always
   re-read a file before changing it, and don't undo their edits unless asked.
7. When the owner gives feedback about style (not just about one course's
   content), add a dated line under "Lessons learned" in `docs/STYLE_GUIDE.md`
   so every future course follows it. Then tell the owner to run `npm run skill`
   and upload the new zip in the Claude app, since the skill has its own copy.

The `/new-course` skill walks through this.

## Deadlines

When the owner says "I want X done by <date>", add a `deadlines` entry to that
course (format in `docs/COURSE_FORMAT.md`) listing only the target nodes; the plan
includes their prerequisites. If they mention how much time they have, update
`schedule.yaml`. Then run `npm run validate`.

## Commands

- `npm start`: install if needed, start the app and open it (same server as `npm run dev`)
- `npm run dev`: app at http://localhost:5173 (hot-reloads when a course changes)
- `npm run validate`: check courses
- `npm run build`: validate, typecheck, build to `dist/`
- `npm run skill`: build the Claude app skill zip in `skill-dist/`
