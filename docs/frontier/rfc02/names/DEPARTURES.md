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

*These were the first tests. Stricter ones replaced them, see "Corrected after an independent check".*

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

## Corrected after an independent check

A second reader wrote 2,000 programs of his own and read the comparison. He found one wrong answer of the rule, and tests here that excused too
much.

**The wrong answer: a file that closes a circle of imports by name, in edition 1.14.** rc2 warns, and both names are undefined. The definition kept
them: [Loading.antt](../definition/src/Loading.antt) had edition 1.13's rule for circles written into it. Now each module has an edition, from the
module around it, and an import asks the edition of the module that it runs in, as `base/module.jl:106` does. The programs here couldn't show the
fault: none had a circle through a file, and all of them ran in edition 1.13, which a module made by `Module()` has. Programs 1000 to 1999 of
[files.ts](files.ts) are new and have such circles, in both editions, and the programs about loading now run in both.

**A second wrong answer, found by the stricter tests: the text of one error** (191 of the 15,000). A module assigns to a name that two used modules
give it, both with the same constant. rc2 then says "cannot assign a value to imported variable M6.vx" and names no other module, since there are two
(`update_implicit_resolution` in `src/module.c`). The definition named the first of them. It now says what rc2 says
([Globals.antt](../definition/src/Globals.antt), `had_from`).

**A third, found by a proof: a route of more than 18 relays.** The definition looks at no more than 20 places for one name. A read that needs more
stopped and said so. But the comparison of the old source with the new one, in an import, took "not found within 20" for "another thing", ignored
the import, and a later read could give another value than rc2. Now an import stops too, with the same words, if one of the searches that decide
it ran out (`import_unsure` in [Globals.antt](../definition/src/Globals.antt)). [long.ts](long.ts) has 720 programs with 12 to 23 relays and no
read before the end. Up to 18 relays the rule never stops; with 19 or more it does in 299 of 300 programs, and all that comes before the stop is
as in rc2. Before the repair, 19 of these programs were wrong, each with 19 relays. A search without a limit is still to be made.

**Number 9: the warning about a circle also comes when the name was never imported by name before.** A module has a name by a plain `using`, or its
own `global x` was replaced (number 6), and imports it by name from a module that has it from there by a plain `using`. rc2 takes the import,
and from then on the name is undefined in both, in both editions, without a word. The rule gives the same meanings and warns. These programs had
been counted under number 3, whose text asks for an earlier import by name and whose test in edition 1.13 they fail. They aren't number 3: in
edition 1.13 there is no import whose source could be kept. The reason to warn: rc2 does warn in the same place when the way back is an import by
name, and its text, "which is now undefined", is as true here. The cause in rc2 is the one of number 3 (crutcher/verne#3098).

**The tests now.** A whole answer is compared: every number, every byte of the standard error stream, action by action, and the text of each error.

- **For 2:** the program that stops at `w` must agree in the value, in `isdefined`, in the owner and in `isexported` together, and not only
  in what differed.
- **For 3 in edition 1.13:** rc2's whole answer without that import. If it was an `import`, one from the source that the name has already stands in its
  place: it turns `using` into `import` there too, as rc2 does in a circle that is made of imports by name only.
- **For 3 in edition 1.14, and for 9:** nothing but that one line may differ. And rc2 itself, stopped before and after the import, must say that
  the other module had the name before and that neither has it after.
- **For 6:** rc2 as it is, on the program without the replaced `global x`, and on the program as it was for all that comes before the import. Where
  the declaration did something else first, this can't agree, and the Julia with the repair is asked instead.
- **For 7:** the owner is the only thing that differs from the Julia with the repair, and it is the one that rc2 as it is gives on the program without
  the replaced `global x`.
- **For 8:** a single `0` at the front of each `toplevel` that a macro returns, and none elsewhere. That is the exact place: rc2 goes on into
  such a `toplevel` with the world from before the macro ran (`lower_step` in `JuliaLowering/src/eval.jl`). So the statement that is
  expanded too early is the first one inside, or the next one if there is none inside.
- **For ages:** the 32 programs that end with an `UndefVarError` run a second time with that error caught, so what comes after it is compared too.

A run that stops is never replaced by another one. An answer that ends with an error on both sides is counted apart.

| Set | Answers | Wrong | As listed | The same error on both sides | The same without an error |
|---|---|---|---|---|---|
| names | 15,000 | 0 | 822 | 8,649 | 5,529 |
| circles | 4,000 | 0 | 528 | 888 | 2,584 |
| loading, in each edition | 7,400 | 0 | 224 | 1,718 | 5,458 |
| files | 4,000 | 0 | 0 | 1,492 | 2,508 |
| ages | 1,445 | 0 | 343 | 32 | 1,070 |
| long routes | 720, of which 299 stop at the limit | 0 | 78 | 0 | 343 |
| the second reader's own | 2,000 | 0 | 185 | not counted apart | 1,815 the same |

As listed, by number:

- names: 309 by 2, 22 by 3, 419 by 6, 27 by 9, and 45 by two numbers (24 by 6 and 7, 12 by 2 and 6, 4 by 6 and 9, 3 by 3 and 6, 1 by 2 and 9, 1 by 2
  and 3)
- circles: 13 by 2, 254 by 3, 148 by 6, 102 by 9, and 11 by two numbers (7 by 6 and 9, 3 by 3 and 6, 1 by 2 and 3)
- long routes: 77 by 3, 1 by 9
- loading: 224 by 8; ages: 343 by 5; the second reader's own: 123 by 4, 62 by 6

In names and circles, "the same error" means that one of the actions in the program was refused on both sides, with the same text. 75 programs rest on the
Julia with the repair, 46 of the names and 29 of the circles. For all others rc2 as it is was enough. In 4 of the
names the lost name was a `global x` without a value, so only its owner shows that it had a meaning.

**Still not compared:** the `LoadError` around an error that ends a program, the hint after an `UndefVarError`, and the order between the output
and the standard error stream. `Base.delete_binding` isn't in the definition.
