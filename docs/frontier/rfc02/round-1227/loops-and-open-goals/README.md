# Testing a loop contract against an exported image

Run these commands at the checkout root. They use Bun, the local Rattle checkout, Julia 1.14.0-rc1 and the pinned AnTT. Set `EVAL_WORK` to an existing scratch directory outside the checkout. The defaults for the other paths are in [prepare.ts](prepare.ts) and [verify.ts](verify.ts). The exporter requires rc1. Keep Julia on one thread. Run one command at a time. The drivers bound each check to 110 seconds, two checker workers and 4 GiB. They use the ordinary AnTT cache.

## A Julia test

Use trusted local source. Export executes the file and six probes, including the two Int64 extremes. Use examples that finish quickly at those inputs.

```sh
nice -n 19 timeout -k 3 240 bun docs/frontier/rfc02/round-1227/loops-and-open-goals/prove.ts docs/frontier/rfc02/round-1227/loops-and-open-goals/width.jl
```

The command prints a fresh project directory. Set `width` to that path. Ask a different question about the same image, then try a different algorithm.

```sh
nice -n 19 timeout -k 3 110 bun docs/frontier/rfc02/round-1227/loops-and-open-goals/prove.ts --ask "$width" 0 62
nice -n 19 timeout -k 3 240 bun docs/frontier/rfc02/round-1227/loops-and-open-goals/prove.ts docs/frontier/rfc02/round-1227/loops-and-open-goals/ones.jl
```

Exit 0 means the interval is established in that image. Exit 1 with `COUNTEREXAMPLE` identifies a checked failing input in the image. Exit 2 means unknown. Keep any narrower conclusions printed before it. Read the actual statement in the indicated module in `src/` and the checker output in the matching `.log`. Each run writes into scratch space. Repeated queries can replace the generated files there. An exit code alone from an interrupted process is inconclusive.

The last line has the literal form `ok(n::Int64) = 0 <= f(n) <= 63`. Pick simple ASCII identifiers and nonnegative decimal Int64 bounds. This small reader takes the line as a request for a mathematical interval. It does not interpret the body of `ok`, rebinding, macros or arbitrary Julia comparisons. It uses the single lowered body selected for the named function on Int64. The checked `Candidate.selected` gives the image dispatch event. `Candidate.plain` is a function on words with a visit budget. `Candidate.measured` relates success to the caller state. `Candidate.tracks`, when available, also ties it to a top-level call.

- `Samples` or `QuerySamples` takes proposed answers from the six calls. The checker verifies the actual top-level return and the two signed comparisons for each witness. It can leave a proposal unconfirmed. The interval proof does not need the probes' answers.
- `RankCandidate` supplies a budget and removes the success premise of the caller theorem. Word methods with a two-way trace also get a top-level theorem.
- `RangeCandidate` tries a stronger rule for positive signed words halved on each visit. The low 63 bits fit in the remaining bit count. The accumulator stays above the low bound. Adding the remaining count keeps it below or at the high bound. At zero the body cannot run again. The checker sees every actual branch and update. The script cannot assert any of these facts by itself.
- `ExitCandidate` tries to prove an immediate return under its actual entry guard when the interval stays open.

The result concerns the selected image at its last world. Inspect the function, input types, heap premises, result and world before reusing it. New definitions or a changed image need another check. The reader, exporter and translation from text are outside the proof. The exporter can omit a better method even if dispatch succeeds. A Julia counterexample needs replay in the intended Julia world.

## Reproduce the study

Recreate the two rows separately. These are the original lots, with the original six probes, inference search, source selection and batch path checker. Only one row of each is needed. Each command prints a different directory. Set `fresh` to the first path and `old` to the second.

```sh
nice -n 19 timeout -k 3 240 bun docs/frontier/rfc02/round-1227/loops-and-open-goals/prepare.ts blind-20 15
nice -n 19 timeout -k 3 240 bun docs/frontier/rfc02/round-1227/loops-and-open-goals/prepare.ts next-method 18
nice -n 19 timeout -k 3 110 bun docs/frontier/rfc02/round-1227/loops-and-open-goals/check.ts "$fresh" draw
nice -n 19 timeout -k 3 110 bun docs/frontier/rfc02/round-1227/loops-and-open-goals/check.ts "$old" draw
nice -n 19 timeout -k 3 200 bun docs/frontier/rfc02/round-1227/loops-and-open-goals/check.ts "$fresh" study
nice -n 19 timeout -k 3 200 bun docs/frontier/rfc02/round-1227/loops-and-open-goals/check.ts "$fresh" laws
```

In `draw`, [check.ts](check.ts) writes `src/Whole.antt` and checks `Whole.whole`, the interface expected by `blind-20/count.ts:80–83`. The original witness constructor handles straight paths. A loop must give an unguarded theorem. Each result contains both a witness for the plain computation and the caller's observation after the specified number of quiet moves.

In `study`, the population comes from the original `docs/frontier/rfc02/unknown-inputs/src/*.antt`. A module qualifies if it has a line matching `^plain f .* = .*from[0-9]`. This is a count of stored equations that mention a loop head at entry. It misses loops behind a cut or another representation. It includes related variants and counts a multi-head function once. It excludes the freshly generated candidates. To see the denominator alone use the following command.

```sh
nice -n 19 grep -l '^plain f .* = .*from[0-9]' docs/frontier/rfc02/unknown-inputs/src/*.antt
```

The generator reads the copied equations after checking that the text matches. It does not call existing handwritten completion proofs. It proposes a measure by looking at loop variables and tests. A success needs a checked file `src/RankNAME.antt`. A vector window carries a capacity fact in its layout. If the fixed layout lacks that fact and a template asks for a length bound, the generated theorem has a separate name and the explicit premise `len xs0 < 2 ^ 63`. A successful early exit counts only for its guard.

The following list identifies the proof files by their input module names.

| Theorem in the generated file | Input modules |
|---|---|
| `RankNAME.whole` | Add, LotFillPath, LotIssortedPath, LotIssubsetPath, LotSearchPath, PerRound, Power, Reverse, S, Sfield, Sref |
| `RankNAME.when_small` | AddTo, FillWith, LibraryFill, Total |
| Only `ExitNAME.covered` | Gcds, Pairs |
| No generated conclusion | BaseInner |

The `laws` command copies the five handwritten files in [src](src) into the fresh project as modules of `unknown`. They share definitions with the generated paths. The search proofs require that exact first-search export. They do not require `study`. For a single check after copying, enter the printed scratch project and use, for example,

```sh
nice -n 19 timeout -k 2 110 ~/.local/share/rattle-toolchains/3237c149/antt check -j 2 --process-memory 4GiB src/Repeat.antt
```

[Cut.antt](src/Cut.antt) takes an exit and one step between two known endpoints. [Search.antt](src/Search.antt) gives those facts separately for each search, including word wrap and legal reads. [Pair.antt](src/Pair.antt) instantiates the two layouts for one input. [Cycles.antt](src/Cycles.antt) uses the converse in `Tracks` to exclude normal returns. [Repeat.antt](src/Repeat.antt) rules out every ending for the internal helper by checking a repeated state. The latter is stronger. A single unsuccessful budget implies neither.

## Small Julia comparisons

```sh
for v in rc1 rc2; do
    nice -n 19 timeout -k 2 45 env OPENBLAS_NUM_THREADS=1 \
        "$HOME/.local/opt/julia-1.14.0-$v/bin/julia" -O1 --startup-file=no --threads=1 -C x86-64 -e '
        include("docs/frontier/rfc02/round-1227/loops-and-open-goals/width.jl")
        include("docs/frontier/rfc02/round-1227/loops-and-open-goals/ones.jl")
        ns = (typemin(Int64), -1, 0, 1, 2, typemax(Int64))
        @assert all(width_ok, ns) && all(ones_ok, ns)
        println(VERSION, " width=", width_positive.(ns), " ones=", ones_positive.(ns))'
    for f in contracts round; do
        nice -n 19 timeout -k 2 45 env OPENBLAS_NUM_THREADS=1 \
            "$HOME/.local/opt/julia-1.14.0-$v/bin/julia" -O1 --startup-file=no --threads=1 -C x86-64 "docs/frontier/rfc02/round-1227/loops-and-open-goals/$f.jl"
    done
done
```

[contracts.jl](contracts.jl) tests both searches on every vector of lengths 0 through 4 over the two Int64 endpoints and −1, 0, 1. Try all five keys. This gives 781 vectors times five keys times two contracts. The two displayed examples are separate. A comparison of ordered or unordered inputs is a check of this stronger specification. Julia documents a sorted input.

[round.jl](round.jl) looks at lowered control flow and computes one turn with the same Julia operations. It never invokes the internal helper at the looping input. Public `gcd` treats zero separately. The original image's event 333 is identified in `unknown-inputs/src/BaseImage.antt:3753–3759,7037`. Its test and back edge are at lines 3777–3780 and 3802. The initial 290 moves and each further 328 come from the paths in `BaseInner.antt:190–203,227–247`. Checking the full state twice at that interval settles whether any other state component changed.
