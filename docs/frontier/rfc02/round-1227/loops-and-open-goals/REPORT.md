# Keep the proof when a contract stays open

**Check completion separately from the answer.** Let a programmer write a Julia test. If the whole test stays open, give them the inputs already covered and the question that remains. And say which call was checked. An internal helper can loop forever on an input its public wrapper handles immediately.

## Two small loops, three answers

*Ran.* `nice -n 19 bun docs/frontier/rfc02/round-1227/loops-and-open-goals/prove.ts docs/frontier/rfc02/round-1227/loops-and-open-goals/width.jl` reads the last line of [this file](./width.jl). The programmer supplies no invariant. The tool uses handwritten templates tuned on these examples (`docs/frontier/rfc02/round-1227/loops-and-open-goals/rank.ts:21–64,115–126`).

```julia
function width_positive(n::Int64)
    digits = 0
    while 0 < n
        digits += 1
        n = n >>> 1
    end
    digits
end

width_ok(n::Int64) = 0 <= width_positive(n) <= 63
```

*Proved.* AnTT checked these generated `.antt` files in the respective projects' `src/` directories. [Commands for all three answers](./README.md#a-julia-test).

| Question | Answer in the exported image | Evidence |
|---|---|---|
| Does the test hold? | Yes, for all 64-bit inputs. Each shift removes one bit. With at most `f` more shifts the count plus `f` stays at most 63. | `RangeCandidate.interval` for a caller and `.top` for a whole program |
| Would 62 suffice? | No. `typemax(Int64)` returns 63. The checker verifies both the return and the failed comparison. | `QuerySamples.probe6` |
| Same 0…63 test for [counting set bits](./ones.jl) by clearing the lowest one? | **Open on positive inputs.** Every call returns. Nonpositive inputs return zero. The remaining goal is the count bound. Clearing a bit decreases the word but need not halve it. | `RankCandidate.top`, `ExitCandidate.covered` |

*Read.* The prototype interprets that last line as a request for an Int64 return between two nonnegative decimal Int64 constants, inclusive. It does not prove arbitrary test code. `prove.ts:7–13,24–59` reads the request and tries six witnesses. `verify.ts:7–25` checks generated files with AnTT's normal cache. *Ran.* [Julia rc1 and rc2](./README.md#small-julia-comparisons) agreed on all six inputs for each file.

## How much the loop rule buys

*Read.* `rank.ts:129–247` tries a counter or interval. Each branch supplies its test result as a hypothesis. Every back edge must fit a smaller budget of loop visits. Every leaf must supply a result. `Rank*.whole` applies the original `measured` theorem without a fuel-success premise. This covers returns **and** represented throws before unwinding. It need not imply the requested value.

*Ran and proved.* The two earlier failures at this stage now check as `Whole.whole` without editing the generated proofs. `searchsortedfirst` takes at most 65 head visits, even on unordered inputs. `reverse!` counts up to a fixed stop.

*Ran and proved.* Among **18 stored modules** with a direct loop reference in the plain entry, **11** check on the original premises, **4** under an extra length bound (`Rank*.when_small`), **3** remain open to the generator. One of those has nested loops, yet `ExitPairs.covered` proves zero for all nonpositive inputs. This retrospective count includes teaching examples and similar variants. [Commands, selection and proof files](./README.md#reproduce-the-study).

*Read.* Under `docs/frontier/rfc02/unknown-inputs/`, `next-method/whole.ts:6–11,38–45` handles branches at zero visits. Only `blind-20/results.tsv:13` and `blind-20/old.tsv:15` stopped at this stage. Even perfect loop handling here can lift the fresh 4/20 to **at most 5/20** with earlier stages frozen.

## Two reasons to keep the input condition

*Proved.* For both binary searches on `Vector{Int64}`, let `k` count elements on the left. For `searchsortedfirst`, use `result-1` and the test `v < x`. For `searchsortedlast`, use `result` and `v <= x`. Even on unordered data, `0 ≤ k ≤ length(a)`. The neighbours at `k` and `k+1` pass and fail respectively when present. The **whole split holds exactly when no adjacent pair gives false then true**. Inspecting adjacent tests supplies a proof or the offending pair. [Cut.antt](./src/Cut.antt) and [Search.antt](./src/Search.antt) prove this by hand against both measured paths. First uses zero offset and length plus one below 2^63. Last uses a window with capacity times nine below 2^63.

*Proved and ran.* On `[2,0]` at 1, first returns 3 and last returns 0. No cut works ([Pair.antt](./src/Pair.antt)). *Read.* Julia requires sorted input (`base/sort.jl:356,395`). This tests a stronger claim. *Ran.* The [separate Julia tests](./README.md#small-julia-comparisons) passed all 7,810 neighbour checks per version (rc1 and rc2, 781 vectors × 5 keys × 2 searches). Of 4,578 good splits, 3,318 were on unsorted vectors. All 3,232 failures had an offending pair.

*Proved.* One of the three open loops hides a false unrestricted promise. On a direct call of **`Base._gcd(Int64(1), Int64(0))`**, the rc1 image reaches statement 15 after 618 quiet moves. Another 328 give the **same complete state**. An ending would persist, so there is none ([Repeat.antt](./src/Repeat.antt), `site`, `again`, `internal`).

*Read and ran.* Both Julia versions promise `:terminates_locally`, meaning the method's own control flow terminates (`base/intfuncs.jl:78–95`, `base/expr.jl:737–745`). [round.jl](./round.jl) found the jump from 40 to 15 in both. One isolated turn leaves `(a,b,za) = (1,0,0)` unchanged. Public `gcd(1,0)` returns 1 before that call (lines 53–64). This bears on `../marks/out/1.14.0-rc2/TABLE.tsv:76`. I did not run the unbounded call or establish a compiler failure.

## Where to build next

*Read.* Each call theorem concerns quiet moves in its own rc1 image at the final world. Lowering and export are trusted. A missing more specific method or a later definition can change the answer (`src/Local.antt:15–16,107–124`, `../definition/tools/README.md:68–80`). The question overstates the vector restriction. `src/Arrays.antt:36–47` allows identical vectors too.

*Guess.* Start at `next-method/whole.ts:14–16`, before the zero-visit proof. Try [the fallback](./check.ts) on loop entries. It needs the equations, tests and original caller theorem. Keep guarded results separate. A timeout gives no counterexample. Freeze the tool before another blind draw. If eligible loops reach this rule and none checks, reject it. Require 10 of 20 whole proofs without hand work, including loops. Score user contracts separately.
