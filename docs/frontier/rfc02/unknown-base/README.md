# The definition of Julia on an unknown input

**What was found:** [the definition of Julia](../definition) can run a function of `Base` on an `Int64` that nobody knows, with its own step unchanged. What comes out is a small
program of questions about the input, proved to end as the definition's run does, for all 2^64 inputs. The proof that this is right is one lemma and not one for each of the definition's 445 primitives.

| Function of `Base` | Moves | Questions, ends | Proved, for every `Int64` |
|---|---|---|---|
| `checked_abs` | 75 | 3, 4 | ends as the small program does. It differs from `abs` at exactly one input, −2^63: there `abs` gives the number back and `checked_abs` throws an `OverflowError` |
| `sign` | 114 | 3, 4 | −1 below zero, 0 at zero, 1 above |
| `checked_neg` | 97 | 1, 2 | an `OverflowError` at −2^63, −x everywhere else |
| `div(1, x)` | 4 | none | **no:** the method finds no place to split, [see below](#where-it-stops) |

The moves are a budget: a run that has ended stands still.

## The idea

A run on an unknown input goes on by itself until something depends on the input. In Julia's code that is mostly a comparison, and the step writes its answer, a `Bool`, into the frame.
There the run is split in two: one goes on with `true` in that place, the other with `false`. Both have a known answer now and go on by themselves.

Why is that right? The real answer was one of the two, so one of the two runs has written back what was there already. **Writing back what you have just read changes nothing**
(`Save.restore`). So that run is the real one, whatever comes after it, also if that allocates or throws (`Save.fork_ok`, `Save.correct`). No property of a primitive is used.

Where to split is a guess: two known inputs, the probes, run side by side, and a place where they have different `Bool`s is one (`Discover.antt`). A wrong guess can make the result useless, but not wrong:
where the place doesn't hold a `Bool`, the small program gives no answer instead of a false one (`Discover.learn_ok`).

[unknown-inputs](../unknown-inputs) has the same aim by another road: its script writes a program and a proof for each function, which replays the definition piece by piece, and it handles loops, vectors and new objects.
Here there is no proof for each function to write, but so far only code without loops and one unknown integer.

## What is proved

About the definition, for one call on one thread, starting from an image that Julia's exporter wrote:

- **The general part**, for any function, any schedule of splits and any probes: if the small program gives an answer, it's what the definition's run gives (`Save.correct`, `Discover.sound`, `Discover.learn_ok`).
- **`checked_abs`**: AnTT prints the small program as a file of 577 bytes, [Saved.antt](src/Saved.antt), which needs no method table and no step. It's checked that the file is what was printed (`Real.generated`),
  that it means the same as the split run (`Real.extract`), that it always answers (`Real.always`), and that it ends as the definition does (`Real.replay`). `Impact.difference`, `iff_normal` and `on_normal` compare with `abs`.
- **Its whole final state**, heap and dead frame included, and not only how it ends: two known final states and a patch of six places, which was written by hand (`Whole.whole`).
- **As a shortcut in an engine** (`Shortcut.antt`, `Engine.antt`): an engine that jumps over all 75 moves at once is an engine in the definition's sense. Every other engine for this call ends within 75 of its own moves and tells
  its host the same (`Engine.any_engine`, `by_75`). The host sees that the call returned, or the name of the exception's type; it doesn't see the number.
- **`sign`** (`Sign.sign_is`) and **`checked_neg`** (`Negate.neg_is`): how they end, in plain words of arithmetic. Not their whole state, and no engine.

No holes and no axioms. AnTT's own natural numbers, characters and strings are used.

**Only compared:** Julia 1.14.0-rc1 and the definition on eight inputs for each of the four functions (`abs` is the fourth), 32 in all: the same bits, or the same type of exception. The message of the exception isn't compared.

## How much was new for the second example

`checked_abs` came first. The general part was then left as it was.

| | New lines | What they are |
|---|---|---|
| `sign` | 64, all in [Sign.antt](src/Sign.antt) | the call, the two probes, the small program, what it means. **No new general lemma.** The probes had to be chosen: 0 and −2^63 answer `x > 0` alike, so that question would have been missed; 1 and −2^63 don't |
| `checked_neg` | 71 in [Negate.antt](src/Negate.antt), 28 in [Deep.antt](src/Deep.antt) | the same, and a search that looks further. The first search only looks while the called function's own frame is on top, and finds nothing (`Negate.missed`): the question is asked two calls deeper. **No new general lemma** here either, since any guess is allowed |

For these two the small program was read off and written down by hand, and AnTT compares it with the split run by computing both.

## Where it stops

- **A primitive that decides before it writes.** `div(1, x)` runs `checked_sdiv_int`, which gives a quotient or throws a `DivideError` within one move, the third. No `Bool` is ever written, so there's no place to split:
  both searches find nothing (`Divide.missed`, `missed_deep`), and the run on an unknown input stays an unfinished expression from there on. A memory copy tests its length in the same way, by the code; that wasn't tried.
- **Not tried:** loops, more than one unknown input, unknown floats, strings or arrays. Each question can double the number of ends.
- **What the theorems don't say.** They are about the definition, not about Julia. They are about one finite image, and that the exporter wrote what Julia has is trusted. They say nothing about speed.
  The exception holds a reference to its message; that the reference is the same is proved, what the message says isn't stated.
- The exporter runs a function twice in one process, which can mislead it if the function changes something (crutcher/verne#3174). These functions change nothing.

**Tried, to see it refused:** the exceptional input moved by one, `sign` with its zero at 1, a split one statement further, one move fewer for `checked_abs`, and a definition whose `<` on integers is `≤`. AnTT refused each.

## Run it

On x86-64 Linux with [the toolchain](../../../TOOLCHAIN.md); no Bazel and no download. It takes about a minute.

```sh
export RATTLE=$HOME/src/rattle                    # Rattle's checkout
export ANTT=$RATTLE/antt/target/release/antt      # its proof checker
export JULIA=$HOME/julia-1.14.0-rc1/bin/julia
docs/frontier/rfc02/unknown-base/run.sh
```

It writes the two images and the comparisons with Julia, has AnTT print the small program for `checked_abs`, compares it with the file that is kept here, and checks everything with an empty cache, the definition included. All of it goes into a new folder
under `$WORK`, or where `mktemp` puts it; `--keep` leaves it there. `--warm` uses AnTT's cache. After a change of the definition the numbers of types in `Saved.antt` can be others: `--print` shows the new file and stops, and with `--keep` it is `printed.antt`.

## The files

| File | What it has |
|---|---|
| [Save.antt](src/Save.antt) | the lemma, and the split at given places |
| [Discover.antt](src/Discover.antt), [Deep.antt](src/Deep.antt) | the two searches for places |
| [Code.antt](src/Code.antt), [Pack.antt](src/Pack.antt), [Export.antt](src/Export.antt) | the form of the small file, the guess that fills it, and the call on `checked_abs`. The guess tries every question and end at −37, also those that −37 can't reach |
| [Saved.antt](src/Saved.antt), [Real.antt](src/Real.antt), [Impact.antt](src/Impact.antt) | the file, its proof, and the comparison with `abs` |
| [Whole.antt](src/Whole.antt), [Shortcut.antt](src/Shortcut.antt), [Engine.antt](src/Engine.antt) | the whole state, and the shortcut in an engine |
| [Sign.antt](src/Sign.antt), [Negate.antt](src/Negate.antt), [Divide.antt](src/Divide.antt) | the second and third example, and the one that doesn't work |
| [image.jl](image.jl), [trials.jl](trials.jl) | the images, and the comparisons with Julia |
| [first](first) | the experiment before this one: the same idea on a small machine of its own, for 15 programs that define methods while they run, with [its report](first/REPORT.md). It asks on which inputs two rules of Julia differ |

## Next

1. **Let a primitive show its decision before it writes a result.** Start with one split, at the test whether a division is allowed, and prove that taking the real arm gives the old operation back. Then try `div(1, x)`: a saved test for zero, the error, the quotient, and
   the whole final state. Stop if each caller needs a new proof, or if the whole step has to change.
2. **Can a debugger store a run as one example and a few changed cells?** `Whole.whole` gets a whole final state from two known ones and six changed places. Compare snapshots at the same stops of three runs, guess the edits, and check them on an open input. Start
   before the return, where the frame is still in use. Drop it if checking or storing the edits costs as much as running again from the last snapshot, or if the heap needs a new way to name objects for each program.
3. **How far it gets alone:** the methods drawn by lot in [unknown-inputs/blind-20](../unknown-inputs/blind-20), where that folder's scripts got a theorem for 4 of 20.
