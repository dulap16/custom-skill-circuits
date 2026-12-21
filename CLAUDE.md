# Custom Skill Circuits

A personal web app in the style of TU Delft's Skill Circuits: each course is a
graph of nodes, each node a checklist of tasks (some with "do one of these"
alternatives). A node unlocks when all the nodes it requires are complete.

## Layout

- `courses/*.yaml`: the courses. **This is where almost all AI work happens.**
- `docs/STYLE_GUIDE.md`: how a course must read. **Read it in full before
  creating or editing any course.**
- `docs/COURSE_FORMAT.md`: the YAML format and its rules.
- `src/model.ts`: parsing, validation, unlock logic (shared with the validator).
- `src/`: React + React Flow UI. Progress is in the browser's localStorage.
- `scripts/validate.ts`: `npm run validate` checks every course.

## Creating or changing a course

1. Read `docs/STYLE_GUIDE.md` and `docs/COURSE_FORMAT.md`, and look at one
   existing course in `courses/` as a reference for tone and granularity.
2. If the goal, current level or resources are unclear, ask the owner the short
   questions in the style guide. Otherwise build straight away.
3. Write `courses/<id>.yaml`.
4. Run `npm run validate` and fix every error. Fix warnings unless there's a
   reason not to.
5. Never rename an existing node id or task id: that erases the owner's progress
   for it. Change titles and text freely.
6. When the owner gives feedback about style (not just about one course's
   content), add a dated line under "Lessons learned" in `docs/STYLE_GUIDE.md`
   so every future course follows it.

The `/new-course` skill walks through this.

## Commands

- `npm run dev`: app at http://localhost:5173 (hot-reloads when a course changes)
- `npm run validate`: check courses
- `npm run build`: validate, typecheck, build to `dist/`
