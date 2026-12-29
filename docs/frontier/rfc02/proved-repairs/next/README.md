# nextpow(2, x)

Run `bash run.sh next` from the [parent folder](../README.md). The printed
directory holds three lowered listings, three images and an AnTT project.

The exported methods are from `base/intfuncs.jl`. The installed method
has a different check from the first repair. We take that method from
the running binary. For each older version we load the complete method
from its commit into Base in a fresh process. Its source line number is
preserved. The two relevant helpers have the same source in each tree.
The driver checks that a rebuild has the same file as the named build.
It also checks all three images byte for byte by SHA-256.

The exporter accepts the pinned rc2 development build in memory.
The printed listing in each `.lowered` file joins the only result of
`code_lowered` for the Int64 pair and the signed and unsigned 64-bit
helper calls. Its SHA-256 appears beside the call in `Runs.antt`.
The actual image comes from the definition's exporter. The connection
between source, listing and image is outside the proof. The definition
itself is unchanged. Sample arguments 0, 3 and the greatest signed word
collect methods. They do not bound the theorem.

Start at `Repair.nextpow`. The input is any natural reduced modulo 2^64.
`Runs` specializes the definition on the three images. `Least` handles
the shift, sign and minimality claim over every natural exponent. The
641 moves are a budget. Runs that finish early stand still. The theorem
compares endings. It does not follow message references, compare timings
or cover other argument types.

## Take a new path through Base

`Replay.play` takes a budget and two starting states. One is a guide
with concrete arguments. Give the other arbitrary inputs. Each step
of the guide can suggest a value for the previous statement in the
top frame, even inside a callee. It suggests only Boolean results.
Substituting those bits lets AnTT follow one path on unknown inputs.
As it goes it collects the tests that would justify the substitutions.
It produces a Boolean and an optional ending.

`Replay.sound` proves that a true Boolean means the second component
is the real ending field after that many moves. It works for any two
states. There is no need to show the stacks align. The target keeps
its own type tag. A missing or non-bits cell stays unchanged. Every
replacement must equal the original payload. This uses `Save.restore`
from `unknown-base`. A bad guide might produce a false condition or
leave the run too hard to reduce. It cannot certify a false answer.

To inspect a path, add a definition like this to `src/Runs.antt` in
the generated directory. This one follows the ordinary positive case.

```text
abbrev inspect : ℕ → Bool × Option Ending
inspect x = let f = begin L.image L.callee in play 641 (f 3) (f x)
```

Run `antt nf --no-cache -j 1 --process-memory 4GiB src/Runs.antt inspect` there.
Write the residual tests and ending in readable form. Compare that
pair with the run using `refl`, then discharge the test. See `Routes`
and `decide`. Use one example per path. This also finds comparisons
that can only go one way after earlier decisions. No branch indices
are needed.

The proof author still chooses the budget, examples and mathematical
statement, and proves that the tests cover the domain. A decision
inside a primitive may leave no Boolean to read. Loops with a varying
number of trips may need induction, as in the other folders.


## Find examples with Replay

[Select.keep](src/Select.antt) tries a list of sample inputs. Keep an input
when none of the retained guides can replay it with all Boolean checks true.
[Guides](src/Guides.antt) checks the result on all three images. Start with
the minimum Int64, zero and the maximum. The two extremes survive.
Add 1. In rc2 the guide at the maximum accepts 1 despite the different
outputs. Both calls follow the same path. Both repaired methods keep 1 as
a third guide. It is the first sample for which they return successfully.
[Runs](src/Runs.antt) uses those choices. To see them for the installed
repair, run this in the generated project.

```sh
antt nf -j 1 --process-memory 3500MiB src/Guides.antt chosen
```

This filter can miss a path or retain redundant samples. In particular
a guide may finish early and make no more suggestions. It is a way to
start. Only the proofs on unknown inputs establish coverage. The same
filter [finds the guides for reversal](../reverse/#what-does-replay-add).

## Did we find every history?

After each quiet move, [Replay.suggest](src/Replay.antt) looks in the
top frame of the first task at the cell just before the program counter.
If it holds a Boolean, record its statement number and bits. Otherwise
record a blank. [History.history](src/History.antt) collects all 641
observations, including blanks. A history omits the other cells, method
names and activity inside primitives. Two inputs with the same history
can have different results. A recorded Boolean need never control a branch.

There are **exactly two histories in rc2 and three on each repair**.
[Repair.word](src/Repair.antt) proves that each input matches the
indicated example on each image. Write m and M for the signed extremes.

| Input x | rc2 guide | First and installed repair guide |
|---|---|---|
| x ≤ 0 | m | m |
| 1 ≤ x ≤ 2⁶² | M | 1 |
| 2⁶² < x | M | M |

[Guides.split](src/Guides.antt) computes the first difference for every
pair of examples. [History.different](src/History.antt) says a nonzero
position rules out equal histories. The positive inputs 1 and M have
identical histories in rc2. The first repair separates them at move 578
inside `<=`. The installed repair separates them at move 584 inside
`<`. The recorded value at statement 2 is true on 1 and false on M.

The key distinction is between using a guide and matching its history.
`Replay.play` can safely skip a prediction. `History.track` also checks
that the observations agree at every step, even where the guide is
silent. [History.checked](src/History.antt) proves both the ending and
the history when both checks reduce to the same test and that test holds.
On these paths one arithmetic proof suffices for both. The result gives
the minimum number of examples to represent all histories. Ordinary
Replay only needs its substitutions justified.

## Check a single counterexample

The same generated project can check a single input before you try
proving anything about an unknown word. Append this to its
`src/Runs.antt`. The argument is one more than 2^62.

```text
abbrev big : Option Ending
big = rc2 4611686018427387905
```

Run `antt nf --no-cache -j 1 --process-memory 4GiB src/Runs.antt big`.
The result contains a returned Int64 with bits 9223372036854775808.
Only the sign bit is set. The signed result is negative.

To check the contrast with both repairs, append the following statement
and run `antt check --no-cache -j 1 --process-memory 4GiB src`.

```text
pub witness : (big ≡ output 9223372036854775808) ×
  (first 4611686018427387905 ≡ overflow) × (latest 4611686018427387905 ≡ overflow)
witness = (refl, refl, refl)
```

Here `refl` asks AnTT to compute each side and check equality.
The budget covers these three calls. If the computation leaves
`none`, it has yet to find an ending. That would require more steps
or a separate proof of divergence.
