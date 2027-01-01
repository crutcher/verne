# The definition of Julia on a vector of unknown length

**What was found:** [the definition of Julia](../../definition) can run a function of `Base` on a `Vector{Int64}` when nobody knows its length or its words, with its own step unchanged.
A theorem here gives, for every length and all contents, how the call ends and the whole heap afterwards. How many functions have one:

| | Proved | |
|---|---|---|
| [**20 functions that the scripts had never seen**](#twenty-that-the-scripts-had-never-seen) | **3 of 20** | the scripts were frozen first, and then run once. One of the three they knew before |
| [20 functions drawn by lot](#the-twenty-of-the-first-draw) | 10 of 20 | the scripts were developed on these 20 |
| [12 functions with one loop over the vector](#loops), drawn by lot | 8 of 12 | the script was developed on these 12 |
| [**12 more loops that it had never seen**](#loops-that-the-script-had-never-seen) | **3 of 12** | the script was frozen first. The three have loop bodies that it knew |
| [the 5 loops that were left](#loops-that-the-script-had-never-seen) | 2 of 5 | after an extension for two of the misses, and frozen again. 12 were planned |

**[`sum(A)` is right at every length](#suma-at-every-length):** it's the ordinary sum from the left, modulo 2^64, though Julia adds up in blocks from length 16 on. Under it is a theorem for any `f` and `op`, which says in which order `op` is applied, and doesn't assume that `op` is associative.
**[`sum(A)` of floats has an error bound](float-sum)** for every order inside a block, so also for those that a compiler picks. **[Two pieces of Julia's machine code](native-sum) are proved to keep to it,** for `-O2` on x86-64. **[A faster way to ask `sum(a) > t`](fast-comparison)** adds in another order, and is proved to give the definition's answer every time.
**[`any(p, A)` has one theorem for all predicates](#anyp-a-for-every-predicate)** that answer with a `Bool` and leave nothing behind, and it's true exactly if `count(p, A)` is positive. What has to be shown of `p` is about one call on one word, and says nothing of the vector or the loop.
**[Fifteen folds come from six small laws](#one-proof-for-several-folds)**, each about one call of `+`, `*`, `-`, `-x`, `x + k` or `x * k`.
Outside the draws, seven more calls have a theorem, and `fill!(A, x)`.

**Read this first:**

- **Only the first, the fourth and the fifth line are blind tests.** For the other two the rule was committed before the draw was made, but the scripts that write proofs were then developed on what had been drawn.
- **Loops go through one induction**, [Fold.antt](src/Fold.antt), and a script finds what is alive at the start of a turn. It proves `findmin`, too, for which an earlier version needed 241 lines by hand. What it knows is a small grammar: a sum, a winner with its index, and a search that stops early.
- **0 of 3: no loop body that was held out here has a proof by these scripts.** Of the ten loop bodies in the three draws of loops, the ones in `issorted`, `gcd` and `isascii` were held out when the new proofs were written. The script that looks for what stays the same from turn to turn doesn't understand them, and it didn't before, either. [Below](#three-loop-bodies-that-are-left) is why. Later scripts, in [learned-loops](../learned-loops), prove `issorted`.
- **`prod`, `reduce(+, A)` and `mapreduce(identity, +, A)` have their answer [below length 16](#the-switch-at-length-16) only,** and `extrema` and `lcm` have none. The theorem behind `sum` may serve some of them, but nobody has written that down.
- **`zero(A)` has two limits:** its theorem is for length at least one, and for at most 2^63 / 9 words, about 10^18. In both other cases the definition does something that Julia doesn't. [Below](#two-limits-of-zero) is what.
- **Empty vectors:** the definition gives each empty array a storage of its own, where Julia has one for each element type (crutcher/verne#3238). [Below](#empty-vectors) is what it means for each statement.

## The idea

A vector here is three things: a header, a length `n`, and a function from positions to words. Its storage has exactly `n` cells, starts at its first one, and nothing else refers to it.

Julia tests an index before it reads: is `i - 1`, as an unsigned number, less than `n`? There the run is split, as in [unknown-base](../README.md). On the side where the answer is yes, **that answer is kept as a fact, and it pays for everything that follows**:
the address is in range, the storage isn't empty, and the cell holds the word `a (i - 1)`. This is `Access.address`, `read_at` and `written`, proved once. When Julia tests the same index a second time, as `get` does, that costs no second split.

For a loop, the state at its start is described by what is still alive there, for example the array and the current pair. Everything else in the frame is left open, whatever the last turn wrote there. One turn has to lead back to such a state, and then induction does the rest.
For a loop that writes, the state also names the heap: after `k` turns the first `k` words are the new ones, and the others are as they were ([Paint.antt](src/Paint.antt)).

## `sum(A)` at every length

From length 16 on, `sum(A)` doesn't go from the left to the right. Julia cuts the vector in the middle until a part has at most 1,024 words, adds up each part from the left, and then the two results of each cut. Does that matter? One call shows it, on a vector of ones:

| | 1,024 ones | 1,025 ones |
|---|---:|---:|
| `mapreduce(identity, -, A)` | −1,022 | **−1** |
| `foldl(-, A)` | −1,022 | **−1,023** |

With 1,025 ones the parts have 513 and 512 words. They give −511 and −510, and the difference is −1. Both columns are what Julia gives and what the theorems give.

**The theorem for any `f` and `op`** is `Whole.correct` in [Whole.antt](blocks/Whole.antt). For every length below 2^63 and all words, `mapreduce(f, op, A)` ends with this answer, and with the heap as before and one new type variable in it (`opened` in [Interval.antt](blocks/Interval.antt); the definition makes one when it opens a method's `where`, and no value of the program has it):

- from length 2 to 15, `op` from the left to the right, on `f` of each word;
- from 16 on, the same within a part of at most 1,024 words. A longer part is cut in the middle, and the answer is `op` of the left half's and the right half's. When the number of words is odd, the left half has one more.

**What it asks for**, and all of it is proved in this folder for the four calls below:

1. A law for one call of `f`: `f(x)` answers with an `Int64` for every word `x`, after some number of moves, and leaves nothing behind. The answer depends on the word alone.
2. The same for one call of `op` on any two words. **Nothing else is assumed about `op`**, not that it's associative.
3. `Routes`: that this call of Julia comes to the common method with blocks of 1,024, calls itself as said, and hands the answer back. AnTT checks it by running the call on open words.
4. How the call ends at the lengths 0 and 1.

| Call | On an empty vector |
|---|---|
| `sum(A)` | 0 |
| `mapreduce(identity, -, A)` | an `ArgumentError` |
| `sum(x -> x + k, A)`, for every `k` | an `ArgumentError` |
| `maximum(x -> x + k, A)`, for every `k` | an `ArgumentError` |

The function `x -> x + k` is `Base.Fix2(+, k)`. The four are in [Reductions.antt](blocks/Reductions.antt).

**`sum(A)` is the ordinary sum** (`Add.sum` in [Add.antt](blocks/Add.antt)): the answer is `total A n`, which is 0 for no words, and otherwise the sum so far plus the next word, modulo 2^64. Only here it's used that addition is associative.

**What isn't covered:**

- **Another size of the blocks.** `mapreduce(abs2, +, A)` has blocks of 4,096 in Julia 1.14.0-rc1, so `Routes` doesn't hold for it.
- **Floats,** where the order matters most. For `sum(A)` of a `Vector{Float64}` [float-sum](float-sum) has the same order, and a bound for the error in every order that the compiler may choose inside a block.
- **An `f` or `op` that throws for some word, allocates, or gives something else than an `Int64`.** `maximum(A)`, `prod(A)` and others have no `Routes` here. Each call takes its own lines, and its code has to be in the image.
- **In which order `f` and `op` run.** The theorem is about the answer and the heap, and with an `f` that leaves nothing behind nobody can see it.

## One proof for several folds

`foldl(op, A)`, `mapfoldl(f, op, A)`, and a reduction with `init` go through two other methods of `Base`: `_foldl_impl` and `_mapreduce_dim`. `Kernel.correct` in [Kernel.antt](one-fold/Kernel.antt) is one proof for both: from the left to the right, for every length and all words. It asks for a law about one call, and the frames of the two are checked separately.

- **Fifteen folds from six laws.** `Compose.public_fold` in [Compose.antt](one-fold/Compose.antt) takes a law for `f` and a law for `op`, and gives the theorem for `mapfoldl(f, op, A)`. The laws are for `+`, `*`, `-`, and for `-x`, `x + k` and `x * k` with every `k` ([Laws.antt](one-fold/Laws.antt)). With `f` left out, with `identity`, and with these three, that's 5 times 3.
  Three of the fifteen are `foldl` once more under the name `mapfoldl(identity, op, A)`.
- **Seven of the twelve pairs `(f, op)` for `mapfoldl` weren't exported.** The image has runs of five. For the others their two functions are there, and AnTT checks how Julia puts them together.
- **With `init`:** `mapreduce(x -> x + k, -, A; init = z)`, `sum(x -> x + k, A; init = z)` and `maximum(x -> x + k, A; init = z)`, for every `k` and `z` ([Keyword.antt](one-fold/Keyword.antt)). The functions around the loop allocate when a keyword is given. The theorem gives the whole heap with these objects, and says that without them it's the heap from before.

## Twenty that the scripts had never seen

[The rule](frozen/DRAW.md) was committed first, with the scripts as they stood after the first draw. Then 20 functions were drawn that are in none of the older draws ([draw.tsv](frozen/draw.tsv)), and the scripts were run on them once, with nothing adapted.
**They prove 3 of 20.** `last` they knew: it's one of the seven calls outside the draws. Without it they prove 2 of 19, and neither of those two reads a word of the vector.

| Drawn | Result |
|---|---|
| 2 `ndims(A)` | **proved.** It never looks into the vector |
| 4 `last(A)` | **proved**, and known before |
| 14 `foldl(A, x)` | **proved.** The vector stands where the function belongs, and the number is what is folded over. A number is a collection of one element, so the answer is `x` |
| 1 `count!(A, B)`, 7 `cmp(A, B)`, 8 `argmax(A)`, 9 `collect(A)`, 13 `keepat!(A, i)`, 18 `circshift(A, i)`, 19 `circshift!(A, i)` | not tried: a loop |
| 3 `copy(A)`, 15 `insert!(A, i, x)` | not tried: new storage |
| 12 `pop!(A)`, 17 `splice!(A, i)` | not tried: more than one address |
| 6 `values(A)`, 10 `real(A)` | no proof written: the answer is the vector itself, and the script only knows answers that are numbers or Booleans |
| 16 `push!(A)` | no proof written: the answer is too large to print within the limit |
| 5 `findlast(A)` | AnTT refused the proof: the script split at the wrong test |
| 11 `all(A)`, 20 `copyto!(A, i)` | AnTT refused the proof: the script guessed a wrong ending |

`frozen/run.sh` does all of it again. The script that writes the proofs, [seek.ts](seek.ts), is unchanged since then, letter for letter. `Trace.antt`, which it reads the runs from, has one mark more, for a new storage; `zero` needs it.

## The twenty of the first draw

[DRAW.md](DRAW.md) has the rule, and [draw.tsv](draw.tsv) the draw. The hat holds 96 exported functions of nine source files on arrays, with one ticket each. The "old lots" there are [blind-20](../../unknown-inputs/blind-20) and [next-method](../../unknown-inputs/next-method). `A` is a `Vector{Int64}`, `i` and `x` are `Int64`.

| Drawn | Lines for it alone | Result, for every length, all words and every `i` and `x` |
|---|---:|---|
| 1 `prevind(A, i)`, 2 `sizeof(A)`, 13 `reverseind(A, i)`, 18 `lastindex(A)` | 0 | **proved.** They never look into the vector |
| 3 `setindex!(A, x)` | 8 | **proved.** There is no index: it writes if the length is one, and throws a `BoundsError` otherwise |
| 6 `zero(A)` | 70 | **proved**, for one word and up to 2^63 / 9: allocation, and [a loop that writes](#loops-that-write) |
| 8 `get(A, i, x)` | 0 | **proved**, with two uses of one test |
| 11 `findmin(A)` | 0 | **proved** by [the script for loops](#loops): the least word and its index, the first one of equal ones, and an `ArgumentError` on an empty vector |
| 14 `findnext(A, i)`, 20 `findfirst(A)` | 0 | **proved.** They look for a `true`, so on integers they give `nothing` past the end and a `TypeError` at the first word they read; `findnext` also a `BoundsError` |
| 4 `sizehint!(A, i)` | | no: new storage, and copying |
| 5 `popat!(A, i)` | | no: several addresses, and words are moved |
| 7 `A * i` | | no: a loop writes a new vector |
| 9 `setdiff(A, i)`, 10 `unique(A)` | | no: a loop with a hash table |
| 12 `minimum!(A, B)` | | no: loops over dimensions |
| 15 `setdiff!(A)`, 17 `intersect!(A)` | | no: two loops that filter |
| 16 `prod(A)`, 19 `extrema(A)` | | no: a loop that reduces, and [another algorithm from length 16 on](#loops) |

For the ten without a theorem nobody has tried a proof by hand. `survey.jl` runs each on five known vectors, and a loop, an allocation or more than one address sends it out of the reach of [seek.ts](seek.ts), which writes the proofs without a loop.

**Outside the draw:** `first`, `last`, `isempty`, `A[i]`, `A[i] = x`, `any(A)`, and whether two vectors have the same length, all written by the script.

## `any(p, A)`, for every predicate

`Callback.correct` in [Callback.antt](src/Callback.antt): **if the call `p(x)` answers with a `Bool` in a fixed number of moves and leaves nothing behind, then `any(p, A)` is true exactly if one of the words passes, for every length and all words, and the heap is as before.** `p` is any function object: a function, a closure, or another struct that can be called.

What has to be shown of `p` is `Pure p d test`, and it's about `p` alone. A frame waits for a result, and everything else is open: that frame, the stack below it, the heap, and the word `x`. After `d` moves the whole state is as if the call had just returned `test x`.
The proof for `any` was written once, by hand: that the type of `p` doesn't change which methods are called, one turn of the loop ([Orbit.antt](src/Orbit.antt)), and the induction ([Scan.antt](src/Scan.antt)).

[Predicates.antt](src/Predicates.antt) has the four that were tried. Each `Pure` is one line there, because AnTT can compute the call:

| Predicate | Moves for one call |
|---|---:|
| `iszero`, `isone` | 19 |
| `isnegative` | 7 |
| **`==(k)`, for every `Int64` `k`** | 85 |

For the last one, the image only has the function object `==(3)`. `Predicates.contains` puts an open word in the place of the 3. So one theorem says for every vector and every `k` whether `k` is in it.
An empty vector takes at most 145 moves. Otherwise it's 265 + `d` for the first word, and 107 + `d` for each further one.

**What isn't covered:**

- **One that leaves a trace.** `Pure` compares the whole state. So a `p` that writes, or allocates, isn't covered, not even if what it allocates is garbage. And its answer depends on the word alone, so it can't look into a vector that it has captured, or a global that changes.
- **One that doesn't always answer with a `Bool`:** `missing`, or an exception for some words.
- **A method that is added later.** The image holds the methods of its world, and a new one, for example of `any` for a certain type of `p`, can change which one is called. The code of `p` has to be in the image, too. For another `p` it takes a new image, and all is checked again.
- **The storage of an empty vector:** the definition gives it one of its own, where Julia shares it (crutcher/verne#3238). The answer is `false` in both.

### A cost that depends on the word, and `count(p, A)`

`Callback.correct` wants one number of moves for all words. `Vary.correct` in [Vary.antt](one-fold/Vary.antt) doesn't: `p` may take another number on every call. The answer is the same, and so is the heap. What's lost is the bound: it only says that the run ends. [Short.antt](one-fold/Short.antt) has an example, `x -> x < 0 || isone(x)`, with 8 moves for a negative word and 28 for every other.

**`any(p, A)` is true exactly if `count(p, A)` is positive** (`Transfer.equivalent` in [Transfer.antt](one-fold/Transfer.antt)). The two are run apart, each on the same vector, and they read different words, because `any` stops at the first one that passes. For every length and all words there's a number `m`, at most the length: `count` answers `m`, and `any` whether `m` is positive.

- It's proved from the same law about one call of `p`, and from `Routes`, that the type of `p` leads `count` where it should. Both are proved for three kinds: `==(k)` with every `k`, `x -> x < 0 || isone(x)`, and `iszero`.
- `any` leaves the heap as it was. `count` leaves what its wrapper allocates, and the rest as it was.
- For a `p` that can throw it would be wrong: `any` may stop before the word that throws, and `count` doesn't. The law excludes that.

## Loops

[The rule](folds/DRAW.md) of a second draw takes functions that only read one vector, give a scalar, and at lengths 5 and 8 go over the vector in one loop. 27 qualify, and 12 were drawn ([draw.tsv](folds/draw.tsv)).

| Drawn | Result, for every length below 2^63 and all words |
|---|---|
| 1 `argmax(A)`, 7 `findmax(A)` | **proved.** The first one of equal words wins. An `ArgumentError` on an empty vector |
| 3 `foldl(+, A)` | **proved.** The sum, modulo 2^64 |
| 5 `foreach(iszero, A)` | **proved.** It gives `nothing` |
| 9 `∉(iszero, A)` | **proved.** It asks whether the function `iszero` is an element: always `true` |
| 10 `iszero(A)`, 11 `all(iszero, A)`, 12 `any(iszero, A)` | **proved**, with the turn at which they stop |
| 2 `foldr(+, A)` | no: it goes backwards, and the script doesn't know that |
| 4 `extrema(A)`, 6 `sum(A)`, 8 `mapreduce(identity, +, A)` | no: **below length 16 Julia uses one loop, and from 16 on another algorithm** (`_mapreduce` in `base/reduce.jl`). The script notices that the loop isn't there at length 17, and stops |

- **Developed on this draw.** The grammar of what a loop can do was written while looking at these 12, so 8 of 12 says nothing about others. No function has a line of its own, but the sum, for example, has one use only. The eight have four loop bodies between them.
- **How:** [live.jl](folds/live.jl) finds which cells of the frame can still be read after the start of a turn. [synth.jl](folds/synth.jl) runs the call at lengths 1, 2, 3 and 5 and matches each of them with a constant, a position, or a sum or winner so far. [generate.ts](folds/generate.ts) writes the proof of one turn.
  AnTT checks it from an arbitrary earlier state, and `Fold.walk` does the induction. None of the three scripts is trusted.
- **`findmin`** goes the same way, as a 13th function. For that it needs no line of its own.
- **On an empty vector** the ending and the objects made on the way are copied from a run, and AnTT computes that run again.

### Loops that the script had never seen

[The rule](frozen-loops/DRAW.md) and the scripts were committed first. Then twelve new names were drawn ([first.tsv](frozen-loops/first.tsv)), and the scripts of [folds](folds) ran on them once, unchanged. **They prove 3 of 12.**

| Drawn | Result |
|---|---|
| 6 `in(iszero, A)`, 8 `mapfoldl(identity, +, A)`, 12 `argmin(A)` | **proved** |
| 2 `minimum(A)`, 3 `reduce(+, A)`, 5 `maximum(A)`, 9 `prod(A)` | no: [another algorithm from length 16 on](#the-switch-at-length-16) |
| 4 `findprev(iszero, A, length(A))`, 10 `findfirst(iszero, A)` | no: they search by index, and the script only knew loops that carry the word |
| 1 `issorted(A)`, 7 `mapfoldr(identity, +, A)` | no: what they keep from turn to turn isn't in the grammar |
| 11 `allequal(A)` | no: its answer isn't in the grammar |

Then [scan.jl](frozen-loops/scan.jl) and [scan.ts](frozen-loops/scan.ts) were written, for a search for the first zero from the front or from the back. They prove `findprev` and `findfirst` above, which count for nothing. All was frozen again. For the second draw only five names were left ([second.tsv](frozen-loops/second.tsv)), where twelve were planned. **Of these they prove 2 of 5.**

| Drawn | Result |
|---|---|
| 1 `findnext(iszero, A, 1)`, 5 `findlast(iszero, A)` | **proved** |
| 3 `lcm(A)` | no: another algorithm from length 16 on |
| 2 `isascii(A)`, 4 `gcd(A)` | no: what they keep from turn to turn isn't in the grammar |

**All five hits have a loop that the scripts knew from the draw before,** in the same method of `Base`: `in` that of `∉`, `mapfoldl` and `argmin` that of `foldl` and `argmax`, `findnext` that of `findfirst`, and `findlast` that of `findprev`. So the scripts carry over to other functions with a loop they know, and no new loop body was proved blind. `in(iszero, A)` asks whether the function is an element, and is always `false`.
**What the draws share with older ones:** the same calls `prod(A)` in the first draw here, `argmin(A)` and `allequal(A)` in [blind-20](../../unknown-inputs/blind-20), and `gcd(A)` in [next-method](../../unknown-inputs/next-method). Without them it's 2 of 9 and 2 of 4.

### Three loop bodies that are left

The 29 calls in the three draws of loops have ten loop bodies between them, counted by the method of `Base` that holds the loop. Seven have a proof here for at least one call. The other three were held out while the proofs of `sum` and of the folds were written, and then the script ran on them again. **0 of 3:**

| Held out | What it keeps from turn to turn |
|---|---|
| `issorted(A)` | the word before, and the next word with its position, already read. At the end that pair becomes `nothing` |
| `gcd(A)` | the greatest common divisor so far. It stops at 1, and it can throw: `gcd([1, typemin(Int)])` is 1, and `gcd([typemin(Int), 1])` is an `OverflowError` |
| `isascii(A)` | the words so far, put together with a bitwise "or", and the place in a range of positions. From 1,536 words on it goes over the vector in overlapping parts, so one loop isn't enough |

**It isn't a blind test, and it couldn't have come out otherwise.** The three had failed in the blind draws above, and the part of the script that looks for what stays the same, [synth.jl](folds/synth.jl), hasn't changed since. It stops at all three before a proof is tried. So the number says that the new theorems need somebody, or something, that finds the state of a new loop. `frozen-loops/run.sh` prints for which loops it isn't found.

**`issorted(A)` has a proof since then,** by the scripts of [learned-loops](../learned-loops), which were trained on it. Of 31 other loop bodies that those had never seen, they prove 2. `gcd` and `isascii` still have none.

### The switch at length 16

`_mapreduce` in `base/reduce.jl` uses one loop below length 16, and another algorithm from 16 on. Eight of the functions in the three draws of loops go through it.

- **Which way it goes, for all eight:** `minimum`, `maximum`, `reduce(+, A)`, `prod`, `lcm`, `extrema`, `sum` and `mapreduce(identity, +, A)`. For every length from 2 to 2^63 − 1 and all words, the run comes to the question after a fixed number of moves, takes the one side below 16 and the other from 16 on, and the whole state there is known.
- **The whole answer, for four, at the lengths 0 to 15:** `reduce(+, A)`, `sum` and `mapreduce` end with the sum modulo 2^64, and `prod` with the product, for all words and with the heap as before and one new type variable in it. There is no induction in it: a script lists the 16 lengths, and AnTT runs each on open words.
- **From 16 on `sum(A)` has [its answer](#suma-at-every-length), and the other seven have none.** For `minimum`, `maximum`, `lcm` and `extrema` nothing is proved below 16 either.

[write.ts](switch/write.ts) writes the proofs, on top of [Split.antt](switch/Split.antt), and [switch/run.sh](switch/run.sh) does it all.

### Loops that write

`fill!(A, x)` and `zero(A)` share one loop, in which the word `x` or 0 is written to one cell after the other. The induction is `Fold.walk` again, with the heap at the end as what has to come out. The proof of one turn is a template written by hand for these two, [write.ts](folds/write.ts).
About 25 of its lines are for `zero` alone: the new storage and the test of its size. [Zero.antt](src/Zero.antt) then says the result without the loop: a new header, and a new storage of `n` zeros.

### Two limits of `zero`

- **At length zero** the definition makes a new empty storage, and Julia takes the one that all empty vectors of the type share. `Zero.of_nothing` says only how the call ends.
- **Above 2^63 / 9 words** the definition throws an `ArgumentError`. Julia 1.14.0-rc1 throws an `OutOfMemoryError` up to 2^60 − 1 words, and doesn't even make a vector of 2^60. So no call `zero(A)` in Julia ends with that `ArgumentError`, and the theorem doesn't count it as an answer.

Both are on crutcher/verne#3238.

## What is proved

`correct` in `Case1`, `Case2` and so on, in `Fold1` to `Fold13` and `Sweep1`, which the scripts write, and in `Zero`, `Callback` and `Predicates`: after a stated number of moves the definition's run has this ending and this heap. The predicted answer has no step of the machine in it.

**Each ending that a theorem gives is one that Julia has.** It comes with its condition on the length, the index and the words, and in the comparison below each occurs in Julia, for the same input.
One side can't be taken: the script lists a `BoundsError` for `findfirst(A)`, and [Never.antt](src/Never.antt) proves that it doesn't happen.

- **What a caller sees** ([Observe.antt](src/Observe.antt)): after `A[i] = x` in range, the caller's `A` has `x` at `i`. `zero(A)` gives a new vector, and with at least one element also a new storage.
- **Two heaps that a program can't tell apart** ([Roots.antt](src/Roots.antt)): all paths from the roots show the same labels and agree on what is shared, exactly if the reachable parts correspond. Objects with other names are no difference, and garbage isn't seen. This covers words, structs, references and offsets into a storage; other values are compared as they are.
- **Why the ending alone isn't enough** ([Digits.antt](src/Digits.antt)): `digits(7)` and `digits(37)` end with the same reference. The heap has one cell for the first and a 3 in the second cell for the other.

No holes and no axioms. AnTT's own natural numbers, characters and strings are used.

**Only compared:** what 30 theorems answer, the ten of the first draw, the eight of the second and the twelve outside, `any` with its four predicates among them, with Julia 1.14.0-rc1, at lengths 0, 1, 2, 8 and 17: 1,262 calls. That is one vector of length 0 and three of each other length, with equal words and the least and greatest `Int64` among them, and up to eight indices. For `==(k)` there are seven `k`.
The scripts for the blind loops and for the switch do the same: 20 calls for each proof, and 192 calls at the lengths 0 to 15.
For the four reductions in blocks it's 396 calls at 15 lengths from 0 to 2,049, 1,023 to 1,026 among them, and there only the ending is compared. For the folds, the reductions with `init`, `any` and `count` it's 1,633 calls, nearly all at lengths up to 17.
Compared are the value, or the type of the exception with its index or value; whether a returned vector is the caller's and shares its storage; and the caller's vector afterwards. The message of an exception isn't compared.

## Empty vectors

In Julia `Int64[].ref.mem === Int64[].ref.mem` is true, and in the definition it's false (crutcher/verne#3238). Which statements does that touch?

| Statement | At length zero |
|---|---|
| `Sweep2.correct` and `Zero.correct`, the heap after `zero(A)`; `Observe.new_memory` | **Would hold for the definition and not for Julia.** All are stated for length at least one only |
| `Zero.of_nothing`, `Observe.new_vector`, `empty_header`, `empty_length`, `empty_input` | The same in both: `zero` of an empty vector is another vector, and both have length zero. Nothing is said about the storage |
| `Observe` on `A[i] = x`; `setindex!(A, x)` where it writes | The index is in range, so there is a word |
| `Fold1.correct`, the heap after `argmax(A)` | **At every length, the definition has one object more than Julia.** While it handles keyword arguments, `argmax` makes an empty `Vector{Symbol}` and drops it. The theorem counts a new storage for it; in Julia that storage is the shared one. Neither the answer nor `A` refers to it. The same holds for `argmin(A)` in the blind draw |
| `Digits` | 7 and 37 have one and two digits. No empty vector |
| The other nine of the ten, the eight loops of the second draw, the seven more calls, `fill!` and `any` | **The start differs, not the answer.** An empty input has a storage of its own here. In Julia it shares it with all empty vectors. None of these functions asks which storage it is, and at length zero each leaves the caller's vector as it was |

`trials.jl` also asks Julia whether `zero` of an empty vector still shares its storage, and stops if that changes.

## What the theorems don't say

- **They are about the definition, not about Julia.** What you have to trust: AnTT; that the definition does what Julia does; and that the images hold what Julia has. The comparisons test the last two on samples. The numbers of moves and all that the scripts write aren't trusted, because AnTT checks them.
- An image is fixed: nothing is said about methods that are added later.
- **The input is a plain, fresh vector.** Not one with spare room, not one that starts inside a larger storage, as after `popfirst!`, and not one whose storage something else refers to. For two vectors, the storages are apart.
- Only `Int64` as element type, and one thread.
- They hold for every length below 2^63, but a real vector is much shorter.
- The number of moves is a bound for the definition. It says nothing about speed.

**Tried, to see it refused** (`--mistakes`): a test `i < n` in place of `i - 1 < n` in `get`; the later one of two equal words in `findmin`, and in `argmax`; a loop that leaves out the last word; an `any(==(k), A)` that looks for the 3 of the image instead of `k`; and for `any` an invariant that leaves the words of `A` open. There AnTT still accepts the ending, and refuses the heap.
By hand, three wrong answers in the comparison with Julia: another index from `findmin`, a shared storage from `zero`, and another index in a `BoundsError`. For the switch: 17 in place of 16 in both theorems, its two sides exchanged, and a sum that isn't reduced modulo 2^64.
`blocks/run.sh --mistakes` has five: a cut one word behind the middle; blocks of 1,025; the right half before the left one; the proof for `sum` with `-` in place of `+`; and −1,023 for `mapreduce(identity, -, A)` on 1,025 ones. `one-fold/run.sh --mistakes` has four: a fold that starts with the second word; `x - u` for `u - x`; one number of moves for the predicate whose cost depends on the word; and an `any` that needs two words that pass.

## Run it

On x86-64 Linux with [the toolchain](../../../../TOOLCHAIN.md) and `bun`; no Bazel and no download. On six cores that all five scripts share, `arrays/run.sh` and the two blind tests take a bit over four minutes each, and the switch two.

```sh
export RATTLE=$HOME/src/rattle                    # Rattle's checkout
export ANTT=$RATTLE/antt/target/release/antt      # its proof checker
export JULIA=$HOME/julia-1.14.0-rc1/bin/julia
docs/frontier/rfc02/unknown-base/arrays/run.sh --mistakes
docs/frontier/rfc02/unknown-base/arrays/frozen/run.sh          # the blind test
docs/frontier/rfc02/unknown-base/arrays/frozen-loops/run.sh    # the two blind draws of loops
docs/frontier/rfc02/unknown-base/arrays/switch/run.sh          # the switch at length 16
docs/frontier/rfc02/unknown-base/arrays/blocks/run.sh --mistakes       # sum(A)
docs/frontier/rfc02/unknown-base/arrays/one-fold/run.sh --mistakes     # the folds, any and count
docs/frontier/rfc02/unknown-base/arrays/float-sum/run.sh --mistakes    # the error of a sum of floats
docs/frontier/rfc02/unknown-base/arrays/fast-comparison/run.sh --mistakes    # sum(a) > t, with native-sum before it
```

It makes both draws again and compares them with those kept here, writes four images and the comparisons with Julia side by side, lets the scripts write their proofs, and checks all with an empty cache, the definition included: 6,582 declarations in 59 modules.
All of it goes into a new folder under `$WORK`, or where `mktemp` puts it. `--keep` leaves it there; then `openbase/src/Case8.antt` is a good one to read, and for a loop `Fold3.antt`. `--warm` uses AnTT's cache.

## The files

| File | What it has |
|---|---|
| [Vector.antt](src/Vector.antt), [Access.antt](src/Access.antt) | the unknown vector, and what a passed test of an index pays for |
| [Cuts.antt](src/Cuts.antt), [Local.antt](src/Local.antt) | splits that keep the answer as a fact, for the result of a statement and for a local variable |
| [Fold.antt](src/Fold.antt), [Bridge.antt](src/Bridge.antt), [Watch.antt](src/Watch.antt) | the induction for loops, the frame at the start of a turn, and the runs on known vectors that place it |
| [Paint.antt](src/Paint.antt), [Commit.antt](src/Commit.antt), [Zero.antt](src/Zero.antt) | a storage that is filled word by word, one write of the definition, and `zero` |
| [folds](folds) | the second draw, and the scripts that describe a loop and write its proof |
| [frozen](frozen) | the blind test: its rule, its draw and its `run.sh` |
| [Orbit.antt](src/Orbit.antt), [Scan.antt](src/Scan.antt) | `any(p, A)`: one turn, and all turns |
| [Callback.antt](src/Callback.antt), [Predicates.antt](src/Predicates.antt) | the theorem for every predicate, and the four that were tried |
| [frozen-loops](frozen-loops) | the two blind draws of loops: the rule, the tables, and the script for searches |
| [switch](switch) | the switch at length 16 |
| [blocks](blocks) | `sum(A)` at every length, and the theorem under it. Start with [Whole.antt](blocks/Whole.antt), then [Reductions.antt](blocks/Reductions.antt) and [Add.antt](blocks/Add.antt) |
| [one-fold](one-fold) | one proof for several folds; `any` with a cost that depends on the word, and against `count` |
| [float-sum](float-sum) | `sum(A)` of a `Vector{Float64}`: how far it can be from the exact sum, whatever the order inside a block |
| [native-sum](native-sum) | the machine code of Julia 1.14.0-rc1 at `-O2` for the same call keeps to such an order, for two CPU targets |
| [fast-comparison](fast-comparison) | `sum(a) > t` in machine code that adds fast, and in order only if it's close: the definition's answer for all inputs |
| [calls](calls) | what blocks and one-fold share: the law of one call, runs put together without a known number of moves, and the induction |
| [Roots.antt](src/Roots.antt), [Observe.antt](src/Observe.antt), [Digits.antt](src/Digits.antt) | what a program can see of a heap |
| [Trace.antt](src/Trace.antt), [seek.ts](seek.ts) | runs on known vectors, and the script that reads a proof off them. It knows the names of no function, but some of its cases were chosen for these twenty |
| [Never.antt](src/Never.antt) | the side of `findfirst` that no input takes |
| [Told.antt](src/Told.antt), [trials.jl](trials.jl) | the comparison with Julia |
| [draw.jl](draw.jl), [survey.jl](survey.jl), [images.jl](images.jl), [Forget.antt](Forget.antt) | the first draw, its first look, the images, and a part of `--mistakes` |

Nothing that a script writes is trusted: a wrong guess is refused by AnTT. The laws for a result of a statement are in [Save.antt](../src/Save.antt), and `run.sh` derives those for a local variable from the same text.

## Next

1. **A script that finds the state of a new loop.** [learned-loops](../learned-loops) does it for loops that only read or write into the caller's vector, and knows few layouts: 2 of 31. `gcd` needs a loop that can throw, and `isascii` one in overlapping parts.
2. **More reductions in blocks:** `prod`, `reduce(+, A)`, and `maximum`, and `sum(abs2, A)` of floats, where a product and a sum can be rounded together.
3. **What the blind test missed for little:** an answer that is the vector itself (`values`, `real`), and a script that takes the ending on an empty vector from a run instead of guessing it. The script for loops does that already. Then freeze the scripts again, draw again, and count.
4. **A script for loops that write a new vector,** such as `A * i`. [new-arrays](../new-arrays) has the induction, with proofs by hand for six calls, among them `copy(A)` and `reverse(A)`.
5. **A vector that starts inside its storage**, or has spare room. `popat!` and `sizehint!` need it.
