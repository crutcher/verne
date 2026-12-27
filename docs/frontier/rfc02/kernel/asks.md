# How often does a program ask for an object's number, or for its address?

In our definition of Julia an object has no number until a program asks for one. An `objectid` can then be answered by a counter. In the [current definition](../numbers/README.md) a cast alone needs no digits. When the digits are needed the definition assigns the address itself and the object must stay. So: how often do programs on Julia's own `Base` do either?

**Answer.** An object's number is asked for seldom: by none of the 233 conformance programs, and by 220 of the 1,008 documentation examples, 200 of which do it only where `Base` builds the code of a generated function. A pointer into an object becomes an integer in 146 of the examples (14%), and in *every* program while Julia's parser and lowerer read its text; so if each of these asks outside, no program that is read by Julia's own parser runs without asking. But almost always (98.3% of the programs' own conversions, 99.0% of the reader's) the integer is only compared with null, or compared with or subtracted from a pointer into the same object, which needs no address; that leaves 56 examples, of which 55 only want to know whether two arrays share memory, and one prints the address. (All ran.)

**What follows for the design** (a guess, for whoever decides): it holds if the definition itself answers `==`, `<` and `-` of two pointers, and not if it takes `Base`'s methods for them as they stand, since `==(x::Ptr, y::Ptr) = UInt(x) == UInt(y)` (pointer.jl:310 to 313, read) converts twice. For `Base.dataids`, any number that differs from object to object would do.

## The programs' own (ran)

| | 233 conformance programs: median | 90% | most | with none | 1,008 documentation examples: median | 90% | most | with none |
|---|--:|--:|--:|--:|--:|--:|--:|--:|
| objects made, without strings | 21 | 142 | 8,021 | 0% | 48 | 490 | 35,015 | 0% |
| strings made | 2 | 22 | 2,004 | 16.7% | 6 | 102 | 29,960 | 15.8% |
| an object's number asked: times | 0 | 0 | 0 | 100% | 0 | 14 | 534 | 78.3% |
| ... different objects | 0 | 0 | 0 | 100% | 0 | 5 | 38 | 78.3% |
| the number of an immutable value with objects inside: times | 0 | 0 | 0 | 100% | 0 | 0 | 13 | 99.8% |
| **a pointer into an object made an integer: times** | 0 | 0 | 30 | 98.7% | 0 | 2 | 16,338 | 85.5% |
| ... different objects | 0 | 0 | 10 | 98.7% | 0 | 1 | 2,448 | 85.5% |
| **... without null and the same object: times** | 0 | 0 | 0 | 100% | 0 | 0 | 52 | 94.4% |
| ... different objects | 0 | 0 | 0 | 100% | 0 | 0 | 15 | 94.4% |
| an integer made a pointer into an object: times | 0 | 0 | 0 | 100% | 0 | 0 | 0 | 100% |
| any other pointer made an integer (null, C's memory, layouts): times | 56 | 488 | 6,370 | 0% | 218 | 1,248 | 111,846 | 1.5% |

One example (`mathconstants-3`, which prints a `MethodError` with the closest methods) makes 16,338 of all 21,976 conversions in the examples. The objects whose address was asked are 1.1% of the objects and strings that the examples make, and 0.07% without null and the same object.

## Where, and what the integer is for

The programs' own, both sets together, by the number of programs (counts ran, uses read in `Base`):

| | Place in `Base` | What for | Programs | Times |
|---|---|---|--:|--:|
| 1 | `String(::Vector{UInt8})`, strings/string.jl:116 | `==` within one object: does the vector begin where its memory does? | 56 | 1,194 |
| 2 | `dataids(::Memory)`, abstractarray.jl:1632 | do two arrays share memory? (`!=` and `in`, then dropped); asked by `.=` and the general `copyto!` | 49 | 292 |
| 3 | `memchr`, strings/search.jl:182 | the difference of two pointers into one string | 42 | 532 |
| 4 | the same | was anything found? (null) | 42 | 266 |
| 5 | `unsafe_string(p, n)`, c.jl:90, as in `String(::SubString)` | null | 17 | 16,500 |
| 6 | `unsafe_string(p)`, c.jl:94 | null | 8 | 1,484 |
| 7 | `unsafe_copyto!` of two memories of different types, genericmemory.jl:230 | `<` and `>` between two objects: which end to copy first | 8 | 48 |
| 8 | `memrchr`, strings/search.jl:246 | a difference within one string, and null | 7 | 45 |
| 9 | `==(::Cstring, ::Ptr)`, strings/cstring.jl:59 | null | 6 | 1,476 |
| 10 | `homedir`, path.jl:782 | null | 6 | 123 |

After these come only `open` (null, 5 programs), `_parentsmatch` (multidimensional.jl:1156, `==` between two arrays' memories, 2) and `show(::Task)` (task.jl:109, 1). **`show(::Task)` is the only one that lets the number out**; the `show` of a `Timer` does the same (asyncevent.jl:323, read), and no program ran it. An example of `Base.summarysize` also asks for the `objectid` of two *pointers*, whose address goes into the number without an integer in between (ran).

| Use (ran) | The programs' own | The reader's |
|---|--:|--:|
| compared with null | 19,869 (90.3%) | 772 (0.4%) |
| `==`, `!=`, `<`, `>` within one object | 1,194 (5.4%) | 193,292 (98.3%) |
| difference within one object | 562 (2.6%) | 638 (0.3%) |
| compared with a pointer into another object | 92 (0.4%) | 20 (0.0%) |
| `dataids` | 292 (1.3%) | 1,936 (1.0%) |
| printed | 1 | 0 |
| alignment (`&` or `%` by a small number) | 0 | 0 |

An object's number is asked for by `generated_body_to_codeinfo` (expr.jl:1853, an `IdSet` of bindings; 206 examples), by the persistent dictionary behind scoped values (hamt.jl:122; 6), by `show` of a type with `where` (show.jl:846; 5) and by the TOML parser's `IdSet`s (5).

## Reading the text, apart (ran)

| | Conformance: median | 90% | most | with none | Documentation: median | 90% | most | with none |
|---|--:|--:|--:|--:|--:|--:|--:|--:|
| an object's number asked: times | 90 | 368 | 40,114 | 0% | 218 | 344 | 3,277 | 0% |
| a pointer into an object made an integer: times | 38 | 240 | 20,070 | 0% | 146 | 192 | 420 | 0% |
| ... different objects | 19 | 118 | 10,035 | 0% | 73 | 97 | 224 | 0% |
| ... without null and the same object: times | 0 | 0 | 54 | 94% | 0 | 4 | 66 | 72% |

The numbers are those of JuliaLowering's scope layers, keys of its `Dict`s; the conversions are nearly all `String(::Vector{UInt8})`. An empty program asks for nothing, of its own or while it is read. `println(1)` asks for nothing of its own, and 6 times on 3 objects while it is read. The loop around the documentation's inputs adds nothing. Before any text is read, `include` converts 14 or 16 times on 3 objects, all against null or within one object; that is in no table here.

## What is counted, and what isn't

- "Reading" is every call into JuliaSyntax and JuliaLowering, with the macros they expand. Type inference that the kernel runs as data, and the message for an error that ends the program, are no steps of the program and in no table (`--phase 2` shows them).
- Left out as this kernel's own: boxes of immutable values, its table of types, the objects behind C's memory. The numbers of types, modules, symbols and plain values, which have no address in them, `asks.py` shows in a row of their own.
- A comparison of two pointers is two conversions, if both point into objects. Its use is told by `Base`'s method of two pointers, else by reading the place that converts.
- Not seen: `===` of two pointers (no integer is made), and a pointer stored in memory and read back as an integer. An object of the image is found by what lies before the address, so one could be missed.
- 77 examples stop at something the kernel lacks (18 at MPFR, 17 at a file to write), and count up to there. All programs are small tests and examples; no package is among them.

## The checks (ran)

The kernel's answers are the same with the counters: 231 of 233 (`boundscheck` differs and `many_methods` runs out of steps, both before and after; its counts here are from a run with enough steps, where it agrees), with the same number of steps in each; and 929 of 1,008 examples, each output the same byte for byte. Five programs in `crates/verne/kernel/tests/asks` say their numbers beforehand; all 11 numbers hold, but one (`IdSet`, two questions for each `push!`) was written down only after the first run.

```
bazel build //crates/verne/kernel:kernel_unproved
KERNEL IMAGE run PROGRAM.jl --asks FILE
python3 crates/verne/kernel/asks.py --check KERNEL IMAGE
python3 crates/verne/kernel/check.py KERNEL IMAGE JULIA --native FOLDER --asks A tests/conformance/run tests/conformance/unsupported
python3 crates/verne/kernel/tests/docs/docs.py KERNEL IMAGE JULIA OUT --asks B
python3 crates/verne/kernel/asks.py A B [--phase 1] [--places 20]
```
