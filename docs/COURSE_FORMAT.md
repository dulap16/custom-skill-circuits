# Course format

One course = one file: `courses/<course-id>.yaml`. The app picks up every file in
that folder; nothing else needs registering. `npm run validate` checks the rules
below and fails on errors.

```yaml
id: real-time-systems            # kebab-case, must equal the file name
title: Real-Time Systems
description: One line shown on the course card.
goal: What you can do when every node is green.

deadlines:                       # optional; "have these done by this date"
  - id: fixed-priority-done      # kebab-case, unique in the course
    title: Fixed-priority done
    date: 2027-01-08             # YYYY-MM-DD
    nodes: [exercises-fixed-priority]  # targets; their prerequisites are included automatically

modules:                         # umbrella concepts; each is drawn as a labelled area around its nodes
  - id: foundations
    title: Foundations
    color: "#6aa9ff"             # optional; a palette is used otherwise

nodes:
  - id: rate-monotonic           # kebab-case, unique in the course, NEVER renamed once used
    title: Rate monotonic scheduling
    type: concept                # concept | exercise | project | checkpoint (default concept)
    module: foundations          # optional, must be declared above
    requires: [periodic-tasks]   # ids of nodes that must be COMPLETE before this unlocks
    why: RM is the default in most RTOSes, and its bound is the quickest way to prove a set safe.
    tasks:
      - id: read                 # unique within this node, NEVER renamed once used
        text: Read Buttazzo §4.3 "Rate Monotonic Scheduling"
        kind: read               # read | watch | exercise | practice | build | reflect | explain | quiz
        minutes: 40
        url: https://...         # optional
        book: buttazzo           # optional: the book this task uses, an id from books.yaml
        sections: ["4.3"]        # where in it; always in quotes. The link opens at the first one
      - label: Learn the bound   # optional heading for the choice
        anyOf:                   # done when ANY ONE option is checked
          - { id: video, text: "Watch ...", kind: watch, minutes: 20 }
          - { id: paper, text: "Read ...", kind: read, minutes: 45 }
      - id: explain
        text: Explain why shortest period first is the best fixed order
        kind: explain            # opens a writing page where Claude questions the explanation
        minutes: 20
        points:                  # explain tasks only: what a full explanation must contain
          - A task's worst case is being released together with every higher-priority task, because ...
      - id: story
        text: What really happened on Mars?
        kind: read
        minutes: 15
        url: https://...
        optional: true           # extra; also allowed on a whole anyOf (not on one option)

  - id: more-practice
    title: Some more practice?
    optional: true               # the whole node is extra; its tasks need no optional of their own
    requires: [rate-monotonic]
    # why, tasks, ... as usual
```

## Semantics

- A **node is complete** when every item in `tasks` is done. A plain task is done
  when checked; an `anyOf` group is done when at least one of its options is checked.
- A **node unlocks** when every node in `requires` is complete (topological order).
  Nodes with no `requires` are available from the start.
- **Optional** tasks are shown under "Going further" and aren't needed to complete the
  node. **Optional** nodes get an "Optional" tag and never lock anything: a node that
  `requires` one shows the arrow, but only waits for whatever the optional node itself
  requires. Neither counts in the progress numbers.
- Status shown in the graph: locked (grey), available (blue glow), in progress
  (amber), completed (green). Edges turn green once their source is complete.
- Progress is stored in the browser per course as `"<node-id>/<task-id>"` keys.
  That is why ids must stay stable: renaming an id silently un-checks it. Changing
  `text`, `minutes`, `url`, order, or adding new tasks is always safe. Adding a task
  to a completed node makes it incomplete again (intended: there is new work).

## Explain tasks

- Ticking one opens its page. The owner writes from a blank page, then **Challenge me**
  has Claude ask one question at a time about the weakest step. It never gives the answer.
- `points` go to Claude as its checklist and are shown to the owner once the task is done.
- The text and the questions are saved in `explanations/<course>/<node>--<task>.yaml`.
  Like progress, they are found by id, so don't rename ids.
- Claude runs through the owner's own Claude Code (`claude -p`), with no tools. Without it,
  the page offers the same instructions to paste into any Claude chat.
- In a static build (`npm run build`) an explain task is an ordinary checkbox.

## Books

`books.yaml` (repo root) lists the books, shared by all courses:

```yaml
books:
  - id: buttazzo                 # kebab-case, what tasks put in `book`
    title: Hard Real-Time Computing Systems
    author: Giorgio Buttazzo     # optional
    edition: 3rd ed.             # optional, but section numbers depend on it
    aliases: [HRTCS]             # optional: other names tasks call it by
    url: https://...             # optional: where to get it
    pdf: https://....pdf         # optional: direct link, only if it's free to download
    pages:                       # optional: PDF page of a section its own contents don't list
      "4.6": 122
```

- `sections` holds chapter or section numbers as the book prints them: `"4"`, `"4.3"`,
  `"A.2"`. List each section the task needs. Leave it out for a task about the whole book.
- The PDF itself is `books/<id>.pdf`, added in the app and never committed. The app finds a
  section through the PDF's own table of contents, then `pages`, then the chapter around it.
- With the PDF there, the task opens it at that section and `url` is not used. Without it,
  the task opens its `url`, or the book's page if it has none.
- The Books page groups the tasks per chapter, so give `book` to every task that uses the
  book, exercises too.
- An id missing from `books.yaml` works, but shows up under its id until it's added.
- A course written outside this repo brings its new books along: a top-level `books` list in
  the course file, with the same fields. "Import course" moves them to `books.yaml` (the
  course format has no `books` itself). If the book is already there under another id, the
  tasks get that id. In this repo, write straight to `books.yaml`.
- The app also recognises a book in a task's text ("Read Buttazzo §4.5") and links it, while
  typing in Edit mode and on import. It knows titles, authors, names in brackets
  ("(RM0390)") and `aliases`. A title of one or two words, or an author, only counts next
  to a chapter or section number, and a task with a `url` only if its text names a chapter.

## Deadlines and the daily plan

- A deadline's **scope** is its target nodes plus everything they (transitively)
  require. List only the targets. Optional nodes and tasks are left out, unless you
  list the optional node itself as a target.
- `schedule.yaml` (repo root) says how many minutes you can study each weekday,
  plus per-date exceptions (`overrides: {"2026-12-24": 0}` = day off).
- The plan handles deadlines from all courses earliest-first with one shared daily
  budget, queues the unfinished tasks in prerequisite order, and fills each day up
  to its budget (a day may run 15 minutes over rather than leave a task half done;
  a task longer than a whole day is split into parts). An `anyOf` counts as its
  cheapest option; a task without `minutes` counts as 30.
- It is recomputed from current progress every time, so missed work rolls forward.
  Today's budget is reduced by the tasks you already checked off today (not by extras).

## Editing in the app

With `npm run dev`, the app's Edit mode, Deadlines panel, Plan page and Books pages save
straight into `courses/*.yaml`, `schedule.yaml` and `books.yaml` through the dev server (only
those files, and only if they validate). The app writes the canonical layout shown
above, so YAML comments in a course file are dropped on the first save from the app.

## Hard rules (validator errors)

- ids are kebab-case; course id equals the file name.
- node ids unique; task ids unique within their node.
- every `requires` points at an existing node; no cycles; at least one start node.
- every node has at least one task that isn't optional; at least one node isn't optional.
- every `anyOf` has at least two options.
- `kind` and `type` come from the lists above; `minutes` is a positive number.
- `sections` are quoted numbers like `"4.3"` (unquoted, YAML reads 4.10 as 4.1).
- deadline dates are YYYY-MM-DD and every deadline node exists.

## Soft rules (validator warnings)

- every `explain` task has `points`, and only those do.
- every `book` is in `books.yaml`, and `sections` only goes with a `book`.
- every task whose text names a known book has that `book`, and the sections it names.
- every task has `kind` and `minutes`; every node has a `why` (1–2 sentences, under 300 chars).
- node fields other than id, title, type, module, requires, why and tasks are ignored
  and not shown (e.g. `notes`, `summary`): put that content in `why` or a task.
- links go to the page itself, not to search results, and at least half of the things to
  read or watch have one (an `anyOf` counts once).
- node titles under 48 characters; task text under 140 characters.
- at most 7 items per node.
