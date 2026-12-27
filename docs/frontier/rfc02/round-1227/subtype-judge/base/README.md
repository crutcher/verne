# A partial judge for Base method pairs

From the repository root on the research machine run

```sh
nice -n 19 taskset -c 10,11 sh docs/frontier/rfc02/round-1227/subtype-judge/base/check.sh
```

The two CPUs are an example. Use two available CPUs. The driver uses
Bun, Julia 1.14.0-rc2, AnTT, and standard Linux tools. Paths default
to the supplied local installations. Override `JULIA` or `ANTT` for
another installation and adjust the mounts in `antt-project.json`.
The two parallel workers are for different draws. Each question starts
a new Julia with `-O1 --startup-file=no --threads=1 --compile=min`.
The last option reduces compilation in short processes. Sampling uses
the first three options. Each batch contains 80 or fewer questions.

The driver rewrites outputs under `$EVAL_WORK/basefit` (or
`/tmp/basefit` if unset). It rechecks the draws, writes certificates
before comparison, runs the questions, replays the witnesses, and
checks the proofs without cache. A successful run means the checks ran
to completion. Inspect the disagreement counts. Julia is a comparison
point and can itself be wrong.

## Look up an answer

`sample.tsv` and `second.tsv` store the group, function and the two
one-based indices into `methods(f)`. The line number is the pair id.
`ab` asks whether the first signature fits the second. Use `ba` for the
reverse. The two questions about copyto! below illustrate both answers.

```sh
cd docs/frontier/rfc02/round-1227/subtype-judge/base
nice -n 19 bun show.ts first 32 ab
nice -n 19 bun show.ts first 32 ba
nice -n 19 bun show.ts second 44 ab
nice -n 19 bun show.ts trial 44 ab
```

The work folder contains a small `ledger.tsv` and a subdirectory per
draw. In each, `pairs.tsv` contains the stored types and `parents.tsv`
the declared nominal edges. `certificates.jsonl` records all decisions
and their reasons. `answers.tsv` is the independent process log.
`score` lists opens and differences. `calls.tsv` records witnesses as
indices into `values.tsv` and gives their shapes. `shared.tsv` contains
optional calls that hit both methods. Each replay has a forward and
reverse log. `audit.ts` compares the logs and checks the expected hits.

## Read a certificate

The tree notation is a head followed by its arguments. `w1` introduces
`v1` with lower bound, upper bound and body. Indices count binder depth.
`type` denotes a Type selector. `object` records the actual type value
and its tag. A literal parameter begins with `=`. Slot zero is the
callable. All other slots are positional arguments.

A yes is a sufficient cover. Start at the two roots. Read the trace in
order. A left L is arbitrary subject to its upper bound. A right R is a
choice for the current call. For a single ordinary use the upper bound
suffices. A projected invariant argument fixes the whole parameter.
Repeated ordinary uses without a pin require a common concrete tag.
Follow parent edges by substituting parameters in order. Check every
left alternative. A right arm suffices if it covers that entire case.
The judge only repeats an element cover when it has ruled out a shared
right variable in the tail. A fixed count and an independent count
have separate rules.

A no gives closed Julia expressions and two traces. Check the whole
argument list against A, then locate the contradiction against B.
The search changes one argument at a time, tries common values and
tries zero to two extra tail positions. These are proposal heuristics.
They cannot establish a yes. A failed cover alone cannot establish a no.

`calls.jl` rebuilds two methods on fresh generic functions with bodies
returning true. It compares each reflected head with the source tree
after masking only the callable. A miss must be a MethodError naming
that generic. No original Base body is called by this replay. In
particular, pointer arguments are only used for dispatch.

## Limits

Read [the sampling plan](DRAW.md) before extrapolating. This compares
stored positional signatures. It does not implement full method ordering,
ambiguity handling, static parameter reads, or keyword calls. Intersection
is used only for sampling. The nominal declarations, constructors,
reflection and their translations are trusted inputs. The traces are for
human inspection. AnTT checks two model arguments in `src/Witnesses.antt`.
It does not certify the general judge.

The initial library is `values.txt`. The first draw motivated `extra.txt`.
The second draw used both unchanged. Only the later `trial` enables
`recipes.tsv` and `extension.ts`. The isolated effects on the second
draw's opens are in `trial/changes.tsv`. They need not add up.
`manual.jl` separately tests two calls found by inspection.

## A scope regression outside the draws

`scope.jl` uses two vectors with element types that each bind two local
variables. One element type fixes its last field and the other fixes its
middle field. Vector rank must never replace either type's second variable.
`scope.ts` rejects a spurious positive cover. It is fine to return open
when invariant equality is outside the checker. The script checks the
element witness, Julia inclusion and the actual call in separate processes.

`ledger.tsv` is the saved compact outcome of the two experiments. Each
no entry gives the argument expressions inside parentheses. A dash means
the late experiment was unnecessary. The driver compares this file with
its newly generated ledger. It also verifies that the later rules do
not reverse any earlier decision.
