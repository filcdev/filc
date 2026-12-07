# Generator — exact algorithm

The generator is a hybrid: a greedy constructor produces a feasible-ish timetable, a
genetic algorithm explores around it, and a local search polishes the best individual. The
GA is the exploration layer, not the only engine.

Everything here lives in `packages/timetable/src/generator/`. No I/O, no clock reads
except the injected `now()` and the abort signal.

## Entry point

```ts
export type GenerationMode = 'normal' | 'draft' | 'test';

export type GenerationSubset = {
  cohortIds?: readonly string[];
  teacherIds?: readonly string[];
  classroomIds?: readonly string[];
  subjectIds?: readonly string[];
};

export type GeneratorOptions = {
  mode: GenerationMode;
  subset: GenerationSubset;
  seed: number;
  /** Hard cap; the run may finish earlier by generations. */
  timeLimitMs: number;
  maxGenerations: number;
  populationSize?: number; // 60
  eliteCount?: number; // 4
  mutationRate?: number; // 0.02
  weights?: WeightTable;
  fixedPlacements?: readonly Placement[];
  now?: () => number; // default performance.now
  signal?: AbortSignal;
};

export type UnplacedReason = {
  requirementId: string;
  missing: number;
  reason:
    'no-slot' | 'teacher-busy' | 'class-busy' | 'room' | 'time-off' | 'block';
};

export type GenerationResult = {
  placements: PlannedPlacement[];
  violations: Violation[];
  fitness: FitnessSummary;
  placed: number;
  total: number;
  relaxedConstraintIds: string[];
  unplacedReasons: UnplacedReason[];
  trace: { generation: number; fitness: number }[];
  generations: number;
  elapsedMs: number;
  stoppedBy: 'generations' | 'time' | 'cancel';
  seed: number;
};
```

## Presets (server-side)

| Complexity | `maxGenerations` | `timeLimitMs` |
| ---------- | ---------------- | ------------- |
| `normal`   | 300              | 60 000        |
| `large`    | 1 500            | 300 000       |
| `max`      | 5 000            | 1 200 000     |

`test` uses `normal` generations with `timeLimitMs = 25 000` and a subset.

`stoppedBy` is part of the result because **determinism depends on it**: a run that stops
by generations is reproducible from `(model, options)`; a run stopped by the wall clock is
not. The determinism test pins `maxGenerations` and sets a huge time limit.

## Step 0 — split the work

```
requirements = model.requirements
  .filter(inSubset)                       // empty subset = all
fixed = fixedPlacements ?? []             // locked cards, plus cards of out-of-subset
                                          // requirements taken from the draft
```

`inSubset(r)` is true when the subset is empty, or when `r` intersects any selected
cohort/teacher/classroom/subject. A requirement is wholly in or out; a partial requirement
cannot be generated.

Cards in `fixed` are immutable: they occupy slots, count toward all constraints, and are
copied into the output.

In `draft` mode, `rules = inherentRules` (clashes, block, pin, room, unplaced, time-off).
In `normal` and `test`, `rules = inherentRules + enabledConstraints`.

## Step 1 — encode

```ts
type Gene = {
  day: number;
  period: number;
  room: string | null;
  placed: boolean;
};
type Genome = Gene[][]; // [requirementIndex][blockIndex]
```

- `blocksOf(r)` = `r.blockLengths`; one gene per entry.
- `period` is the index in `model.periods` (consecutive = `period + 1`).
- `day` is the index in `model.days`.
- `placed: false` = the block is not on the grid. `day/period/room` are ignored then.
- Total genes across the school: the number of blocks, roughly 1 200–1 800 for the school.

Decoding expands a gene of length `L` into `L` single-period `PlannedPlacement`s with
`key = `${requirementId}:${blockIndex}:${offset}``, `weekDefinitionId` =
`requirement.weekDefinitionId`, and the requirement's cohorts/groups/teachers.

## Step 2 — occupancy

```ts
type SlotKey = `${dayIndex}:${periodIndex}`;
type Occupancy = {
  teachers: Map<string, Set<SlotKey>>; // teacherId -> occupied slots
  cohorts: Map<string, Set<SlotKey>>;
  rooms: Map<string, Set<SlotKey>>;
  weeks: Map<SlotKey, number>; // bitmask 1=A, 2=B, 3=both
};
```

A slot is "busy for week W" when the stored mask contains W. Helper
`free(occ, kind, id, slot, mask)`.

## Step 3 — legal slots, cached

```ts
legalSlotsFor(model, requirement, occupancy): SlotCandidate[]
```

Enumerate `day × startPeriod × room` where:

1. the whole block fits inside the day and inside the class's education block
   (`earliest..latest` per the derived or explicit block);
2. no stacked course outside that range (period number, not index);
3. every teacher is free in every period of the block for the requirement's week mask;
4. every cohort is free (same division rule as `clash.cohort`);
5. every period passes the time-off of the class, the subject and each teacher (no
   `forbidden`; `maybe` allowed with a penalty);
6. the room is free and satisfies the requirement's room rules (allow-list, type,
   capacity); if the requirement needs no room, `room = null` is a candidate.

Candidates are scored locally:

```
localCost = 1000 * forbiddenMaybeCount
          + roomCost (0 a home room of the class or a room already used by this
                        requirement this week,
                      1 same building as the class's previous period,
                      2 otherwise)
          + 5 * windowsAdded(class)
          + 5 * windowsAdded(teacher)
          + 2 * buildingChange
```

`legalSlotsFor` is cached per requirement per generation and invalidated whenever that
requirement's genes change.

## Step 4 — greedy constructor

```
load(r) = sum(r.blockLengths)
teacherLoad(t) = sum over requirements containing t
order = requirements sorted by:
  1. max(blockLengths) descending
  2. legalSlotsFor(r).length ascending
  3. teacherLoad descending
  4. load descending
  5. id ascending
for r in order:
  for block in blocksOf(r):
    candidates = legalSlotsFor(r) minus slots already used by r
    if none -> gene.placed = false
    else     -> place at the candidate with the lowest localCost
  update occupancy and invalidate caches
```

The seed is capped at 20% of `timeLimitMs`. If it is cut off, the remaining genes are
unplaced and the GA repairs them.

## Step 5 — population

- Population size 60.
- `population[0]` = greedy genome.
- `population[1..]` = greedy with `mutationRate * 4` mutations, then repaired.

### Repair(genome)

Two passes over the requirements in a seeded shuffle:

```
for r in shuffle(requirements):
  for gene in genome[r]:
    if gene causes a hard violation (rules of the mode):
      best = null
      for candidate in legalSlotsFor(r):
        if candidate removes the violation: best = candidate; break
      if best -> move gene; update occupancy
      else    -> gene.placed = false
  invalidate caches for r
```

Repair is also the post-crossover step.

## Step 6 — GA loop

```
best = null
mutationRate = options.mutationRate
stagnant = 0
for generation in 1..maxGenerations:
  if now() - t0 > timeLimitMs: stoppedBy = 'time'; break
  if signal.aborted: stoppedBy = 'cancel'; break

  evaluated = population.map(decode -> evaluate(mode.rules) -> score)
  sort by (hardViolations, softScore, total)
  if best is null or evaluated[0].total < best.total: best = evaluated[0]; stagnant = 0
  else stagnant++

  if generation % 25 == 0: best = localSearch(best, budget = 2000 moves)
  if generation % 10 == 0: trace.push({ generation, fitness: best.total })

  next = evaluated[0..eliteCount]
  while next.length < populationSize:
    a = tournament(evaluated, 3)
    b = tournament(evaluated, 3)
    child = crossover(a.genome, b.genome)   // per requirement, one parent
    child = mutate(child, mutationRate)
    child = repair(child)
    next.push(child)
  population = next
  if stagnant >= 20: mutationRate = min(0.2, mutationRate * 1.5); stagnant = 0
```

`stoppedBy = 'generations'` when the loop completes.

### Mutations (one per selected gene, uniformly)

| Mutation | Behaviour                                                                   |
| -------- | --------------------------------------------------------------------------- |
| move     | sample up to 40 random `(day, startPeriod)`; take the first legal candidate |
| swap     | exchange slots and rooms with another gene of the same requirement          |
| room     | re-roll the room from `legalSlotsFor` at the same slot                      |
| toggle   | flip `placed`                                                               |
| shift    | move the block one period earlier or later if legal                         |

Mutation rate is per gene.

### Local search

```
moves = 0
while moves < limit and now() < deadline:
  v = pick a random hard violation from the best individual
  if none: break
  gene = the gene of one of v.placementIds
  bestMove = null
  for candidate in legalSlotsFor(gene.requirement)   (cap 200):
    delta = scoreAfterMove - scoreBefore
    if delta < bestDelta: bestMove = candidate
  if no improving move: break
  apply; moves++
```

## Step 7 — result

- Decode the best genome, append `fixed` placements.
- Evaluate with `rules`; `violations` is the final list.
- `placed` = cards from placed genes; `total` = all cards the requirements ask for.
- `relaxedConstraintIds` = ids of relaxable constraints with at least one violation in the
  result.
- `unplacedReasons`: per requirement with `missing > 0`, explain why by re-running
  `legalSlotsFor` at the end:

```
no candidates                       -> 'no-slot'
all candidates lose to teacher busy -> 'teacher-busy'
... class busy -> 'class-busy'
... room rules  -> 'room'
... time-off    -> 'time-off'
... block       -> 'block'
```

- `trace` is capped at 200 points (keep every 10th generation, thin older points).

## Subset semantics (`test` mode)

- Generate only the in-subset requirements.
- Out-of-subset cards are `fixed`, so a class/teacher in the subset still sees its other
  lessons and the result respects them.
- `total` and `placed` count only the in-subset cards.
- `timeLimitMs = 25 000`, `maxGenerations = 300`.

The UI's Test button calls this synchronously with the selected entities; a failure lists
the requirements it could not place with their reasons.

## Draft mode

Only inherent rules. Configured constraints are ignored but **reported**: `violations`
includes them? No — draft mode omits them entirely, and `relaxedConstraintIds` is empty.
The dialog labels it "Vázlat — a kapcsolatok figyelmen kívül hagyásával".

## Failure and cancellation

- Requirements empty → empty result, `stoppedBy: 'generations'`.
- Every requirement unplaced → result with `unplaced` violations and reasons; the run is
  still `done`.
- Cancel → return the best so far, `stoppedBy: 'cancel'`; the server stores it and marks the
  run `cancelled`, and the UI discards the preview.
- The server marks a `running` row `failed` on boot with `error = 'restarted'`.

## Determinism

- One `mulberry32(seed)` instance per run.
- No `Math.random`, `Date.now`, `new Date`, `performance.now` (only the injected `now`).
- Same `(model, options)`, same `maxGenerations`, no abort, and a time limit that does not
  fire → deep-equal result.
- Test: run twice in one process and once in a fresh `bun` subprocess; compare JSON.

## Performance contract

On the full-week fixture (≈2 200 cards, ≈800 requirements), on a modern laptop:

| Preset | Generations | Wall clock | Hard | Unplaced |
| ------ | ----------- | ---------- | ---- | -------- |
| normal | 300         | ≤ 60 s     | 0    | 0        |
| large  | 1 500       | ≤ 300 s    | 0    | 0        |
| max    | 5 000       | ≤ 1 200 s  | 0    | 0        |

The CI gate uses `TIMETABLE_BENCH_MS=15000` for gate 2, and gate 1 is the seeded
normal-preset run (60 s budget, zero hard). The scratch gate is zero hard and zero
unplaced. If the scratch gate cannot hold 15 s on CI, the budget moves, not the assertion.

## Retention

A finished run keeps its `result` (1–2 MB) so it can be applied. The module's cron job
deletes runs older than 30 days, keeping the newest `done` run per timetable. A
`failed`/`cancelled` run older than 7 days is deleted regardless. This keeps the table
bounded without a manual step.

## What is not in the generator

- No backtracking search. If a future run needs aSc's exact "try, undo, try another" feel,
  it is a separate engine behind the same `GenerationResult`.
- No student-level assignment, no seminar picks, no multi-week > A/B.
- No cloud/parallel workers. One run at a time per process; the server lock enforces it.
