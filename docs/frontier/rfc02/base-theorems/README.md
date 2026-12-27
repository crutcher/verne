# Can six of Verne's stand-ins give way to Julia's own source?

Verne answers some functions of Julia's `Base` itself, with a stand-in, until it can run Julia's source for them.
**The question: for `isdigit`, `iscntrl`, `isxdigit`, `!=`, `>` and `>=`, does the source from 1.14.0-rc1 give what the stand-in gives?**

**Yes, proved for every argument that Verne has:** the same returned value and the same exception. Only a refusal can differ, for `>` and `>=`
with a named tuple: both refuse, but codes R4600 and R4601 can trade places, because the source swaps the arguments first.

This is about the one method that runs, with everything it calls still a stand-in. It doesn't say that Julia gives the same answer: where a stand-in is
wrong, the source on Verne is wrong in the same way. `(:a,) > (:b,)` is false in Julia and a MethodError on both routes here.

## Repeat it

It needs a newer Verne than this branch has. It passes on `main` at `df4811234` and at `4f8831d69`. There, from the repository root:

```sh
git checkout origin/rfc02/trunk -- docs/frontier/rfc02/base-theorems
nice -n 19 bun docs/frontier/rfc02/base-theorems/check.ts
```

Set `EVAL_WORK` to an existing scratch directory. Use Bun, the Rattle checkout
pinned in [TOOLCHAIN.md](../../../TOOLCHAIN.md), its AnTT checker and Julia
1.14.0-rc1. Set `RATTLE`, `ANTT` and `JULIA_BASE` to the checkout, checker
executable and installed `share/julia/base` directory if they differ from
[check.ts](check.ts)'s defaults. The command creates a fresh project under
`EVAL_WORK`. It runs one `antt report --no-cache --process-memory 8GiB` and
leaves `report.json` there. It checks the verdict, imports, holes, assumed
items and presence of each source theorem. Every module must have been
elaborated during this run with zero reused declarations.

## What is compared

[Lib.antt](src/Lib.antt) pairs each source with a single sealed body and a law
about running **that same body**. Fuel counts statements after entry. Every
larger budget also works.

| Source in rc1's `base/` | Verne arguments | Fuel | Witness in Lib |
|---|---|---:|---|
| `strings/unicode.jl:499` | `isdigit` on Char | 9 | `source_digit` |
| `strings/unicode.jl:568` | `iscntrl` on Char | 14 | `source_cntrl` |
| `strings/unicode.jl:659` | `isxdigit` on Char | 28 | `source_xdigit` |
| `operators.jl:323` | `!=` on any pair | 7 | `source_ne_all` |
| `operators.jl:428` | `>` on any pair | 5 | `source_gt_all` |
| `operators.jl:484` | `>=` on any pair | 5 | `source_ge_all` |

[Chars.antt](src/Chars.antt) uses the three predicates in
[Classes.antt](../../../../crates/verne/eval/specs/Classes.antt). They test
the packed Char word, including malformed characters. At each short-circuit
jump the proof follows both Boolean results and accounts for the fuel left.
The stand-ins take one Char. Julia's signatures take `AbstractChar`.

The comparisons quantify over every pair of
[Value](../../../../crates/verne/base/specs/Lib.antt) constructors. This
includes Bool, Int64, the other fixed-width integers, BigInt, Float64, Char,
String, SubString, tuples, Int64 unit ranges, symbols, instances, references,
types, functions, modules and `nothing`. Mixed types and nested values are
included. A pair can return a Boolean, raise an exception or be refused.
[Words.antt](src/Words.antt) also gives the exact Boolean on Int64 words.
The stand-ins cover the two-argument methods. The one-argument methods
return `Fix2` in Julia and are outside the laws.

* [Equality.antt](src/Equality.antt) gets the exact outcome of `!=`, including
  refusal. It handles both plain equality and the NamedTuple path.
* [Order.antt](src/Order.antt) treats both order tests together. It covers
  mixed numbers, tuple recursion and ranges. [Guards.antt](src/Guards.antt)
  and [Routes.antt](src/Routes.antt) add text, SubString views, error
  arguments and the guards on the builtin call.
* [Reverse.antt](src/Reverse.antt) requires identical outcomes unless the
  NamedTuple guard fires after the promotion check. On that path both sides
  refuse. [Held.antt](src/Held.antt) computes R4601 if the first argument
  is itself a named tuple and the other contains none. It computes R4600
  otherwise. The guard looks inside tuples and instance payloads.
  [Example.antt](src/Example.antt)
  gives a concrete caller with `(x = 1,)` and `1`. The stand-in reports R4601
  and the method reports R4600. Use `source_gt_returns` and `source_ge_returns`
  when only returned values matter.

## Where the proof begins and ends

The script checks a digest of the pinned lines from each file. It writes
the lines, including each LF, as AnTT byte strings. [Source.antt](src/Source.antt)
uses Verne's lexer, parser, validation, AST conversion and `run_base` under
the difftest limits. Each line starts from a new process. Success means
Base sealed with exactly the complete `CodeInfo` in [Code.antt](src/Code.antt).
These records are the normal forms of `bodies` for the six lines. The kernel
compares every field, even unused slots and dead code.

[Call.antt](src/Call.antt) compares `EvalIr.runner` at `call_entry` with
`invoke`. The runner must finish for any caller, method list, positive depth,
foreign binding and initial state. The process, world and foreign state stay
unchanged. `same_call` restores the caller's frame when the outcomes agree.
`machine` transfers successful returns, process and foreign state to the
explicit stack at the CLI depth. [Quiet.antt](src/Quiet.antt) proves the
comparisons leave the caller unchanged. [Inner.antt](src/Inner.antt) checks
the inner call's dispatch and deferral behavior.

The standalone project copies the imported specs and lemmas unchanged.
[types.ts](types.ts) reconstructs the data declarations and constants that
Rattle normally generates. Trust that translation, source extraction,
Verne's specs, AnTT and its native number, character and string extensions.
These extensions account for `trust.clean` being false in the report.
The command does not build the executable.

The laws concern selected methods with the current builtin table. For
example, `isdigit` uses the current `>=` stand-in. Replacing both together
would require checking how that inner call resolves and how much fuel and
depth it needs. The laws do not cover dispatch into the outer method,
loading all of Base or its Unicode module, deleting rows, exhausted budgets,
or agreement of Verne's underlying operations with Julia.
