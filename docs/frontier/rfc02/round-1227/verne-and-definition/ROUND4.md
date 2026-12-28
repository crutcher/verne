# One four-line body, any two vector lengths

**20 of 20 closed sessions proved and ran. The same generator
then produced 0 files for 53 unseen sessions.** Keep the proof
check. Let different tools propose replacements.

Here is the strongest one. Give each Int64 vector an identity tag
and a tuple of words. Compare data for `==` and tags for `===`.

```julia
same = a[2] === b[2]
println(same)
println(a[1] === b[1])
println(a[1] === a[1])
```

*Proved.* [Both.sessions](./round4/Both.antt) checks this file
against the last three prompts of D0534. Start with two distinct
stored vectors. Lengths may differ or be zero. Their byte counts
must fit UInt64. **From image entry**, `Both.equal` covers every
choice of the four original words. [Prompt.anchor](./round4/Prompt.antt)
shows the constructors reach that input state in 706 moves.
Other lengths require preloaded vectors.

*Read.* Base checks lengths, then calls `memcmp`
(`corrected/images/D0534Image.antt:4348–4381,5293–5296`).
Verne already compares tuples recursively
(`fd2e374bf:crates/verne/base/specs/Lib.antt:189–210`).
*Proved.* [AnyLength.compare](./round4/AnyLength.antt)
connects the actual heap reads to pairwise equality and proves
the entire state unchanged. One induction handles every position
where the inputs could disagree.

*Proved.* `Both.Installed` checks the exact body, both parsed
bindings and the complete file observation for each new pair.
Swapping the vectors would fool an output check alone.

## What the count means

*Ran.* [Rule fixed before inspection.](./round4/DRAW.md)
Among Base documentation sessions the definition got right and
head refused in both file modes, 417 remained after excluding
round three. Of those, 73 had multiple prompts and a literal `[`.
Take the [twenty shortest](./round4/lot.tsv) by moves, ties by ID.
Both original forms refused in every case. All replacements matched
rc1 across 61 prompts and 50 output lines.

| Session | Computation kept | Output |
|---|---|---|
| D0283 | Save old slot, overwrite, read again | 1 then 4 |
| D0426 | Advance before break, peek, sum suffix | 3 then 7 |
| D0610 | Widen for sum, retain Int8 for reduction | 128 then −128 |
| D0712 | Pass scoped bindings explicitly | 12 then 103 |

*Proved.* Each `wholeD…` in generated `src/Batch*.antt` checks
[success and equality](./round4/Bridge.antt) between the archived
session and the CLI specification on the proposed file bytes.
One thread, acknowledged stdout writes in order, normal return,
empty stderr and exit zero. Write boundaries and the post-exit heap
are unobserved. A later read can expose a lost write.

*Ran.* I wrote the rewrites after seeing the twenty. First stops
on the other 53 were 33 unknown operations, 16 unsupported values,
one loop, one macro and two generator exceptions.

## What a user should get

*Ran.* The wrapper checks first. Unchanged `verne-head` prints
the answer from **a second Julia file**. These are display sessions.
Plain scripts can be silent. Even among 63 rows marked right by
both scorecards, 10 differ on stdout or status. The exporter, type staging,
build and host I/O remain outside the proof. D0011 prints 5 before
refusing. *Guess.* Check before visible effects. Bind the receipt
to mode, prompts, image, revision and exact bytes. Add no second
evaluator. Next prove construction and a write seen through an alias.

*Ran.* [Cache-free replay](./round4/README.md) took 202 seconds
on one core. All six checks passed with no holes. The second
command takes fresh vectors.

```sh
FRESH=1 nice -n 19 taskset -c 0 bash docs/frontier/rfc02/round-1227/verne-and-definition/round4/check.sh
nice -n 19 taskset -c 0 bash docs/frontier/rfc02/round-1227/verne-and-definition/round4/check.sh --vectors 1,2 1,2,3
```
