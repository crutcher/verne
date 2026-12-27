# How Julia 1.14.0-rc1 finds a global name

For whoever builds versioned bindings and imports in Verne (#2868 layers 7 to 9: #2875, #2876,
#2877; #2354, #2355, #2356). For `main` today: [repair.md](repair.md). Loading: [loading](../loading/).

A *binding* is a module and a symbol. An *age* (world) is a point in the history of definitions.
"rc1" is Julia 1.14.0-rc1.

## The rules
Programs are in [programs/pairs/](programs/pairs/), each `NAME.jl` with rc1's answer in `NAME.out`.
Source paths are rc1's (`module.c` and `toplevel.c` are in `src/`, `module.jl` in `base/`).

1. **A new module binds and exports its own name.** A `module` uses Base and has its own `eval` and
   `include`; a `baremodule` sees Core. `self_public`, `bare_defaults` · `toplevel.c:41-62,140-164`,
   `module.c:627-639`
2. **Paths.** One leading dot is this module, each further dot a parent; without a dot, Core, Base or
   a loaded root. Components are read at the latest age. `mutual_names`, `path_error` ·
   `module.jl:30-68,101-124`
3. **`using .A`** adds A once to a search list. A's exported own name is what makes `A` visible, also
   through an alias. `alias_module` · `module.jl:139-146`, `module.c:1602-1642`
4. **`public` and `export`** bind no value. `export` also offers the name. Switching kinds is an
   error. The public flag is read live, the export flag by age. `public_conflict`, `old_public` ·
   `module.c:1720-1765,1786-1798`
5. **`using .A: x`, `import .A: x`, `import .A.x`** link to the source binding, exported or not.
   `as` can't turn a macro name into a plain one. `selective`, `macro_error` ·
   `module.jl:71-79,114-122`, `module.c:1555-1576`
6. **Conflicts.** A local binding or an earlier explicit choice wins over a later import (rc1 warns).
   `import` can upgrade a selective `using` of the same binding. An undeclared source is warned about
   and the link kept. `conflict_local`, `upgrade`, `import_before` · `module.c:1441-1550`
7. **Lookup** takes the module's own binding or explicit link first. Otherwise it asks every used
   module's exports, following their links and their own `using`s. A binding already on the path is
   skipped. `cycle_exit`, `explicit_offer` · `module.c:278-356,375-430,475-487`
8. **Combining offers.** An export with nothing behind it offers nothing. The same binding agrees
   with itself. Constants agree by `===`. Variables agree only as the same binding. Anything else is
   `UndefVarError`. The order of `using`s doesn't matter. `equal_const`, `distinct_cell`,
   `same_cell` · `module.c:137-190,390-407`
9. **Assignment.** A local definition may shadow an implicit name, also one already read. `global x`
   removes no import. `M.x = v` needs a variable (or a declaration) in M. A bare method definition
   extends an imported function only after `import`, not after `using M: f`. `local_shadow`,
   `redeclare_import`, `weak_store`, `extend_using` · `toplevel.c:319-357`,
   `module.c:937-975,1218-1276`
10. **Ages.** Old code sees the declarations, `using`s, export flags and links of its age. A
    variable's value is always the current one. A later `using` can make a name ambiguous for new
    callers. `old_cell`, `old_alias`, `late_conflict` · `module.c:303-317,1027-1041`
11. **A later constant is not seen by older code.** rc1 by default departs from this with a warning:
    see below. `old_guard` · `module.c:60-84,192-204,715-755,1012-1024`
12. **`isdefined`** follows the lookup. No value, a failed lookup or an unfilled binding is `false`.
    `@isdefined x` asks in its own module. `defined`, `old_macro` · `module.c:1046-1062`
13. **`Base.binding_module`** follows explicit links. For an implicit constant it searches again, and
    throws if there is no single source, even when the value is clear. `equal_owner` ·
    `module.c:985-997`
14. **`names`** lists public names, bound or not. `usings=true` adds each provider's exports once per
    provider, by the current `using` list. `names`, `names_duplicates`, `old_names` ·
    `module.c:2386-2473`
15. **Printing** drops a module prefix when `Main` sees the same binding, or the same constant, under
    the same name. `seen` · `base/show.jl:1137-1158`. *Not in the definition published here.*

## Older ages and later constants
rc1 lets code in an older age read a constant that was defined later, as a compatibility measure. It
warns: "Detected access to binding ... in a world prior to its definition world ... This code will
error in future versions of Julia". With `--depwarn=error` it already gives the strict answer:
`isdefined` is false and a read is an `UndefVarError`.

**So the rule is: an older age doesn't see a later constant.** Verne's
[world-age design](../../design/world-age.md) already says that such a read is refused (#5), and
#2877 keeps that. Following the rule needs no record of who looked at a name.

**Known difference: the definition copies rc1's default.** There the answer depends on an earlier
look. In [guard.jl](programs/repro/guard.jl), B and C both `using ..A`, and only B looks at the name
before A defines it. In the old age B then gets `false` and C `true`. With `--depwarn=error` rc1
prints `false`, then `false false`. Also different in that mode: `pairs/old_guard`,
`repro/fixed.jl`, `repro/partition.jl` and `repro/import_before_value.jl`.

To compare with the strict rule, run `graphs.ts compare` with `DEPWARN=error`. On the first 1,000
graphs of the fresh range (chosen before the run), 1,052 of 121,930 answers of the definition differ
from rc1 then. They are 526 reads (value and `isdefined`), in 394 graphs. In each, older code gets a
value from the definition and none from rc1, and a later constant statement sets that value.

## Where the definition copies doubtful behaviour of rc1
- [circular.jl](programs/repro/circular.jl): an explicit import closes the only path to a constant.
  The value stays readable, while `Base.binding_module` finds no source. Both modes do this.
- [partition.jl](programs/repro/partition.jl), [fixed.jl](programs/repro/fixed.jl): a used module
  that doesn't export the name still changes which older ages see it (default mode only).

These aren't claimed as proven Julia bugs. Separately, rc1 overflows its stack on some cycles
([invalidation.jl](programs/repro/invalidation.jl), [implicit.jl](programs/repro/implicit.jl)). The
definition gives an answer there.

## What was compared, and who predicted it
The AnTT definition computed every answer and saved it before rc1 ran. One author wrote the
definition, the program generator and the programs, so what that author didn't think of is in none.

- **15,000 generated module graphs**, 2 to 6 sibling modules: 14,994 agree and 6 end in rc1's stack
  overflow. **10,000 of them (seeds 0-9999) are the set the definition was repaired on** (the first
  version agreed on 4,887 of the first 5,000). The fresh range is seeds 10000-14999: 4,998 of 5,000
  agree, 2 overflow.
- Compared per read: value, `isdefined`, source module, public and export flags, and how often the
  name is listed by `names` with five flag settings. Compared per statement: its class of error.
- **Not covered:** the graphs use two plain names (`vx`, `vy`) and two macro names in each module,
  plus a few library names. Exact world numbers are not compared: the definition counts one age per
  top-level statement, **which is not rc1's count (see #2876 for that)**. Warnings are not compared.
  Not modelled: parsing, package loading, types and conversion, dispatch, deprecated bindings,
  tasks. Explicit-import cycles were kept out of the graphs.
- 482 further hand-chosen inputs agreed. Their adapter, which also holds rule 15, is not published.
**Proved about the definition, not Julia:** the order of two `using`s doesn't matter
(`using-order`); lookup is bounded on cycles (`cycles`); ordinary statements don't change what an
older age resolves (`frozen`, `chain-keeps`; first constants and root imports excepted); and when
a cached answer may be reused (`reuse`).

## Run it
```sh
docs/frontier/names/definition/check.sh                      # the definition and its theorems
cd docs/frontier/names/programs && bun run.ts pairs repro    # the programs on rc1
cd ../definition && export EVAL_WORK=$(mktemp -d)            # the fresh range again
for p in predict compare summary; do bun graphs.ts $p holdout 10000 5000; done
```

`JULIA` names rc1's `julia`; `RATTLE` and `ANTT` are read by `check.sh` and `project.ts`. The
definition is [definition/src/Bindings.antt](definition/src/Bindings.antt), 299 lines.
