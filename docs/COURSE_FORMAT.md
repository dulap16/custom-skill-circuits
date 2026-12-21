# Course format

One course = one file: `courses/<course-id>.yaml`. The app picks up every file in
that folder; nothing else needs registering. `npm run validate` checks the rules
below and fails on errors.

```yaml
id: real-time-systems            # kebab-case, must equal the file name
title: Real-Time Systems
description: One line shown on the course card.
goal: What you can do when every node is green.

modules:                         # optional colour groups shown in the legend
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
        kind: read               # read | watch | exercise | practice | build | reflect | quiz
        minutes: 40
        url: https://...         # optional
      - label: Learn the bound   # optional heading for the choice
        anyOf:                   # done when ANY ONE option is checked
          - { id: video, text: "Watch ...", kind: watch, minutes: 20 }
          - { id: paper, text: "Read ...", kind: read, minutes: 45 }
```

## Semantics

- A **node is complete** when every item in `tasks` is done. A plain task is done
  when checked; an `anyOf` group is done when at least one of its options is checked.
- A **node unlocks** when every node in `requires` is complete (topological order).
  Nodes with no `requires` are available from the start.
- Status shown in the graph: locked (grey), available (blue glow), in progress
  (amber), completed (green). Edges turn green once their source is complete.
- Progress is stored in the browser per course as `"<node-id>/<task-id>"` keys.
  That is why ids must stay stable: renaming an id silently un-checks it. Changing
  `text`, `minutes`, `url`, order, or adding new tasks is always safe. Adding a task
  to a completed node makes it incomplete again (intended: there is new work).

## Hard rules (validator errors)

- ids are kebab-case; course id equals the file name.
- node ids unique; task ids unique within their node.
- every `requires` points at an existing node; no cycles; at least one start node.
- every node has at least one task; every `anyOf` has at least two options.
- `kind` and `type` come from the lists above; `minutes` is a positive number.

## Soft rules (validator warnings)

- every task has `kind` and `minutes`; every node has a `why` (1–2 sentences, under 300 chars).
- node fields other than id, title, type, module, requires, why and tasks are ignored
  and not shown (e.g. `notes`, `summary`): put that content in `why` or a task.
- node titles under 48 characters; task text under 140 characters.
- at most 7 items per node.
