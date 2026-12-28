# The definition of Julia on an unknown input

**What was found:** [the definition of Julia](../definition) can run a function of `Base` on an `Int64` that nobody knows, with its own step unchanged. What comes out is a small
program of questions about the input, proved to end as the definition's run does, for all 2^64 inputs. The proof that this is right is one lemma and not one for each of the definition's 445 primitives.
Two unknown inputs need nothing new, and a second lemma covers a question that a primitive answers inside of one move.
**Vectors of unknown length, and loops over them, are in [arrays](arrays).** The rest of this page is about numbers, characters and Booleans.

| Function of `Base` | Moves | Questions, ends | Proved, for every `Int64` |
|---|---|---|---|
| `checked_abs` | 75 | 3, 4 | ends as the small program does. It differs from `abs` at exactly one input, −2^63: there `abs` gives the number back and `checked_abs` throws an `OverflowError` |
| `sign` | 114 | 3, 4 | −1 below zero, 0 at zero, 1 above |
| `checked_neg` | 97 | 1, 2 | an `OverflowError` at −2^63, −x everywhere else |
| `div(1, x)` | 4 | 1, 2 | a `DivideError` at 0, the quotient everywhere else. Without the second lemma the method finds no place to split |
| `div(x, y)`, `rem(x, y)` | 4 | 1, 2 | for every pair. A `DivideError` where `y` is 0. At (−2^63, −1) `div` throws, too, and `rem` gives 0 |
| ten functions [drawn by lot](#ten-functions-drawn-by-lot) | up to 337 | | **nine of the ten.** The tenth, `digits`, has a loop and a new array |

The moves are a budget: a run that has ended stands still. The ten were drawn from **small functions only**, and the expected answers in their proofs were **written by hand**.

## The idea

A run on an unknown input goes on by itself until something depends on the input. In Julia's code that is mostly a comparison, and the step writes its answer, a `Bool`, into the frame.
There the run is split in two: one goes on with `true` in that place, the other with `false`. Both have a known answer now and go on by themselves.

Why is that right? The real answer was one of the two, so one of the two runs has written back what was there already. **Writing back what you have just read changes nothing**
(`Save.restore`). So that run is the real one, whatever comes after it, also if that allocates or throws (`Save.fork_ok`, `Save.correct`). No property of a primitive is used.

Where to split is a guess: two known inputs, the probes, run side by side, and a place where they have different `Bool`s is one (`Discover.antt`). A wrong guess can make the result useless, but not wrong:
where the place doesn't hold a `Bool`, the small program gives no answer instead of a false one (`Discover.learn_ok`).

**The second lemma.** Some primitives decide without writing a `Bool`: a division gives a quotient or throws, within one move. For anything that comes after, `k`,

```
k (if q then a else b)  =  if q then k a else k b
```

(`Guard.pull`). `Table.table` applies this to the definition's table of binary intrinsics, once for all operations, types and operands: it exposes the test of the eight quotients and remainders and leaves the others alone.
`Lookup.certify` reads the operands at one place in a run. That it read the right ones isn't assumed: AnTT computes the move and what was read, and compares them.

[unknown-inputs](../unknown-inputs) has the same aim by another road: its script writes a program and a proof for each function, which replays the definition piece by piece, and it handles loops, vectors and new objects.
Here there is no proof for each function to write as long as the code has no loop; in [arrays](arrays) one induction serves the loops, and scripts write the rest.

## What is proved

About the definition, for one call on one thread, starting from an image that Julia's exporter wrote:

- **The general part**, for any function, any schedule of splits and any probes: if the small program gives an answer, it's what the definition's run gives (`Save.correct`, `Discover.sound`, `Discover.learn_ok`).
- **`checked_abs`**: AnTT prints the small program as a file of 577 bytes, [Saved.antt](src/Saved.antt), which needs no method table and no step. It's checked that the file is what was printed (`Real.generated`),
  that it means the same as the split run (`Real.extract`), that it always answers (`Real.always`), and that it ends as the definition does (`Real.replay`). `Impact.difference`, `iff_normal` and `on_normal` compare with `abs`.
- **Its whole final state**, heap and dead frame included, and not only how it ends: two known final states and a patch of six places, which was written by hand (`Whole.whole`).
- **As a shortcut in an engine** (`Shortcut.antt`, `Engine.antt`): an engine that jumps over all 75 moves at once is an engine in the definition's sense. Every other engine for this call ends within 75 of its own moves and tells
  its host the same (`Engine.any_engine`, `by_75`). The host sees that the call returned, or the name of the exception's type; it doesn't see the number.
- **`sign`** (`Sign.sign_is`) and **`checked_neg`** (`Negate.neg_is`): how they end, in plain words of arithmetic. Not their whole state, and no engine.

- **A decision inside a primitive**: `Table.table` for any binary intrinsic and any rest of the run, and with it how `div(1, x)`, `div(x, y)` and `rem(x, y)` end (`Divide.div_is`, `Division.div_is`, `rem_is`).
  `Template` has their whole final states, each from two runs on known inputs.

No holes and no axioms. AnTT's own natural numbers, characters and strings are used.

**Only compared:** Julia 1.14.0-rc1 and the definition on eight inputs for each of the four functions (`abs` is the fourth), 32 in all; and on 52 more for the ten drawn functions, `div` and `rem`: the same bits, or the same type of exception. The message of the exception isn't compared.

## How much was new for the second example

`checked_abs` came first. The general part was then left as it was.

| | New lines | What they are |
|---|---|---|
| `sign` | 64, all in [Sign.antt](src/Sign.antt) | the call, the two probes, the small program, what it means. **No new general lemma.** The probes had to be chosen: 0 and −2^63 answer `x > 0` alike, so that question would have been missed; 1 and −2^63 don't |
| `checked_neg` | 71 in [Negate.antt](src/Negate.antt), 28 in [Deep.antt](src/Deep.antt) | the same, and a search that looks further. The first search only looks while the called function's own frame is on top, and finds nothing (`Negate.missed`): the question is asked two calls deeper. **No new general lemma** here either, since any guess is allowed |

For these two the small program was read off and written down by hand, and AnTT compares it with the split run by computing both.

## Ten functions drawn by lot

[DRAW.md](draw/DRAW.md) has the rules, and was committed before any of the ten was looked at. The hat holds exported functions of seven source files of `Base`, with **at most 24 lowered statements**. So this says something about small scalar functions, and nothing about `Base` as a whole.
A pass is a theorem that gives the ending for every input as an expression without the machine in it. **Those expressions were written by hand**, and AnTT compares them with the run.

| Drawn | Unknown | Result |
|---|---|---|
| `isnegative`, `zero`, `\|`, `iterate` | one or two `Int64`, a `Bool` | no question: the run goes through ([Baseline.antt](draw/src/Baseline.antt)) |
| `firstindex`, `<<`, `size`, `min` | two `Int64` or two `Bool`s | one question, found by the search with two probes (the same file) |
| `fldmod1` | two `Int64` | **only with the second lemma.** Six places to split; the proof between them is 193 lines by hand ([Floor.antt](draw/src/Floor.antt)). Julia tests the divisor first and then changes the dividend, and both later divisions can still never fail ([Collapse.antt](draw/src/Collapse.antt)) |
| `digits` | an `Int64` | **no.** It loops, and answers a new array. Its ending is the same reference for 7 and for 37, and only the memory differs ([Wall.antt](draw/src/Wall.antt)), so a theorem about the ending alone would say nothing |

So 8 of 10 with the first lemma, and 9 of 10 with both.

## Where it stops

- **Loops** whose number of turns depends on the input. Each turn is a new question. [arrays](arrays) does the induction once, for loops of a few known kinds, and a script finds what is alive at the start of a turn. The scripts of [learned-loops](learned-loops) guess more of it, and still prove only 2 of 31 loops that they had never seen. The scripts in unknown-inputs write it.
- **What's in an array**, as input or as result. An ending holds a reference, and the theorems of this page don't follow it. Those in [arrays](arrays) do.
- **Other primitives that decide inside.** The table covers the two families of division. A memory copy tests its length in the same way, by the code; that wasn't tried.
- Each question can double the number of ends.
- **What the theorems don't say.** They are about the definition, not about Julia. They are about one finite image, and that the exporter wrote what Julia has is trusted. They say nothing about speed.
  The exception holds a reference to its message; that the reference is the same is proved, what the message says isn't stated.
- The exporter runs a function twice in one process, which can mislead it if the function changes something (crutcher/verne#3174). These functions change nothing.

**Tried, to see it refused:** the exceptional input moved by one, `sign` with its zero at 1, a split one statement further, one move fewer for `checked_abs`, and a definition whose `<` on integers is `≤`;
the two sides of `Guard.pull` exchanged, a table entry with its operands exchanged, `div(1, x)` with its error at 1, and `rem` with the error of `div`. AnTT refused each.

## Run it

On x86-64 Linux with [the toolchain](../../../TOOLCHAIN.md); no Bazel and no download. It takes about a minute on 4 cores.

```sh
export RATTLE=$HOME/src/rattle                    # Rattle's checkout
export ANTT=$RATTLE/antt/target/release/antt      # its proof checker
export JULIA=$HOME/julia-1.14.0-rc1/bin/julia
docs/frontier/rfc02/unknown-base/run.sh
```

It writes the images and the comparisons with Julia, makes the draw again and compares it with the one kept here, has AnTT print the small program for `checked_abs`, compares it with the file that is kept here, and checks everything with an empty cache, the definition included. All of it goes into a new folder
under `$WORK`, or where `mktemp` puts it; `--keep` leaves it there. `--warm` uses AnTT's cache. After a change of the definition the numbers of types in `Saved.antt` can be others: `--print` shows the new file and stops, and with `--keep` it is `printed.antt`.

## The files

| File | What it has |
|---|---|
| [Save.antt](src/Save.antt) | the lemma, and the split at given places |
| [Discover.antt](src/Discover.antt), [Deep.antt](src/Deep.antt) | the two searches for places |
| [Code.antt](src/Code.antt), [Pack.antt](src/Pack.antt), [Export.antt](src/Export.antt) | the form of the small file, the guess that fills it, and the call on `checked_abs`. The guess tries every question and end at −37, also those that −37 can't reach |
| [Saved.antt](src/Saved.antt), [Real.antt](src/Real.antt), [Impact.antt](src/Impact.antt) | the file, its proof, and the comparison with `abs` |
| [Whole.antt](src/Whole.antt), [Shortcut.antt](src/Shortcut.antt), [Engine.antt](src/Engine.antt) | the whole state, and the shortcut in an engine |
| [Sign.antt](src/Sign.antt), [Negate.antt](src/Negate.antt) | the second and third example |
| [Guard.antt](src/Guard.antt), [Table.antt](src/Table.antt), [Lookup.antt](src/Lookup.antt), [Divide.antt](src/Divide.antt) | the second lemma, the table of binary intrinsics, the operands at a place in a run, and `div(1, x)` without and with them |
| [draw](draw) | the ten drawn functions, `div` and `rem`: the draw, their images, proofs and comparisons with Julia. [Scan.antt](draw/src/Scan.antt) finds the six places in `fldmod1` that were first chosen by hand |
| [arrays](arrays) | vectors of unknown length, in three draws by lot: 3 of 20 functions that the scripts had never seen, 10 of 20 that they were developed on, and 8 of 12 loops; `sum(A)` at every length, with the order in which a reduction in blocks applies any `op`; an error bound for `sum(A)` of floats; and `any(p, A)` for every predicate that leaves nothing behind |
| [new-arrays](new-arrays) | calls that give back a new vector, at every length and by hand: `reverse`, `copy`, `collect`, `A .+ k`, `diff`, and `map` for three functions |
| [searchsorted](searchsorted) | `searchsortedfirst(A, x)` on a vector that isn't sorted: there is exactly one sorted vector of the same length with the same answers |
| [learned-loops](learned-loops) | scripts that learn a loop from known runs and prove it: 2 of 31 loops that were held out by lot |
| [image.jl](image.jl), [trials.jl](trials.jl), [prepare.sh](prepare.sh) | the images, the comparisons with Julia, and the start of both `run.sh` |
| [first](first) | the experiment before this one: the same idea on a small machine of its own, for 15 programs that define methods while they run, with [its report](first/REPORT.md). It asks on which inputs two rules of Julia differ |

## Next

1. **`digits`**, the one of the ten that is left: a loop and a new array of a length that depends on the input. [new-arrays](new-arrays) has both for other calls.
2. **More loops.** [learned-loops](learned-loops) has scripts that find the state that stays the same from turn to turn, for loops that read forwards or write into the caller's vector. 29 of 31 held-out loops need more, most of them because they write elsewhere.
3. **Can a debugger store a run as one example and a few changed cells?** `Whole.whole` gets a whole final state from two known ones and six changed places. Compare snapshots at the same stops of three runs, guess the edits, and check them on an open input. Start
   before the return, where the frame is still in use. Drop it if checking or storing the edits costs as much as running again from the last snapshot, or if the heap needs a new way to name objects for each program.
4. **A search that also writes the proof.** For the drawn functions the places to split are found by `Scan`, but the answers and the steps between are written by hand. Then count on calls from all of `Base`:
   [unknown-inputs/blind-20](../unknown-inputs/blind-20) has a lot of 20, of which that folder's scripts prove 4.
