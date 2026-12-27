# Where the joined rule of names departs from 1.14.0-rc2

One rule says what a name means, in [Globals.antt](../definition/src/Globals.antt), and loading files asks that rule. It gives rc2's
answers except in the places below. **This list, the generators and the ranges below were committed before the rule was run on any
program.** What turns up later goes under "Found after the run", with its reason; the first list isn't edited.

rc2 is asked with `--depwarn=error`. By default it differs in many more programs, all of them under number 1.

## The list

| | Place | rc2 | The rule | Why |
|---|---|---|---|---|
| 1 | Code of an older world reads a constant that was first defined later, or asks `isdefined` for it | By default it gives the constant and `true`, with a warning at the first read. With `--depwarn=error`: `UndefVarError` and `false` | `UndefVarError` and `false`, whatever the option | The manual's world ages. rc2's own warning says "This code will error in future versions of Julia" |
| 2 | The same, when the older world has the name through `using`, or when `Base.binding_module` is asked in it | Also with `--depwarn=error`, the later constant changes answers of the older world: a name that was clear becomes ambiguous, and the owner of an unknown name is the later constant's module. It depends on whether somebody had looked before | Nothing that happens later changes what a name means in a world | A world is a fixed set of definitions |
| 3 | A module imports a name explicitly, and then imports it back from a module that has it from there by a plain `using` (crutcher/verne#3098) | No warning. In edition 1.13 the name is lost | In edition 1.13 the module keeps the source that it had. In 1.14 the name is undefined, as in rc2, and there is the warning about a cycle | `doc/src/manual/editions.md`, edition 1.14: the two editions differ just so, and it doesn't ask how the other module got the name |
| 4 | A name is imported explicitly from two modules whose constants are equal by `===` but are two objects, such as `const a = 1000` in both | "ignoring conflicting import", and the first source stays | One constant, so the later import counts, without a warning | `===` can't tell the two apart, and a plain `using` of both modules treats them as one, in rc2 too |
| 5 | The number of a world | A counter, with several steps for some definitions | The number of events so far | No text gives the numbers a meaning. Only differences between two are printed, in the family `counter` of the ages |

Example for 1. `f.jl` holds `const X = 1`, `y = 2` and `throw(13)`, one on a line:

```julia
try
    include("f.jl")
catch
    println(isdefined(Main, :X), " ", isdefined(Main, :y))
end
println(isdefined(Main, :X), " ", isdefined(Main, :y))
```

rc2 prints `true false` and `true true`; with `--depwarn=error`, and by the rule, `false false` and `true true`.

## How a difference is counted

A program that differs in any answer is wrong, unless each of its differences passes a test against rc2 itself:

- **For 2:** the question is about an older world `w`, and a constant of that name is defined after `w`. The rule's answer is then the one that
  rc2 gives when the same program stops at `w`.
- **For 3:** the program has an import that comes back by a plain `using`. In edition 1.13 the rule's answers are the ones that rc2 gives when
  that import is left out; in 1.14 only the warning differs.
- **For 4:** the two constants aren't the same object. None of the programs below has such constants: theirs are small integers, which rc2 keeps
  only once.
- **For 5:** only the printed difference between two worlds.

## The programs

| Set | Programs | Generator | Range |
|---|---|---|---|
| names | 15,000 | [graph.ts](graph.ts), as it was | 0 to 14,999, edition 1.14 |
| loading | 3,700 | [programs.ts](programs.ts), as it was, with both lowerers | all |
| ages | 1,445 | [ages.ts](ages.ts), as it was, but the family `first` (8 programs) catches the error that number 1 now gives | all |
| new: circles | 4,000 | [circles.ts](circles.ts), new | 0 to 3,999; even numbers in edition 1.14, odd ones in 1.13 |
| new: files | 1,000 | [files.ts](files.ts), new: a file that stops half way inside a `try` | 0 to 999, with both lowerers |

Each program is drawn from its number alone, by the generator of this commit.

## Found after the run

- **More of number 2: `names(m; all=true, world=w)`** (13 programs: 6 of the 15,000, 7 of the 4,000). A name that was only declared, by
  `global x`, is missing from the answer for an older world once a later `const x = 1` has come. Before, rc2 has it there. The reason is number
  2 itself: what comes later changes an older world. It is tested in the same way, by the program that stops at `w`.
- **Number 6: an import by name replaces a `global x` alone** (crutcher/verne#3042; added after the rule had run). rc2 ignores the import, with
  the warning "conflicts with an existing identifier". The rule takes it, with `import` and with `using M: x`, also under another name, and also
  when `setglobal!` had given that `x` a value. A global with a type or with an assignment in its own module still wins, as in rc2. The reason:
  the manual ranks `global x` without a type below an import by name, and lets the stronger one replace the weaker
  (`doc/src/manual/modules.md`, "Precedence order of definitions"); `src/julia.h` says the same of this kind of binding. The test: the
  rule's answers are those of rc2 with one more kind in the condition at `src/module.c:1546`, `btokind == PARTITION_KIND_DECLARED`. The
  Julia used for it has a second repair, for a global that is declared again after its deletion, which no program here does.
- **Number 7: who owns a name without a meaning, after such an import closed a circle** (7 of the 4,000). The Julia with the repair names the
  module of the replaced `global x`, since other modules keep the source that they had looked up. The rule names the same module as when the
  `global x` had never been there. The test: so does rc2 itself, on the program without that declaration.
- **Number 8: the world in which a statement's macros are expanded** (crutcher/verne#3060; 224 of the 3,700 programs about loading, all of them
  with JuliaLowering only). After a statement that leaves nothing to run, such as a macro that changes a constant and returns an empty
  `toplevel`, rc2 expands the next statement of a module's body in the old world. In an included file it doesn't, and neither does its older
  lowerer. The rule: each statement at top level is expanded in the newest world, wherever it stands, and all macros within one statement
  share one world (crutcher/verne#3110). The test: rc2 itself gives the rule's answer when the same program has a `0` around each statement
  of a module's body and of a `toplevel`. With that `0`, rc2 agrees on all 3,700 programs, with both lowerers. **The definition had copied this
  bug until then,** so the earlier count, none wrong of 7,400 answers, had said nothing about it.

What the first run also showed, and what was then repaired in the definition instead of listed: which module of a circle Julia names as the
owner, whether a repeated import in a circle warns again, and the errors for a macro whose name was imported (`generic_row`). The first run had
73 wrong of the 4,000 circles and 6 of the 15,000 graphs; the harness then also learned that defining a macro isn't a `const`.

The first run of the 3,700 programs about loading had 1,008 wrong, all of them programs with `using ..A: A` or `using Base: @eval`. The programs
and the rule stayed as they were; [programs.ts](programs.ts) now writes these three imports for the definition as the source has them. It had
named the module by a number that only the earlier loader understood, and had left out the first name of `using ..A: A, @emit as @change`.
