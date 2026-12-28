# The definition of Julia on a vector of unknown length

**What was found:** [the definition of Julia](../../definition) can run a function of `Base` on a `Vector{Int64}` when nobody knows its length or its words, with its own step unchanged.
Of 20 array functions of `Base` drawn by lot, **10 have a theorem for every length and all contents**. It gives how the call ends and the whole heap afterwards.
Outside the draw, seven more calls have one, and `any(p, A)`, for three predicates `p` with one loop invariant.

**Read this first:**

- **The 20 functions aren't a blind test of the scripts.** The rule of the draw was committed before the draw was made, but the scripts that write proofs were then developed on these same 20. How many of 20 others they would get wasn't tried.
- **Two of the ten are proved by hand:** `zero` with 216 lines and `findmin` with 247. They are the only two of the ten with a loop. A script writes the other eight.
- **Ten failed**, eight of them at loops that write, filter, hash or reduce. [The table](#the-twenty) has the reason for each.
- **Empty vectors:** the definition gives each empty array a storage of its own, where Julia has one for each element type (crutcher/verne#3238). So for `zero(A)` the theorem about the heap is for length at least one. [Below](#empty-vectors) is what it means for the others.

## The idea

A vector here is three things: a header, a length `n`, and a function from positions to words. Its storage has exactly `n` cells, starts at its first one, and nothing else refers to it.

Julia tests an index before it reads: is `i - 1`, as an unsigned number, less than `n`? There the run is split, as in [unknown-base](../README.md). On the side where the answer is yes, **that answer is kept as a fact, and it pays for everything that follows**:
the address is in range, the storage isn't empty, and the cell holds the word `a (i - 1)`. This is `Access.address`, `read_at` and `written`, proved once. When Julia tests the same index a second time, as `get` does, that costs no second split.

For a loop, the state at its start is described by what is still alive there, for example the array and the current pair. Everything else in the frame is left open, whatever the last turn wrote there. One turn has to lead back to such a state, and then induction does the rest.

## The twenty

[DRAW.md](DRAW.md) has the rule, and [draw.tsv](draw.tsv) the draw. The hat holds 96 exported functions of nine source files on arrays, with one ticket each. The "old lots" there are [blind-20](../../unknown-inputs/blind-20) and [next-method](../../unknown-inputs/next-method). `A` is a `Vector{Int64}`, `i` and `x` are `Int64`.

| Drawn | Lines for it alone | Result, for every length, all words and every `i` and `x` |
|---|---:|---|
| 1 `prevind(A, i)`, 2 `sizeof(A)`, 13 `reverseind(A, i)`, 18 `lastindex(A)` | 0 | **proved.** They never look into the vector |
| 3 `setindex!(A, x)` | 8 | **proved.** There is no index: it writes if the length is one, and throws a `BoundsError` otherwise |
| 6 `zero(A)` | 216 | **proved by hand** ([Fill.antt](src/Fill.antt)): allocation and a loop that writes |
| 8 `get(A, i, x)` | 0 | **proved**, with two uses of one test |
| 11 `findmin(A)` | 247 | **proved by hand** ([Minimum.antt](src/Minimum.antt)): the least word and its index, the first one of equal ones, and an `ArgumentError` on an empty vector |
| 14 `findnext(A, i)`, 20 `findfirst(A)` | 0 | **proved.** They look for a `true`, so on integers they give `nothing` past the end and a `TypeError` at the first word they read; `findnext` also a `BoundsError` |
| 4 `sizehint!(A, i)` | | no: new storage, and copying |
| 5 `popat!(A, i)` | | no: several addresses, and words are moved |
| 7 `A * i` | | no: a loop writes a new vector |
| 9 `setdiff(A, i)`, 10 `unique(A)` | | no: a loop with a hash table |
| 12 `minimum!(A, B)` | | no: loops over dimensions |
| 15 `setdiff!(A)`, 17 `intersect!(A)` | | no: two loops that filter |
| 16 `prod(A)`, 19 `extrema(A)` | | no: a loop that reduces. `findmin` has one of this kind, by hand |

For the ten without a theorem nobody has tried a proof by hand. `survey.jl` runs each on five known vectors, and a loop, an allocation or more than one address sends it out of the scripts' reach.

**Outside the draw:** `first`, `last`, `isempty`, `A[i]`, `A[i] = x`, `any(A)`, and whether two vectors have the same length, all written by the script.
**`any(p, A)`** for `iszero`, `isone` and `isnegative`: true if one of the words passes, and the heap is as before. One invariant and one induction, by hand ([Orbit.antt](src/Orbit.antt), [Scan.antt](src/Scan.antt)), serve all three; a script finds the test and its place from three known words.
An empty vector takes at most 145 moves. Otherwise it's 284 and 126 more for each further word, and for `isnegative` 272 and 114.

## What is proved

`correct` in `Case1`, `Case2` and so on, which the script writes, and in `Fill`, `Minimum` and `Any1` to `Any3`: after a stated number of moves the definition's run has this ending and this heap. The predicted answer has no step of the machine in it.

- **What a caller sees** ([Observe.antt](src/Observe.antt)): after `A[i] = x` in range, the caller's `A` has `x` at `i`. `zero(A)` gives a new vector, and with at least one element also a new storage.
- **Two heaps that a program can't tell apart** ([Roots.antt](src/Roots.antt)): all paths from the roots show the same labels and agree on what is shared, exactly if the reachable parts correspond. Objects with other names are no difference, and garbage isn't seen. This covers words, structs, references and offsets into a storage; other values are compared as they are.
- **Why the ending alone isn't enough** ([Digits.antt](src/Digits.antt)): `digits(7)` and `digits(37)` end with the same reference. The heap has one cell for the first and a 3 in the second cell for the other.

No holes and no axioms. AnTT's own natural numbers, characters and strings are used.

**Only compared:** what the ten theorems and the three for `any` answer, with Julia 1.14.0-rc1, at lengths 0, 1, 2 and 8: 494 calls. That is one vector of length 0 and three of each other length, with equal words and the least and greatest `Int64` among them, and up to eight indices.
Compared are the value, or the type of the exception with its index or value; whether a returned vector is the caller's and shares its storage; and the caller's vector afterwards. The message of an exception isn't compared.

## Empty vectors

In Julia `Int64[].ref.mem === Int64[].ref.mem` is true, and in the definition it's false (crutcher/verne#3238). Which statements does that touch?

| Statement | At length zero |
|---|---|
| `Fill.correct`, the heap after `zero(A)`; `Observe.new_memory` | **Would hold for the definition and not for Julia.** Both are stated for length at least one |
| `Fill.of_nothing`, `Observe.new_vector`, `empty_header`, `empty_length`, `empty_input` | The same in both: `zero` of an empty vector is another vector, and both have length zero. Nothing is said about the storage |
| `Observe` on `A[i] = x`; `setindex!(A, x)` where it writes | The index is in range, so there is a word |
| `Digits` | 7 and 37 have one and two digits. No empty vector |
| The other nine of the ten, the seven more calls, and `any` | **The start differs, not the answer.** An empty input has a storage of its own here. In Julia it shares it with all empty vectors. None of these functions asks which storage it is, and at length zero each leaves the heap as it was |

The script also asks Julia whether `zero` of an empty vector still shares its storage, and stops if that changes.

## What the theorems don't say

- They are about the definition, not about Julia. That the three images hold what Julia has is trusted. An image is fixed: nothing is said about methods that are added later.
- **The input is a plain, fresh vector.** Not one with spare room, not one that starts inside a larger storage, as after `popfirst!`, and not one whose storage something else refers to. For two vectors, the storages are apart.
- Only `Int64` as element type, and one thread.
- They hold for every length below 2^63, but a real vector is much shorter. For `zero` the definition refuses more than 2^63 / 9 words with an `ArgumentError`. Julia does that only from 2^60 words on, and runs out of memory before.
- The number of moves is a bound for the definition. It says nothing about speed.

**Tried, to see it refused** (`--mistakes`): a test `i < n` in place of `i - 1 < n` in `get`; the later one of two equal words in `findmin`; and for `any` an invariant that leaves the words of `A` open. There AnTT still accepts the ending, and refuses the heap.
By hand, three wrong answers in the comparison with Julia: another index from `findmin`, a shared storage from `zero`, and another index in a `BoundsError`.

## Run it

On x86-64 Linux with [the toolchain](../../../../TOOLCHAIN.md) and `bun`; no Bazel and no download. On a busy machine it took five minutes with six cores.

```sh
export RATTLE=$HOME/src/rattle                    # Rattle's checkout
export ANTT=$RATTLE/antt/target/release/antt      # its proof checker
export JULIA=$HOME/julia-1.14.0-rc1/bin/julia
docs/frontier/rfc02/unknown-base/arrays/run.sh --mistakes
```

It makes the draw again and compares it with the one kept here, writes three images and the comparisons with Julia side by side, lets the scripts write their proofs, and checks all with an empty cache, the definition included: 4,829 declarations in 42 modules.
All of it goes into a new folder under `$WORK`, or where `mktemp` puts it. `--keep` leaves it there; then `openbase/src/Case8.antt` is a good one to read. `--warm` uses AnTT's cache.

## The files

| File | What it has |
|---|---|
| [Vector.antt](src/Vector.antt), [Access.antt](src/Access.antt) | the unknown vector, and what a passed test of an index pays for |
| [Cuts.antt](src/Cuts.antt), [Local.antt](src/Local.antt) | splits that keep the answer as a fact, for the result of a statement and for a local variable |
| [Fill.antt](src/Fill.antt), [Minimum.antt](src/Minimum.antt) | `zero` and `findmin` |
| [Orbit.antt](src/Orbit.antt), [Scan.antt](src/Scan.antt) | `any(p, A)`: one turn, and all turns |
| [Roots.antt](src/Roots.antt), [Observe.antt](src/Observe.antt), [Digits.antt](src/Digits.antt) | what a program can see of a heap |
| [Trace.antt](src/Trace.antt), [seek.ts](seek.ts) | runs on known vectors, and the script that reads a proof off them. It knows the names of no function, but some of its cases were chosen for these twenty |
| [ProbeLoop.antt](src/ProbeLoop.antt), [loops.ts](loops.ts) | the same for `any(p, A)` |
| [Told.antt](src/Told.antt), [trials.jl](trials.jl) | the comparison with Julia |
| [draw.jl](draw.jl), [survey.jl](survey.jl), [images.jl](images.jl), [Forget.antt](Forget.antt) | the draw, its first look, the images, and a part of `--mistakes` |

Nothing that a script writes is trusted: a wrong guess is refused by AnTT. The laws for a result of a statement are in [Save.antt](../src/Save.antt), and `run.sh` derives those for a local variable from the same text.

## Next

1. **Twenty others.** Leave the scripts as they are, draw again from the 76 that are left in the hat, and count. That is the blind test that this isn't.
2. **What is alive at the start of a loop, found by a script.** The three loops here were cut by hand. Then `prod` and `extrema`, which have the same kind of loop as `findmin`.
3. **A vector that starts inside its storage**, or has spare room. `popat!` and `sizehint!` need it.
