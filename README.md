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
- Progress is saved in your browser; use Export/Import on the home page to back it up or move it.

![course view](docs/screenshots/course.png)
