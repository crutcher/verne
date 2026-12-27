# Save the questions a program asks its input

*Guess.* I would write one interpreter. Make every inspection of an
integer explicit. Give it expressions in place of integers and let it
dispatch, install methods and unwind exceptions **while the input is
still unknown**. Save the arithmetic, control questions and surviving
state. This is partial evaluation. The useful part is what comes next.
Run the saved program, use it as a lemma, or compare two saved programs
to prove exactly which inputs notice a rule change.

*Read.* In `docs/frontier/rfc02/round-1227/unknown-input/src/Machine.antt:106–108,170–184`, each caller keeps
a view of the method table. A definition writes to the live table.
`invokelatest` takes a fresh view. A handler restores its own view and
keeps all writes by the code that threw. Only a zero test inspects an
integer. Types and method names are known.

## One rule, all inputs

*Ran.* Run `docs/frontier/rfc02/round-1227/unknown-input/run.sh` from the worktree root. Julia 1.14.0-rc2
and the model agreed on 91 trials of 15 source programs. In a fresh
module, call `entry(x,true)`, then `f(5,true)` from outside, even after
a throw. Observe return versus throw, the integer, or a dispatch error.
The second call can reveal a lost write.

*Proved.* In case 02 a new method throws the sum of a captured integer
and its argument. The handler calls the same generic. Its old view
returns `2x + 10`. Let every ordinary call see the live table instead.
Now the handler throws `3x`. The probe throws `x + 5` either way. Those
are the two saved programs, with wrapping arithmetic. All the calls
and handlers have gone.

*Proved.* These are the exact agreement sets for **both observations
together** in the translated programs. Each call gets 32 machine steps.

| Cases | Int64 inputs where the rules agree |
|---|---|
| 03, 05, 06, 07, 09, 11, 14, 15 | All |
| 02, 08, 12 | None |
| 01, 04, 10 | Only 9, 36, 89 respectively |
| 13 | All except −37 |

*Ran.* All six fixed inputs missed case 13's difference. The harness
read `x + 37 == 0` from the saved program and added −37. Julia returned
−24. The edited model threw −37. That extra trial makes 91.

*Proved.* `Machine.antt`'s `specialize` holds under both policies for any
symbolic state, input and two step budgets. Compile the first part,
substitute the input, then run the rest. The result equals direct
execution for the sum, including captured values, live methods and the
stack on a pause. `Observe.antt`'s `sound` carries this to the two calls.
`equals` and `agrees` justify the comparison. Use `docs/frontier/rfc02/round-1227/unknown-input/run.sh --keep`
to inspect generated `examples/src/Lib.antt`. Its `export`, `stable` and
`impact` proofs check the saved terms, identical plans and seven
hand-predicted agreement sets. All checks use `--no-cache`, no holes
or axioms and AnTT's native naturals. Normalization can use the cache.

## Where it cost

*Read.* The initial cost was proving that substitution commutes with
the machine (`Machine.antt:294–455`, 162 lines including driver proofs).
Changing visibility cost no new machine proof. I designed for those
two choices up front.

*Ran.* AnTT printed identical pairs on inputs 0–63 for all 15 programs.
In opposite orders, direct execution used 0.43 and 0.42 CPU seconds.
Building and sharing one plan per program used 0.24 each time. This
includes checker startup and printing with a warm module. Elapsed time
was noisy. In one earlier pair sharing lost, 0.681 seconds to 0.610.
These measurements say little about native speed.

*Ran.* Saving every path was dear. Eight tests, each with a definition
and a throw, saved 255 forks. Following just the nonzero path saved
eight, but an immediate zero handed 55 of 59 steps back to the interpreter.

*Read.* Only nine paths are possible (`stress.jl:3–20`). Zero becomes
one. Adding two keeps it odd even across wraparound. Input `−2(j−1)`
first hits zero at stage `j`, and 3 avoids zero.

*Ran.* A guide says which branches to save and where to resume concrete
execution. Stopping on the **second** zero saved 36 forks. Across
chains of length 2, 4, 6 and 8, both guides and a cut just after the first
install matched all 24 Julia entry answers.

*Proved.* No input sends any steps back under that second guide
(generated `stress/src/Lib.antt`, `noFallback2/4/6/8`). Even a wrong
prediction is safe. **Any guide** preserves the complete result and
bounds saved forks (`src/Clip.antt`, `correct`, `limit`). Expressions and
states can still grow.

*Ran.* An unrelated surprise was that Julia left a top-level line node
after `remove_linenums!`. The command is in `docs/frontier/rfc02/round-1227/unknown-input/README.md`.

## What to build next

*Read.* This two-argument fragment has a small type hierarchy, one
symbolic integer and restricted interpolation (`lower.jl:5–93`).
Translation and host replay are tested, outside the proof. The
two-call projection discards the world after the probe.

*Guess.* Cache by starting code and world, known tags and alias facts.
Keep full exits. Resume concretely at an unknown code generator. Next
try two array views and a write followed by a throw. Give both views
a storage identity and offset. Ask whether the addresses coincide and
prove the replay law for the handler's read. If almost every read needs
a fork, leave those reads in the running program.
