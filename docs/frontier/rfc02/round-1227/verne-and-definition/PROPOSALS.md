# Issues worth filing

## Validate a replacement before the original can print

*Proved* in [round four](ROUND4.md). The same check covers twenty
complete archived sessions. *Ran.* The normal binary can then run
ordinary Julia. The frozen emitter proposed nothing on the next 53.
There is no general path from a fresh file to its trusted image.
The archived display variant of D0011 prints 5 before refusing on the
next prompt. Retrying from the beginning could print that line twice.

*Guess.* First accept a proposed file supplied by an external tool.
Use the built CLI's own spec bundle to avoid standalone type staging.
Bind source, mode, prompt boundaries, image, entry, compiler revision
and proposed bytes in one receipt. Check before releasing any visible
effects. Keep the original refusal on failure. Stop if a receipt works
on a different input or any output prefix can escape twice.

## Keep vectors intact when specializing their consumers

*Proved.* [One Julia body](./round4/vectors.jl) consumes two
tuple-backed vectors of arbitrary lengths. The [caller](./round4/Prompt.antt)
starts with two independent allocations already present. The
[primitive lemma](./round4/AnyLength.antt) even handles aliasing.
There is no general link from a vector constructor to that input
convention. A copied tuple alone would lose aliasing on updates.

*Guess.* First prove that constructing two Int64 vectors supplies
the segment facts required by the comparison, including spare capacity
and empty inputs. Then add a second name for one vector and read
through it after a write. Let both names select one slot table by
identity. Reject this representation on an accepted client that
distinguishes a stale alias or an escaped pointer. Require another
comparison proof for floats. D0530 distinguishes signed zeros and NaNs.

## Show both observations when grading documentation programs

*Read.* `main-pace/README.md:4,8` warns that its test prints
`repr` and stops at errors. *Ran.* [The comparison](./round4/observations.ts)
in the round-four command finds 10 of 63 D rows marked right on both
sides with different stdout or status. D0799 prints extra Unicode details
in the session. D0844 starts with an undefined name. The session goes
on to print 1 and returns normally. The file exits 1. None of the
twenty drawn references differ. This is a reporting issue.

*Guess.* Add a column comparing stdout, stderr and status, then
group coverage by shared observation. Start with those two rows.
Drop the extra column once both runners share one session observer.

# Earlier proposals

## 1. Let a checked replacement rescue a refused Julia caller

*Read.* `docs/frontier/rfc02/round-1227/verne-and-definition/given/aims.md:8` puts agreement on 40 primitives
before work on the general evaluator bridge. That gate makes sense
for a theorem covering an engine. *Proved.* The [nine call proofs](ROUND3.md)
need no such library. Even the reversal control checks the four writes
in the translated client.

*Guess.* Start the call path now. Take a real caller which creates
a temporary vector, reverses it, then reads through a second name.
Generate a scalar replacement for the entire caller. Check both
machines from entry through the observation, including the alias.
Today the proof starts with the arguments laid out and stops at the
method boundary. No certified caller or installation step exists here.
Keep the original refusal on a failed check. Stop widening the feature
if one accepted caller distinguishes the two executions.

## 2. Prove dictionary reads from the last write to the same slot

*Proved.* On the only miss, [the bounds check](./round3/Bounds.antt)
is true. [The first slot](./round3/Place.antt) can vary but its
initial contents cannot. Splitting on the masked integer handles all
16 choices. The proof ends before insertion. Repeating this split for
each key risks multiplying the cases.

*Read.* In rc1 `base/dict.jl:128–132,270–302`, an occupied slot can
trigger a key comparison or a probe of another slot.

*Guess.* Represent the new table by its initial cells and a short
list of writes. Prove a load returns the most recent matching write,
falling back to the initial cell. First check D0083 after one insertion.
Include a repeated key, two distinct keys in the same bucket and an
absent key. Retire this approach if it still needs a separate replay
for every ordered pair of starting slots or loses the probe order.

## 3. Test spare capacity before equating vectors by their words

*Ran.* [capacity.jl](./round3/capacity.jl) on Julia rc1 gives
`(1, 2)`, then `([2], [2])`. Both inputs start at `[1]`.

```julia
function before_growth(a)
    b = reshape(a, (1,))
    sizehint!(a, 2; shrink=false)
    a[1] = 2
    b[1]
end
x = copy(Int64[1])
y = copy(x)
sizehint!(y, 2)
(before_growth(x), before_growth(y))
```

*Read.* In rc1 `base/array.jl:1171–1208,1638–1668` and
`base/reshapedarray.jl:22–32`, spare space can prevent reallocation.
A final comparison of input words misses the difference.

*Guess.* Add both layouts and an alias held by the caller to the
conformance suite. A future bridge should preserve backing identity,
offset and capacity or show they cannot matter. Close the issue once
the two returns are reproduced or the unsupported layout is refused.

## 4. Make the proof checker return a branch instead of printing a state

*Ran.* [The reader](./round3/explore.ts) extracts typed results
from printed terms. Six input words give 54 leaves for D0750 but only
12 distinct comparisons. The proof still replays long prefixes.

*Guess.* Expose the next blocked comparison and two continuations as
data. Check a prefix once and share equal suffixes. Start by doubling
the binary search input length. Stop if checked states still grow like
the full tree or a continuation needs an unchecked rewrite.

Repeat the runs with the [round three command](ROUND3.md).
