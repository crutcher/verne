# Calls that give back a new vector

> **`map` isn't proved for today's definition (1 January 2027).** Since `9fc2b5fb54` (29 December) the definition makes a new type variable each time a
> method with a `where` is called, so the objects that a call makes have other numbers, and the loop of `map` holds its values in other slots.
> `reverse`, `copy`, `collect`, `A .+ k` and `diff` are proved again. 43 declarations in 7 modules wait for a port: those about `map`, and the two pairs
> that give the same heap. No case is known in which a length or a word became wrong.
> `bun ../../check-folders.ts new-arrays` says whether this note is still needed.

**What was found:** six calls of `Base` that make a new `Vector{Int64}` have a theorem for every length and all contents. It says which word stands where, that the result is new, and that the rest of the heap is as before.

| Call | Length of the result | Its word at `i` | Left behind |
|---|---|---|---|
| `reverse(A)` | `n` | `A[n+1-i]` | nothing |
| `copy(A)` | `n` | `A[i]` | nothing |
| `collect(A)` | `n` | `A[i]` | the vector `[n]` and a type variable, and two more if `n` > 0 |
| `A .+ k`, for every `k` | `n` | `A[i] + k` | nothing |
| `diff(A)` | `n - 1`, and 0 for an empty `A` | `A[i+1] - A[i]` | five small vectors and four type variables |
| `map(f, A)` for `identity`, `-` and `Base.Fix2(+, k)` | `n` | `f(A[i])` | nothing |

`n` is the length of `A`, and the arithmetic is modulo 2^64. "Left behind" is garbage: nothing that the caller can reach.

**Two pairs give the same result in the same heap,** down to the names of the objects: `copy(A)` and `map(identity, A)`, and `A .+ k` and `map(Base.Fix2(+, k), A)` for every `k` ([Equal.antt](Equal.antt)). They can take different numbers of moves.

**A function can be the identity, and `map` still throws:** take a type `F` with `F(x::Int64) = x`. For every word `x`, `map(F, [x])` ends with a `TypeError`, and the error holds the correct new vector `[x]`.
Julia does that too. It's a known bug, crutcher/verne#3332. [Below](#what-map-asks-of-a-function) is what it means for a theorem about `map`.

**Read this first:**

- **These are proofs by hand for six named calls.** They say nothing about how many functions of `Base` a script could do. [No blind score exists](#no-blind-score), and why is below.
- **The limits:** the methods of Julia 1.14.0-rc1 that are exported here; a `Vector{Int64}` that is fresh, starts at the first cell of its storage and has no spare room; and a length `n` with 9`n` < 2^63.
- **`map` is proved for these three functions only.** There is one theorem under them, and another function needs two things shown for it: a law about one call, and a route that AnTT checks for its type.
- **Empty vectors:** the definition gives an empty result a storage of its own. Julia shares one storage between all empty vectors of a type (crutcher/verne#3238). So for length 0 "new storage" is true of the definition and not of Julia.

## One induction for the loops

`Fill.fill` in [Fill.antt](Fill.antt) is the induction for a loop that fills a new vector from the front. After `i` turns the first `i` words are those of the result, and the others still 0. **The word is described by its place in the result, not by where it comes from.** So it doesn't matter
that `reverse` reads backwards, that `diff` reads through two views, or that `map` calls a function that takes another number of moves for each word. Even the first store of `map` fits, though it stands in another method than the others.

For each loop three paths are given by hand: from the start of a turn to its store, from the store to the next turn, and from the last store to the end. The induction looks at the storage at the start of a turn and at its store. A loop that wrote something in between and took it back wouldn't be noticed.

It serves five of the six calls. For `A .+ k` it starts at length 2 and for `diff(A)` at length 3; the shorter ones are run as they are, with open words.
**`copy(A)` has no loop.** It hands the whole storage to `memmove`, and [copy](copy) uses the theorem about that from [unknown-inputs](../../unknown-inputs). That's why 1,403 moves of the definition are enough at every length from 1 on (`Bulk.budget`). One of these moves copies all the words, so this says nothing about time.

## What a caller sees

The theorems give the whole heap with the names of all objects. [Observe.antt](Observe.antt) says it without names. `Goal` holds if the call returns after some number of moves, and then

- the result is a vector with the stated length, and its storage holds the stated word at each place;
- both were made during the call;
- the caller's vector and its storage are as they were;
- the heap without all new objects is exactly the heap at the start.

The six theorems there are `reverse`, `mapping`, `copy`, `collect`, `shift` and `diff`. `mapping` is the one for `map`, and it has the conditions of the next section as arguments; [Shift.antt](Shift.antt) has the three functions.

## What `map` asks of a function

`Public.map` needs this of `f`:

1. **A law about one call** (`Spool.Law`): from any waiting state, `f(x)` ends after some number of moves in exactly the state in which it had just answered `g(x)`. So it leaves nothing behind, not even garbage, and `g` depends on the word alone. The number of moves may depend on the word.
2. **A route for its type** (`Front`): the calls between the entry of `map` and the loop go one way, whatever `f` answers. [routes.sh](routes.sh) runs `map` at length 3, takes two distances from that run, and writes the statement. AnTT then checks it for all words and any first answer, and for `Fix2(+, k)` for every `k`.
3. **The answer at length 0.**

**The law alone isn't enough.** Two examples have the same law as `identity`:

- **`Base.inferencebarrier`** hides its result from inference. On a vector with at least one word, `map` gives the same words in a `Vector{Int64}`, and leaves a `TypeVar` behind. On an empty one it gives `Any[]`, where `identity` gives `Int64[]`. Both are proved, as `Shift.barrier` and `Shift.emptyBarrier`.
- **A type `F` with `F(x::Int64) = x`.** `map` takes the type itself as the element type that it expects. It fills a new vector with the right words, and then checks that it is an `AbstractVector{F}`, which it isn't. [Constructor.antt](constructor/Constructor.antt) proves the `TypeError` for length 1 and every word,
  and that `map(F, Int64[])` is `F[]`. Nothing is proved for longer vectors. This is crutcher/verne#3332.

What inference answered in Julia is part of the exported world: the definition looks it up and doesn't infer. A function that throws, that allocates, or whose answers change their type isn't covered.

## No blind score

A draw of loops that fill a new vector was planned, with the rule written down first: at least twenty methods of `Base` had to qualify, on `Vector{Int32}` and `Vector{UInt8}`. **Only 18 did, so nothing was drawn and nothing was scored.** [draw/DRAW.md](draw/DRAW.md) has the rule and the counts, and `draw/run.sh` makes the search again.
For loops that read, or that write into the caller's vector, [learned-loops](../learned-loops) has a blind score: 2 of 31.

## What the theorems don't say

- **They are about the definition, not about Julia.** What you have to trust: AnTT; that the definition does what Julia does; and that the exported world holds what Julia has, with the answers of inference. The comparisons test the last two on samples.
- They say nothing about methods that are added later, other element types, more than one thread, or a vector whose storage something else refers to.
- A real vector is much shorter than 2^63 / 9 words. Above that the definition throws another error than Julia ([why](../arrays/README.md#two-limits-of-zero)).
- The number of moves says nothing about speed.

**Compared with Julia 1.14.0-rc1:** 630 calls, at ten lengths from 0 to 1,025, follow the laws of the theorems. For 168 more, at the lengths 0, 1, 2, 8 and 17, Julia's result and the caller's vector after the call are equations that AnTT checks against the answers of the theorems.
`map(F, [x])` throws the `TypeError` for five words.
**Tried, to see it refused** (`--mistakes`): a `reverse` that starts one place too early; a `collect` that leaves nothing behind; a `diff` that subtracts the other way round; `x + k + 1` for `x + k`; room for every length with 8`n` < 2^63; and a `copy` with one move less.
For `map(F, [x])`: a vector that still holds 0, and a `BoundsError`.

## Run it

On x86-64 Linux with [the toolchain](../../../../TOOLCHAIN.md) and `bun`; no Bazel and no download.

```sh
export RATTLE=$HOME/src/rattle                    # Rattle's checkout
export ANTT=$RATTLE/antt/target/release/antt      # its proof checker
export JULIA=$HOME/julia-1.14.0-rc1/bin/julia
docs/frontier/rfc02/unknown-base/new-arrays/run.sh --mistakes                # the six calls
docs/frontier/rfc02/unknown-base/new-arrays/constructor/run.sh --mistakes    # map(F, [x])
docs/frontier/rfc02/unknown-base/new-arrays/draw/run.sh                      # the search that found too few loops
```

`run.sh --mistakes` checks 3,303 declarations with an empty cache, the definition included, and took 14 minutes on four cores of a busy machine. The other two take one and three minutes; `constructor` has 1,327 declarations, in a project of its own.
`--keep` leaves the folder there, and `--warm` uses AnTT's cache. The routes that the script wrote are then in `openbase/src/Ports.antt`.

## The files

| File | What it has |
|---|---|
| [Observe.antt](Observe.antt), [Equal.antt](Equal.antt) | what a caller sees, and the pairs with the same result and heap. Start here |
| [Fill.antt](Fill.antt), [Splice.antt](Splice.antt), [Read.antt](Read.antt) | the induction, a vector whose first words are already the new ones, and one read. [learned-loops](../learned-loops) and [searchsorted](../searchsorted) use the last two, too |
| [Reverse.antt](Reverse.antt), [Collect.antt](Collect.antt), [Broadcast.antt](Broadcast.antt), [diff](diff), [copy](copy) | the calls without a function |
| [Lap.antt](Lap.antt), [Spool.antt](Spool.antt), [Public.antt](Public.antt), [Shift.antt](Shift.antt) | `map`: one turn, the first store and the loop, the whole call, and the functions |
| [routes.sh](routes.sh), [Log.antt](Log.antt) | the script that finds the routes, and the log that it reads |
| [constructor](constructor) | the type that is the identity as a function |
| [draw](draw) | the draw that didn't take place |
| [image.jl](image.jl), [trials.jl](trials.jl) | the exported world, and the comparison with Julia |

From [arrays](../arrays) come the unknown vector, the law of one call, and the pieces of runs.

## Next

1. **A `map` whose answers change their type.** Julia then makes a wider vector, copies what it has, and goes on. The filled part would have to carry over to the new storage.
2. **A script that writes the three paths of a loop,** as [learned-loops](../learned-loops) does for loops that write into the caller's vector. Then a draw makes sense again, with more kinds of calls to search.
