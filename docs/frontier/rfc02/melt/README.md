# Does the definition of Julia melt away for one method?

[The definition](../definition) says what one *move* of a Julia program is: it takes the whole state (heap, tasks, methods, types) and gives the next one. All of it,
the choice of methods included, exists as one term of a small language, run by one interpreter (`one-evaluator` on the branch `rfc02/engines-fast`). [specialise.ts](specialise.ts),
517 lines, works out ahead of time everything in that term that doesn't depend on a method's inputs. **The question: is what's left compiled code, or still an interpreter?**

**The answer, for ten small methods on `Int64`: compiled code, up to the last move.** That one, the `return` or the `throw`, melts only if nobody called the method: how a value is delivered depends
on the statement that waits for it. So with an unknown caller the code stops before it and leaves it to the interpreter, for 2,752 to 3,388 instructions a call (8,382 for the `throw`). **This script isn't proved,** and the
specialiser gives up on many other methods: [of thirty drawn by lot](#thirty-methods-by-lot) 15 melt, and none of those goes round a loop. When it gives up, the interpreter goes on from the same state.
[melt-proof](../melt-proof) proves the code of a second, plainer script right.

| Method | Instructions a move, interpreted | Specialised, no caller | Above a caller, last move included | Size, instructions |
|---|--:|--:|--:|--:|
| `s`, a sum in a loop | 329,769 | 25.45 | 52.60 | 2,215 |
| `gcds`, by subtraction | 143,181 | 26.78 | 37.63 | 30,237 |
| `pairs`, two nested loops | 329,873 | 28.63 | 50.53 | 17,145 |
| `>` | 178,893 | 18.00 | 475.83 | 169 |
| `*` | 6,464 | 19.67 | 1005.00 | 60 |
| `per_round`, a new object in each round | 255,554 | 27.44 | 47.97 | 3,802 |
| `f`, a branch and a call | 305,060 | 20.13 | 185.80 | 580 |
| `two_boxes`, two objects | 206,750 | 26.48 | 72.17 | 1,590 |
| `raise_word`, a `throw` | 6,386 | 15.50 | 4201.00 | 32 |
| `g` | 641,840 | 20.17 | 583.00 | 122 |

Averages over 1,000 inputs. The first five were chosen, the others drawn by lot from [our example functions](../unknown-inputs); the list was committed before the first run.

**What an instruction is.** One arithmetic operation, one branch or jump, one copy of a register, one new pair, or one whole scan of a list. More than nine of ten build pairs, because the state
is written anew after every move: `*` is one product, one remainder and 54 pairs. So these numbers say that no interpreter is left. They're no machine instructions and promise no speed. Two scans
remain and count as one each, whatever their length: writing into the heap (`two_boxes`, `per_round`), and comparing two short lists of numbers for `!=` (`gcds`). Charged by length, with a
heap of up to 207 objects, `two_boxes` takes 34.58 and `per_round` 32.01; `gcds` 26.90. The interpreter's scans count as one too.

**What is known beforehand:** the program with all its types and methods, the chosen method, the types of its arguments, one thread, no `try` around the call in this frame. **Unknown:** the
arguments, the heap, how many objects there are. Serial numbers, published addresses, other tasks and caught exceptions are as at the start of a program in the table; hiding them too
(`HIDE=1`) changes nothing but the cost, by one or two pairs a move, which takes `pairs` to 30.89.

## Thirty methods by lot

| Of 30 methods from the 283 that our exported images have | |
|---|--:|
| melt, last move aside, **measured blind** | **15** |
| melt after one repair made with these in view: a vector's header is checked on entry, and the rest stays unknown | 19 |
| of the 19, ever returned normally | 14 |
| of the 19, can go round a loop | 0 |

The lot had quotas: twenty places went to kinds that we wanted to see (three methods that write to a vector, three that read one, four with a loop, two that throw, and so on), ten to any method. Of those ten, 6 melt blind
and 7 after the repair; of the four with a loop, none. So neither number is a share of the 283.

**Read 19 of 30 as "straight code melts".** Of the 14 that return, 12 took the same number of moves on every input we gave them: `length`, `firstindex`, `eachindex`, `axes1`, `midpoint`, `+%`, `-`, `<`, `bswap`,
`top_set_bit`, `unchecked_oneto` and a constructor, `Box`. `StepRange` and `UInt64(::Int64)` have more than one path. The four drawn for their loops all fail. Five only throw: four as Julia does,
and `collect_to!` with a `MethodError` where Julia returns the vector, since our image lacks a method of `iterate`. That one says nothing.

The blind count gave each method eight small inputs, words from 0 to 7 and vectors of up to four. With up to 150 harder ones each (`HARD=1`: the edges of `Int64`, wide random words, malformed characters,
vectors of up to 30) the code of all 19 still agrees with our interpreter on every state, and the same 14 return.

The other eleven, by the first obstacle: the length of a vector's memory, as soon as an element is read or written (`fill_with!`, `reverse!`, `swap_first!`, `_iterate_abstractarray`, `squares`); the limit on
blocks (`power`, `ndigits0zpb`); too many questions in one move (`acot`, `acotd`, `_string_n`); a tuple indexed by an unknown number (`dec`). [lot.tsv](lot.tsv) is the draw, [lot-results.tsv](lot-results.tsv) has each method.
The order: the specialiser was finished, then the lot was drawn, then the test program was written, then it ran once on them.

## Where it gives up

Before the lot we tried ten methods more, with no caller: the five example functions that the lot had left out, and five of `Base`. Five melt (`sref`, `sfield`, `twice`, `two_fields`, `abs`). Five don't:

* **`div(::Int64, ::Int64)`, `gcd`, `lcm`, `isqrt`:** the definition's own arithmetic asks an unknown number too many questions in one move: signs in a division, bits in a count of zeros.
  The limit is 32 questions a block. With 1,024, `div` melts into 32,570 instructions for one division. `gcd` still gives up, after 6.8 million instructions, and
  `isqrt` wasn't done after five minutes.
* **`power`,** a loop of nine lines: it needs 6,745 blocks, the limit is 2,048, and comes to 126,967 instructions. There's a block for each way in which registers share values, and those multiply.

None of these twenty takes an object from its caller, or reads one that it didn't make. A value of unknown type means a choice of methods at run time, and that wasn't tried.

## How we know

* **No lookup is left:** `audit.ts` counts every emitted instruction, also on paths that no input took. With no caller there's no projection, no way back into the interpreter, and of the 24
  shortcuts only the two scans above. We read the code of `*` whole and that of `s` in part.
* **It does the same:** after every move the whole state was compared with [counter.ts](counter.ts), our own interpreter of the language, 3.7 million times. **That isn't independent:** both use the same
  arithmetic and the same copy of the shortcuts ([native.ts](native.ts)), and a wrong heap write put there on purpose passed. [antt.ts](antt.ts) shares neither: AnTT itself runs the definition. On 18
  calls of the ten methods, 130 moves each, every state is the same, and it finds that mistake. Two thirds of the code for `pairs` ran on no input.
* **The script names no function of Julia and nothing of the definition's data.** What it does know: that three of the language's shortcuts (reading a map, writing one, comparing lists) always
  answer, that a read after a write to the same key gives what was written, for the last two writes, that a comparison has three results, and that a remainder should stay in the code even if it's
  known, or loops don't close; that rule is there for 64-bit arithmetic. Its limits were set by hand. The 24 shortcuts belong to the language and were made for this definition: they know its
  tags. Those that decide on types and methods all run beforehand.

## What a proof says, and what these graphs still lack

[melt-proof](../melt-proof) has the theorem, for graphs that pass a check: wherever the code stops, the definition reaches the same state after as many moves. Its graphs come from its own script. To pass the check, the
ones counted here would need the evidence written along with them: what each block relies on at a loop, and that the three shortcuts may be moved past what isn't known yet.

One gap that the proof showed is closed: the script dropped a step that takes half of a pair if nothing used the half, though the interpreter stops there when the value is no pair. Now one such step stays, as the check. That added
4 or 8 instructions to five of the thirty, none of the 19, and changed no other number here. A state that the definition can reach always has a pair there. Other assumptions of this kind are left: that
an unknown under arithmetic is a number, and that the three shortcuts find proper lists.

## Repeat it

**It runs on the branch `rfc02/engines-fast`**, which has `one-evaluator`; its definition is older than this branch's. There, with Bun and that folder's tools:

```sh
git checkout origin/rfc02/trunk -- docs/frontier/rfc02/melt
export RATTLE=... ANTT=... EVAL_WORK=$(mktemp -d) JOBS=1     # Rattle's checkout, the proof checker, scratch space
docs/frontier/rfc02/definition/check.sh --version
cd docs/frontier/rfc02/melt
export TERM_DIR=$(bun ../one-evaluator/generate.ts | tail -1)/work    # the definition as a term, half a minute
export STARTS=$(bun prepare.ts)       # the first state of each method, by AnTT
SAMPLES=10 bun table.ts controls after   # the ten; without SAMPLES, 13 minutes
export IMAGES=$(bun images.ts)        # every image, by AnTT
bun table.ts draw                     # the thirty, without the repair and with it
HARD=1 COUNT=40 bun measure.ts 15 after  # one of them on harder inputs: its rank plus 9
bun pool.ts > $EVAL_WORK/pool; bun draw.ts $EVAL_WORK/pool | diff lot.tsv -
bun audit.ts $STARTS; bun cost.ts $STARTS; bun antt.ts $STARTS
bun catch.ts; bun headers.ts; bun calls.ts   # a handler in the caller; vectors at an offset; calls inside a method
```

Other methods: `METHODS="Programs:power:2 Base:gcd:2" bun prepare.ts`, with the same variable for `audit.ts` and `antt.ts`: the image, the name, the number of `Int64` arguments.
