# Custom Skill Circuits

Your own TU Delft-style Skill Circuits: courses are graphs of nodes, each node a
checklist (with "do one of these" alternatives), and a node lights up once
everything it requires is complete. Courses are YAML files that an AI writes from
plain-language descriptions, following a shared style guide.

```bash
npm install
npm run dev
```

- Make a course: in Claude Code, say what you want to learn, or run `/new-course <what you want to learn>`.
  From the Claude app, see [below](#courses-from-the-claude-app).
- How courses should read: `docs/STYLE_GUIDE.md` (add your feedback under "Lessons learned").
- File format: `docs/COURSE_FORMAT.md`.
- **Edit mode**: on a course page click Edit to change nodes, tasks and "do one of these" choices,
  drag between the dots to add a prerequisite, click an arrow and press Delete to remove one. Save
  writes the YAML file. Needs `npm run dev`.
- **Deadlines**: on a course page click Deadlines, pick the nodes and a date. Focus dims everything
  outside that deadline; each node shows the day it's planned for.
- **Plan** (home page → Plan): all deadlines with on-track/late status, what to do each day, a calendar
  (click a day to change your time or take it off) and your weekly study time (`schedule.yaml`).
  The home page shows today's tasks.
- Progress is saved in your browser; use Export/Import on the home page to back it up or move it.

![course view](docs/screenshots/course.png)

## Courses from the Claude app

Any chat or project in the Claude app (claude.ai, desktop or phone) can write a course
for you, using the same style guide.

1. Build the skill once: `npm run skill` makes `skill-dist/skill-circuits-course.zip`.
2. In the Claude app: Settings → Capabilities → Skills → upload that zip. Code execution
   and file creation must be on.
3. In any chat or project, ask for it: *"Make a skill circuits course from this project
   so I know X by March 1."* Claude reads the style guide, uses the project's files as
   sources, checks the course with the bundled validator and gives you `<id>.yaml`.
4. In the app's home page click **Import course** (or drop the file onto the page), paste
   the reply or choose the file, then Import. A course with the same id is replaced;
   progress stays for every node and task id that didn't change.

When you add a line to "Lessons learned" in `docs/STYLE_GUIDE.md`, run `npm run skill`
again and re-upload the zip so the Claude app follows it too.
