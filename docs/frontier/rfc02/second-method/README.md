# The second method: from the definition of Julia to a proved jump, with no rule for its operator

The account below describes the original 330-event image. [Install](../install)
now generates interpreter cases too. The current image includes additions,
and the targets below refer to the current world.

[emit](../emit) writes a fast version of a Julia method together with its proof, but it knows each operation by a rule that a person wrote. Here a
script asks [the definition](../definition) instead: it runs the method on unknown inputs and reads off how many moves it takes, where it ends, what every
variable holds then, and what it returns.

**The answer, for two methods:** the script was made for `>` on two `Int64` and then frozen. `*` needed no new line. For both, the interpreter can jump
into compiled code, with a proof for all inputs, all callers and any heap, and it can still stop after every single move. Each has a small [program](generated) of its own
that shows it; neither is in `emit`'s table yet.

| | How sure |
|---|---|
| `>` takes five moves to its `return` and gives `y < x`; `*` takes two and gives the low 64 bits of the product. The whole frame is as [the target](Targets.antt) says, which was written by hand before the script | proved, by AnTT |
| Whatever the compiled code does, it's an exact number of the definition's moves, or it does nothing and the interpreter goes on | proved, by Rattle |
| It really jumps, stops after each budget from 0 to two past the end where single moves stop, and gives Julia 1.14.0-rc1's answer | ran, on 100 pairs of edge values each |
| The same proof is refused for `>` with its operands swapped, and for one move fewer | tried |

**Where it stops.** The proof starts at an exported image of Julia's lowered code, so the exporter is trusted. The interpreter must already have the method: `>` and
`*` were in it. And the script that turns a result into machine words ([call.ts](../emit/tools/call.ts), `compile`) has a fixed list of forms. It had one for a product
modulo 2^64 before this experiment, made for another one. A result with a form that isn't on the list needs a line there.

## Other calls

Six more were chosen by a list written before looking. The second column is the frozen script, which reads the interpreter's image. The third is [alone.ts](alone.ts),
which exports an image for the call and uses the older scripts: a function that does the whole call, with a theorem about its result and its number of moves. The
interpreter can't jump into that one.

| Call | Frozen script | As a function alone |
|---|---|---|
| `-`, `&`, `==` | theorem; two moves to the `return` | not tried |
| `ifelse(::Bool, ::Int64, ::Int64)` | no: the unknown condition stays in the state, and AnTT gives up after 50 million steps. With a case for each value of a `Bool` input ([split.ts](split.ts), 60 lines, made afterwards) seven moves either way | **theorem and code**, no line; that route takes such cases by itself |
| `~` | no: the interpreter's image doesn't contain it. A theorem with an image of its own | **theorem and code**, since `compile` has a line for `2^64 - 1 - x` |
| `<<` with a signed count | no: its body isn't in the image. With one of its own the run doesn't get to its end: the script never tries the two answers of an unknown test one by one, and the older one does | theorem, since `min` is on the list of names in [checker.ts](../unknown-inputs/checker.ts); the code needs a form for the signed shift to the right |
| `f(x) = x*x + 1`, which nobody had installed | theorem, ten moves to the `return`; no jump, since `lower.ts` takes the interpreter's image only | **theorem and code**, no line |

## What a method that the interpreter doesn't have still needs

The interpreter ([stackless](../stackless)) has each method written into it. The model is `twice`, also a function of one argument: some 25 lines in seven files.

1. `stackless/src/data.rt`: a name for the function and one for the method, each with its number in the image. `src/execute.rt`: the arm of `call1` that makes its frame.
2. `stackless/basis/src/Dispatch.antt`: its frame, its first state, and the lemma that the definition chooses it, six lines. `stackless/proofs/Lib.antt`: the case that uses the lemma.
3. `stackless/checkpoint`, `src/lib.rt` and `specs/Lib.antt`: its tags in a saved state. `stackless/lower.ts`: its number; that script writes the code itself.
4. The image. A new export gives every one of the 156 methods another number, even with nothing added, because the exporter has changed since. So either the new
   function and its method go to the end of the image's history, which should leave the old numbers alone and makes the world 332 instead of 330, or a script writes all the numbers.
5. Here: `lower.ts` line 13, which refuses any other image, and `main.rt.in`, whose calls have two arguments.

None of this depends on what the method computes, so a script could write 1 to 4 from the image and a list of names. It doesn't exist.

## What a method costs

On a busy machine (more work waiting than its 32 threads can do), so take these as orders of magnitude.

| | Lines by hand | Seconds |
|---|---|---|
| Jump, for a method that the interpreter has | 0; a target of ten lines if you want one | under 2 to derive, 6 to 8 for AnTT from an empty cache, 4 to 50 for Rattle |
| Function alone | 0; one probe that makes the call | 50 to 65: 16 to 20 for the image, 27 to 45 for Rattle |

A whole call, with making and dropping the machine, took 400 to 510 ns in single moves and 70 to 90 with the jump for `>`, and 230 to 270 against 80 to 90 for `*`: medians of two runs.
That compares with our own slow interpreter, and says nothing about compiled Julia. Making all this took 729 lines with the tests, and 27 in `emit`; `alone.ts` came afterwards and only calls older scripts.

## Run it

On x86-64 Linux with [the toolchain](../../../TOOLCHAIN.md), Bun and Julia 1.14.0-rc1. Set `RATTLE` to Rattle's checkout, `EVAL_WORK` to an existing scratch directory, and
`ANTT` and `JULIA` to the two programs if they aren't in their usual places. `alone.ts` also needs [what `emit --call` needs](../emit/README.md#a-complete-call-in-another-image).

```sh
nice -n 19 bun run.ts                                              # everything except alone.ts: three minutes once Bazel has built the crates below
nice -n 19 bun trial.ts '>' ii Greater                             # one theorem against its target; i is Int64, b is Bool
nice -n 19 bun alone.ts fresh.jl f Int fresh.jl:1                  # a function alone, compared with Julia
nice -n 19 bun alone.ts choice.jl ifelse Bool,Int,Int essentials.jl:894
nice -n 19 bun alone.ts more.jl '~' Int int.jl:385                 # '<<' Int,Int int.jl:617 gets its theorem and stops at the code
```

The theorems aren't kept here and **no Bazel target checks them:** `run.ts` writes them anew, twice, compares the bytes and has AnTT check them with an empty cache. They stay in
the directory that it prints, as `src/Facts.antt`, and `src/Accept.antt` holds them against the target. [generated](generated) has the two programs with their Rattle
proofs, which Bazel builds.

[Observe.antt](Observe.antt) runs the call, up to 12 times 256 moves. [derive.ts](derive.ts) reads the end of the run and writes the theorem. [lower.ts](lower.ts) hands it to
[emit](../emit/tools/write.ts) in place of its rules for instructions. [main.rt.in](main.rt.in) is the test and the timer.
