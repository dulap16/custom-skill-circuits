# Custom Skill Circuits

Your own TU Delft-style Skill Circuits: courses are graphs of nodes, each node a
checklist (with "do one of these" alternatives), and a node lights up once
everything it requires is complete. Courses are YAML files that an AI writes from
plain-language descriptions, following a shared style guide.

```bash
npm start
```

That installs what's needed (first run, or after a `git pull`), starts the app and opens
it in your browser. Leave it running while you study; Ctrl+C or closing the window stops it.
On a Mac you can instead double-click **Skill Circuits.command** in Finder (drag it to the
Dock to keep it handy). `npm run dev` still works too.

- Make a course: in Claude Code, say what you want to learn, or run `/new-course <what you want to learn>`.
  From the Claude app, see [below](#courses-from-the-claude-app).
- How courses should read: `docs/STYLE_GUIDE.md` (add your feedback under "Lessons learned").
- File format: `docs/COURSE_FORMAT.md`.
- **Explain tasks**: some tasks ask you to explain why something is true. Ticking one opens a blank
  page; write it from memory, click **Challenge me**, and Claude questions the weakest step until it
  holds. It uses the Claude Code on this computer (you need to be logged in, and it counts towards
  your usage). Explanations are saved in `explanations/`; commit them along with `progress.json`.
- **Optional extras**: side stories, more practice and hard problems, tagged "Optional" in the graph
  or listed under "Going further" in a node. They never lock anything, count as progress or get planned.
- **Edit mode**: on a course page click Edit to change nodes, tasks and "do one of these" choices,
  drag between the dots to add a prerequisite, click an arrow and press Delete to remove one. Save
  writes the YAML file. Needs `npm run dev`.
- **Delete a course**: open it, click Edit, then **Delete course** at the bottom of the right panel.
  The file moves to `deleted-courses/`; move it back into `courses/` to undo. Its checked tasks are
  kept, so they return if you restore or re-import it.
- **Modules**: each course is split into a few umbrella concepts, drawn as labelled areas in the
  graph. The strip above the graph shows each module's progress; click one (or its label in the
  graph) to zoom to it, click again to see everything.
- **Deadlines**: on a course page click Deadlines, pick the nodes and a date. Focus dims everything
  outside that deadline; each node shows the day it's planned for.
- **Plan** (home page → Plan): all deadlines with when you'd finish at your current hours, what to do each day, a calendar
  (click a day to change your time or take it off) and your weekly study time (`schedule.yaml`).
  The home page shows today's tasks.
- **Books** (home page → Books): every book your courses use. Open one to see its tasks chapter by
  chapter, and which chapters no task needs. Drop its PDF on the page and tasks open it at the right
  section, in a reader with the contents, search and that chapter's tasks beside it. Free books have
  a download button. If a book has no free PDF, the home page, the Books page and Import course
  ask you for it, with a button to add it (or hide the reminder). PDFs stay in `books/` on this computer and are never committed, so back them
  up yourself. In a course's Edit mode, **+ book** under a task links it to a chapter, and a task like
  "Read Buttazzo §4.5" links itself while you type.
- **Progress** (checked tasks) is saved in `progress.json` in this folder, so it's the same in
  every browser. Commit it now and then (`git add progress.json && git commit -m progress`) to
  back it up. The first time you start this version, whatever you'd checked in the browser
  is moved into it. If the app can't save (server stopped), a warning shows and your checks
  are kept in the browser until it's back.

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
   progress stays for every node and task id that didn't change. New books it uses are added to
   your Books page, with a download button when there's a legal free PDF.

When you add a line to "Lessons learned" in `docs/STYLE_GUIDE.md`, run `npm run skill`
again and re-upload the zip so the Claude app follows it too.
