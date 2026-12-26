# Task: make the complete proved interpreter fast

Read `desk/RULES.md` first: it comes before the repository's own `AGENTS.md`.

**The question: how fast can the proved evaluator run Julia's definition, if functions that cost much are replaced one at a time by proved Rattle code, while the theorem about the whole stays as it is?**

## Why

`docs/frontier/rfc02/one-evaluator/` is the first interpreter that is proved for everything our written definition of Julia covers: a small machine with eleven instructions runs the definition's own move as data. Of the first 195 test programs it tried, all came to an end that the definition has, and 161 did what Julia does. (Somebody else is checking this result while you begin.) But a move takes some 26 ms, and programs of a few thousand moves take minutes. At 1 ms a move we could run all 1,163 test programs under the theorem in an hour; at 50 µs it could stand beside the unproved evaluator (`evaluator/`, some 33 µs).

## What is known

- `desk/own/before/one/REPORT.md` and the folder's `README.md`. Read `src/lib.rt` (the machine), `machine/src/Core.antt` (its model), `terms/src/Term.antt` and `Sound.antt` (types, the relation `Rep`, the theorem), `prefix/` and `gen/Talk.antt` (the run with its contract `Report`).
- In program C171, a third of 23 million ticks in 47 moves are repeats in list indexing. Lists stand for everything: the stack, the slots, the heap, the table of methods, and all that ever happened (`defs.events`), so a lookup walks far.
- `docs/frontier/rfc02/stackless/arena/`: a heap with an index, in Rattle, proved equal to the definition's map, 32 ns for an access.
- `docs/frontier/rfc02/all-by-script/`: a script that writes proved Rattle for functions of the definition, on Rattle's own data types; 760 of 995 functions have at least one case.
- `docs/frontier/rfc02/evaluator/README.md` says which shortcuts the unproved evaluator takes and what each gained.

## Two thoughts to begin with, both guesses

- **A `Try` instruction.** `Try(k, code)` calls native function number `k` on the input value. If it answers, that's the result; if not, `code` runs as before. Soundness then needs one lemma for each native: *an answer is related to what the definition's function gives, for every related input*. It may refuse whatever it likes, so it needs no case that's hard to prove, and the evaluator stays complete. The generator puts `Try` where the definition calls that function.
- **Another shape in memory for the same value.** In the proof a list is nested pairs. In memory it could be a vector, a map with an index, or a text as bytes, if their *model* is the same nested pairs. Then nothing in the language or its proofs changes, and the machine takes a pair apart as before when somebody asks for one.

## What to do

1. **First bring the folder onto today's definition:** the trunk's definition has a new shape since the evaluator was made (an object gets its number only when asked, a task's scope lives in the task). Run the generator again, repair what doesn't follow, check from nothing. **Commit it alone, before anything else, with the message `one-evaluator: on today's definition`:** another task waits for that commit and takes it from your branch.
2. **Measure:** ticks for each function of the definition over ten programs from different families, so that you know the twenty that matter. Write the table down before you change anything.
3. **The mechanism** with one native (`Lists.nth` or what the table says), proved to the end: same `Report`, same theorems in `Talk.antt`. Measure.
4. **Then down the table,** the dearest first: lookups in lists, maps and events, equality of texts and types, the heap, what choosing a method asks again and again. After each: ticks, µs for a move, lines of proof. A cache of answers is allowed if the proof says that an answer stays right.
5. **All programs.** Run those of the 1,163 that the definition gets right (their list and the images: `evaluator/count.ts` and its README), with 8 at a time at most, and compare the ending and both streams with rc1's answers and with the unproved evaluator. Give each a limit in seconds; list who didn't finish and why.

## Done means

`docs/frontier/rfc02/one-evaluator/`, building with its proofs, from nothing without holes; the theorems of `gen/Talk.antt` with their statements unchanged. `README.md` says how to add a native, on half a page, for somebody who hasn't seen this. `desk/out/REPORT.md`, one page: the table before and after, µs for a move by program family, how many programs finish under the theorem, lines for each native, what now costs most, the best case against going on this way.

**It's good if** a move takes 1 ms and 500 programs finish. **It's very good if** it's below 100 µs. **Stop and report if** the mechanism of point 3 can't be proved without touching each term: show why.

You have about five hours. Commit at every point that stands. Another task joins the script-written engine with yours in one loop; it changes nothing in your folder.
