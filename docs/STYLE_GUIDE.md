# Skill Circuit style guide

Every course in this repo must read like a TU Delft Skill Circuit: a map of small,
direct steps where each node tells you exactly what to do and when you're done.
**Read this whole file before writing or changing a course.** The "Lessons learned"
section at the bottom is the owner's own feedback and overrides anything above it.

## The feel

- **Direct.** Tasks are instructions, not descriptions. "Read §4.3 of Buttazzo",
  not "It may be useful to look into rate monotonic scheduling".
- **Concrete.** Every task names a specific resource and a specific slice of it:
  chapter/section, video and timestamps, exercise numbers, a URL. If you can't name
  the exact source, say what to search for and where ("Find and read the 2-page
  summary of X on Wikipedia"), never "learn about X".
- **Small.** A node is one idea or one practice block: 30–120 minutes in total.
  If it takes longer, split it into a chain.
- **Checkable.** You must be able to tell, honestly, whether a task is done.
  "Understand X" is not a task. "Explain X out loud in 2 minutes without notes"
  or "Solve exercises 4.1–4.3" is.
- **Problem first.** A concept node opens with a small problem that the idea solves,
  tried before any reading. The reading then answers a question you already have.
- **Explain the big ideas to a sceptic.** An idea counts as understood when you can build it up
  from simpler things in your own words and defend it, not when you've read it.
- **Learn, then do.** Concept nodes are followed by practice. Reading without
  exercises is the most common failure: every 2–3 concept nodes should feed an
  exercise node.

## Node rules

- **Title**: the concept or skill as a short noun phrase. "Priority inversion",
  "Response-time analysis", "Exercises: fixed-priority scheduling". No
  "Introduction to", no question marks, under 48 characters.
- **Why**: 1–2 sentences on why this node is worth doing: where the idea shows
  up, what it lets you do, or what goes wrong without it. Concrete, not "this is
  an important concept". This and the tasks are all the node page shows, so a
  must-know pitfall goes here too.
- **Type**:
  - `concept`: take in one idea (try a problem, read/watch, then check or explain it).
  - `exercise`: hands-on problems that use the preceding concepts.
  - `project`: a build or larger deliverable, may take several sessions.
  - `checkpoint`: a self-test across a whole module; usually the last node of a
    module and the prerequisite for the next module.
- **Tasks**: 2–5 items is typical, never more than 7. Order them in the order you'd
  do them: try → take in → check or explain → apply.
- **Alternatives**: when the same material exists in two forms (lecture video vs.
  book chapter, paper vs. blog summary), put them in one `anyOf` with a label like
  "Learn the idea". Don't use `anyOf` for things that are both needed.
- **Every concept node starts with a problem**: an `exercise` task of 5–10
  minutes, starting with "Before reading:". It must be possible to attempt with only
  the prerequisites, and hard to finish without the new idea ("Invent a priority rule
  for these two tasks, then try to break it"). Failing at it is fine. Don't name the
  answer in it.
- **Only the important theoretical concepts get an `explain` task**: the few results
  the rest of the course rests on, where there is a real argument to rebuild (why a
  test is exact, why an algorithm is optimal). Usually 4–6 in a whole course, never
  more than half of the concept nodes. It comes after the reading and any warm-up exercise,
  before larger exercises or builds. When a node already has a check that asks for the
  explanation, turn that check into the explain task (same id) instead of adding one.
  See below.
- **Every other concept node ends with a short check**: a `quiz`, `reflect` or small
  `exercise` ("Without notes, write down the three conditions for ... and check
  against §2.1"). That covers vocabulary, notation, comparisons, and variations on an
  idea that already has an explain task.

## Explain tasks

The owner writes the explanation from a blank page in the app, and Claude, as a
sceptic, questions its weakest step until it holds.

- **Text**: ask why something is true or why it's built that way, never what it is.
  "Explain why the response-time equation has R on both sides", not "Explain
  response-time analysis". Allow 15–20 minutes.
- **Points**: 3–5 `points` saying what a full explanation must contain. The sceptic
  checks against them, and the owner sees them only once the task is done. Write
  each as a reason ("X, because Y"), not a topic ("the critical instant"). Include
  the assumption the idea rests on and the mistake people usually make.
- Check that every point is correct: a wrong one makes the sceptic argue for it.

## Task rules

- Starts with a verb (or "Before reading:" and then a verb): Read, Watch, Solve, Implement, Write, Explain, Draw, Compare.
- One line. Put the exact reference in the text; put the link in `url`.
- A task that uses a book also gets `book` and `sections`, so it opens the book there and
  counts on that book's page. Still name the book and section in the text.
- Always give `kind` and an honest `minutes` estimate (reading technical text is
  ~10 pages/hour; videos at 1× length plus pauses). The daily plan is built from
  these numbers, so optimistic estimates make every deadline look easier than it is.
- Prefer resources the owner already has (course books, lecture recordings) and
  free, stable ones (official docs, classic papers, well-known lecture series).
  Never invent a URL. If you're not sure a link exists, leave `url` out and make the
  text precise enough to find it.

## Graph rules

- One or a few start nodes, flowing towards a final checkpoint or project.
- `requires` lists only **direct** prerequisites. If C needs B and B needs A, C
  requires only B.
- Keep the graph wide where topics are independent, so there's always more than
  one node available to pick from.
- Group nodes into 2–6 **modules**: the big umbrella concepts of the subject
  ("Fixed-priority scheduling", "Shared resources"), not difficulty levels ("Basics",
  "Advanced"). The app draws each module as a labelled area with its progress, and
  the strip above the graph jumps to it, so a module should read like a chapter title.
- Every node belongs to a module, except at most a final checkpoint or project that
  spans all of them.
- Keep a module's nodes connected to each other where the topic allows, so its area
  stays compact. The edges are still the structure: a node in one module may
  require a node in another.
- A course is typically 10–40 nodes. Bigger goals become several courses.

## Before writing a course, ask the owner (briefly)

1. What's the goal and deadline? (sets depth and size)
2. What do you already know? (sets start nodes; don't make nodes for known things)
3. Which resources do you have or prefer? (course book, lectures, papers, docs)

If the owner already answered these, don't ask again; just build.

## Lessons learned

The owner refines the style by trial and error. When they give feedback on a
course ("too much reading", "tasks too vague", "I like X"), add it here as a dated
one-line rule, and apply it to the course at hand. The Claude app skill carries
its own copy of this file: after changing it, run `npm run skill` and upload the
new zip again.

- 2026-12-21: The node page is a short "why" plus the tasks, nothing else. No
  separate notes, no prerequisite/unlock lists; the graph already shows those.
- 2026-12-22: Understanding means it clicks: built bottom-up and explained intuitively.
  Concept nodes open with a problem before the reading.
- 2026-12-22: `explain` tasks only for the important theoretical concepts, not every
  node; they add up to a lot of time.
- 2026-12-21: Modules group nodes by umbrella concept, like TU Delft's Skill
  Circuits, never by difficulty (no "Basics / Intermediate / Advanced").
