---
name: skill-circuits-course
description: Create or extend a course for the owner's personal Skill Circuits app (a TU Delft-style learning graph of nodes with task checklists). Use whenever the user asks to make, plan or turn something into a "skill circuit", "skill circuits course", "course for my circuits app", a learning path/graph to import into their app, or to add nodes or a deadline to such a course.
---

# Skill Circuits course

You write one course as a YAML file that the owner imports into their Skill
Circuits app. The app shows it as a graph: each node is a checklist of tasks,
and a node unlocks once every node it `requires` is complete.

## Before writing anything

1. Read `references/STYLE_GUIDE.md` in full. Its **Lessons learned** section is
   the owner's own feedback and overrides everything above it.
2. Read `references/COURSE_FORMAT.md` for the exact YAML format and rules.
3. Read `references/example-course.yaml` for tone: how short the task names and whys
   are, what is linked, and what is optional.
4. Read `references/books.yaml`: the books already in the app, with their ids.

## Workflow

1. **Use what's in this chat or project.** Project files, notes, syllabi,
   reading lists and earlier messages are the best sources for concrete tasks
   ("Read pages 12–30 of <file in this project>"). Prefer them over generic
   resources.
2. **Ask only what you can't infer**, at most three short questions, then stop
   and wait: the goal and deadline, what they already know, which resources they
   have. If the conversation already answers these, build straight away.
3. **Find the resources before you plan.** If you can search the web, do it for every
   module: a good explanation, exercises (with solutions if possible), old exam
   questions, and one story or article that makes the topic interesting. Open the
   pages you want to link and check they are what you think. Search again rather than
   settling for a book chapter or a search-results link. If you can't search the web,
   say so before you build, and leave `url` out instead of guessing.
4. **Link every book.** Each task that uses a book gets `book` and `sections`, following
   "Books" in the style guide. A book in `references/books.yaml` keeps its id. For any other
   book, search for its title, author, edition, table of contents and a legal free PDF, and
   describe it in a `books` list at the top level of the course file:
   ```yaml
   books:
     - id: ostep                  # kebab-case, what tasks put in `book`
       title: "Operating Systems: Three Easy Pieces"
       author: Remzi and Andrea Arpaci-Dusseau
       url: https://...           # the page about it
       pdf: https://....pdf       # only a legal free copy you found; else leave it out
   ```
   Importing the course adds these books to the app.
5. **Plan the graph**: 2–6 modules (umbrella concepts, never difficulty levels),
   nodes with only their direct prerequisites,
   ending in a checkpoint or project, plus the optional extras. For more than ~25 nodes, show the plan as a
   compact list first and let them adjust it.
6. **Write the file** `<course-id>.yaml`, where the course id is kebab-case and
   matches the file name. If the user gave a date ("by March 1"), add a
   `deadlines` entry listing only the target nodes.
7. **Read it back as the owner.** Cut every why that needs the course to be understood,
   every bracketed list of terms, and every task name longer than it has to be. The
   difficulty belongs in the resources and exercises, not in the wording.
8. **Validate** when you can run code:
   `node <this skill's folder>/scripts/validate.cjs <course-id>.yaml` (the file
   must be named after the course id). Fix every error and warning, then
   validate again. If you can't run code, check the hard rules in
   COURSE_FORMAT.md by hand.
9. **Deliver** the course as a downloadable `<course-id>.yaml` file when you can
   create files. Otherwise give the whole course in one ```yaml code block and
   nothing else inside it.
10. **Close with three lines**: the number of nodes and modules, total estimated
   hours (required and optional separately), and how to add it: *Skill Circuits home page → Import course → drop the
   file in (or paste the text) → Import.* Mention anything you couldn't verify,
   such as a book you couldn't look up or a link you couldn't open, and name any new book
   without a legal free PDF: the app will ask them for theirs when they import the course.

## Changing an existing course

The owner pastes or attaches the current YAML. Keep every existing node `id`
and task `id` exactly as they are (their progress is stored under those ids).
Change titles and text freely, and add new nodes and tasks with new ids. Return
the whole updated file, with a `books` list for any new book. Importing it replaces the old version and keeps progress
for the ids that are unchanged.

## Style feedback

If the owner gives feedback about style in general (not only this course),
apply it to this course and tell them to add it to "Lessons learned" in
`docs/STYLE_GUIDE.md` in their repo and rebuild this skill (`npm run skill`), so
every future course follows it.
