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
