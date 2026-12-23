---
name: new-course
description: Create or extend a skill circuit course from a natural-language description of what the owner wants to learn. Use when the owner says they want to learn a subject, prepare for something, or add/change nodes in a course.
---

# New course

The owner describes what they want to learn: $ARGUMENTS

1. Read `docs/STYLE_GUIDE.md` (all of it, including "Lessons learned") and
   `docs/COURSE_FORMAT.md`. Skim one existing file in `courses/` for tone.
2. Check whether a course for this already exists in `courses/`. If so, extend
   it instead of making a new one, keeping every existing id.
3. If you don't know the goal/deadline, what they already know, or which
   resources they have, ask those (at most three short questions) and stop.
4. Find the resources first: search the web for explanations, exercises, old exam
   questions and good stories for each module, and open what you want to link
   (see "Links" in the style guide).
5. Plan the graph: modules, then nodes with their direct prerequisites,
   ending in a checkpoint or project, plus the optional extras. Show the owner the plan as a compact list
   (module → node titles) only if the course is over ~25 nodes; otherwise write it.
6. Write `courses/<id>.yaml` following the style guide exactly.
   Every task that uses a book gets `book` and `sections`. Look up each new book (title,
   author, edition, table of contents, legal free PDF) and add it to `books.yaml`; see
   "Books" in the style guide. For one without a free PDF, tell the owner: the app's home
   page now asks for theirs.
7. Run `npm run validate` and fix all errors and warnings.
8. Reply with: the number of nodes and modules, the start nodes, total estimated
   hours (required and optional), and anything you were unsure about (e.g. a resource you couldn't verify).
