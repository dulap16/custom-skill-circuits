# Skill Circuit style guide

Every course in this repo must read like a TU Delft Skill Circuit: a map of small,
direct steps where each node tells you exactly what to do and when you're done.
**Read this whole file before writing or changing a course.** The "Lessons learned"
section at the bottom is the owner's own feedback and overrides anything above it.

## The feel

- **Light.** The circuit is a friendly map, not the textbook. The depth lives in what
  it links to: the readings, exercises and explain tasks stay as technical as the
  subject needs, but the titles, whys and task lines are short and plain. A real one
  from TU Delft: "Closest Pair of Points: Read 5.4 · The closest pair (quiz) ·
  Snuggle in tight (exercise)".
- **Linked.** One click takes you to the thing itself: the video, the PDF, the
  exercise. In the TU Delft circuit we looked at, every task has a link except
  "Read 5.4" from the course book.
- **Concrete.** Every task leads to one specific thing. With a link, the link does
  that job and the text can be playful. Without one, the text must name the exact
  source: "Read Buttazzo §4.3". Never "learn about X".
- **More if you want it.** Optional stories, extra practice and hard problems for
  whoever wants to ace the course, clearly marked and never in the way.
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
  "Introduction to", no question marks (optional nodes may be playful), under 48 characters.
- **Why**: 1–2 short sentences you could say to a friend who hasn't taken the course:
  where the idea shows up, or what goes wrong without it. No formulas, symbols,
  register names, "Under the hood:" lists or ratings. "A harmless-looking lock kept
  rebooting a spacecraft on Mars. This is that bug.", not "Unbounded blocking under
  fixed-priority scheduling; see PIP/PCP".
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

## Optional extras

Put `optional: true` on a node, a task or a whole `anyOf`. Extras never lock anything,
don't count as progress and aren't planned for deadlines.

- **What**: a good story or article behind the idea, a talk, where it's used in the
  real world, extra exercises, old exam questions, one properly hard problem, a small
  build.
- **How many**: something optional in about every second or third concept node, plus
  1–3 optional nodes per course. One or two per node; a pile of extras is noise.
- **Optional task** for one thing that belongs to a node. **Optional node** for a side
  story ("Side story: Apollo 11's 1202 alarm"), a block of extra practice ("Some more
  practice?"), a recap of something you may already know ("Recap: recursion"), or a
  challenge.
- **Placement**: a recap goes before the node it helps (that node may `require` it; an
  optional node draws the arrow without locking). Everything else hangs off the side.
- Nothing needed later may be optional. If a later node relies on it, it's required.

## Links

- **Look first, then plan.** Search for resources before writing the nodes, and open
  each page to check it's the right thing. A great exercise set can shape a node.
- At least half of the things to read or watch have a `url`, and so does practice
  wherever good exercises exist online. Every module links to at least one set of
  exercises or old exam questions, with solutions if you can find them.
- **Link the thing itself**: the video, the PDF, the exercise page. Never a search
  results page (`youtube.com/results?...`) or a site's home page.
- Never invent or guess a URL. Only use one you opened or that came up in a search. If
  you can't find it, leave `url` out and name the exact source.
- Sources that tend to be good: university course pages (slides, exercises, old exams),
  official docs, the original paper, well-known lecture series, engineers' own
  write-ups of what went wrong.
- Mix them. Three book chapters in a row is a reading list, not a circuit.

## Books

- **Known book** (in `books.yaml`): use its id. The numbers follow the edition listed there.
- **New book**: look it up before using it. Find the exact title, author and edition, and
  the page about it, and describe it once under `books` (see COURSE_FORMAT).
- **Check the sections** against the book's own table of contents, for that edition. Give the
  narrowest ones the task needs: `"7.7"`, not `"7"`. If you can't open a table of contents,
  give only what you're sure of and tell the owner what to check.
- **Free PDF**: look on the author's or publisher's own page first, then for a legal open
  copy (an open-access edition, or a university page where the author put it). Check it's the
  same edition, then put the direct link in `pdf`. Never link a pirated copy or a random
  upload. No legal free copy: leave `pdf` out, and the owner adds their own.
- Without web access, don't guess any of this. Say which books you couldn't look up.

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

- **With a link**: a short, inviting name, about 3–10 words. "What really happened on
  Mars?", "Old exam problems from Chalmers". The icon already says whether it's a
  video, a read or an exercise. A little humour is welcome, but you should still be
  able to guess what's behind it.
- **Without a link**: start with a verb and name the source or the exact thing to do.
  "Read Buttazzo §4.5", "Break RM on purpose: find two tasks it misses but DM saves".
- One line, ideally under 80 characters. "Before reading:" problems may run longer,
  since they have to state the problem. No lists of terms in brackets.
- Every task that uses a book gets `book` and `sections`, so it opens the book there and
  counts on that book's page. See "Books" below.
- Always give `kind` and an honest `minutes` estimate (reading technical text is
  ~10 pages/hour; videos at 1× length plus pauses). The daily plan is built from
  these numbers, so optimistic estimates make every deadline look easier than it is.
- Prefer resources the owner already has (course books, lecture recordings) and
  free, stable ones (official docs, classic papers, well-known lecture series).
  See "Links" above.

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
- 2026-12-22: The circuit itself isn't technical; the resources behind it are. Short,
  light task names and plain whys, like TU Delft's.
- 2026-12-22: Link to real exercises, videos and articles, and add optional extras
  (interesting reads, more practice, hard problems) for acing the course.
- 2026-12-23: Whenever a task uses a book, look the book up and link it to the exact
  sections, so the task opens it there.
- 2026-12-21: Modules group nodes by umbrella concept, like TU Delft's Skill
  Circuits, never by difficulty (no "Basics / Intermediate / Advanced").
