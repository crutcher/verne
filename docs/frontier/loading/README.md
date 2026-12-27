# How Julia 1.14.0-rc1 loads a program

For whoever builds `include` and the start of Base in Verne (#2355, #2356). Rules first, then
programs, then the definition. Names are in [../names/](../names/).

A *thunk* is one piece of lowered code ready to run. An *age* (world) is a point in the history of
definitions. A *splice* replaces a returned top level with its children. "rc1" is Julia
1.14.0-rc1 with its default lowerer, JuliaLowering; "flisp" is the same binary with
`JULIA_USE_FLISP_LOWERING=true`.

## The rules

Programs are in [programs/](programs/), each `NAME.jl` with rc1's answer in `NAME.out`. `JL` is
rc1's `JuliaLowering/src/`.

1. **A macro expands in the age saved when the next piece of code was asked for.** A returned top
   level is walked in that age, and even an empty one need not refresh it. A thunk or module
   boundary may. `first/timing`, `first/too_new` · `JL/eval.jl:100-157,847-881`
2. **A block or `let` is expanded as a whole before its statements run.** A top level inside it is
   evaluated on its own at run time, outside the `let`'s locals. `more/block`, `more/let_scope` ·
   `JL/macro_expansion.jl:358-390`, `JL/desugaring.jl:4509-4527`
3. **A macro is found by its binding and method in that age.** An imported name can lead to another
   spelling. Unescaped names belong to the macro's module, escaped ones to the caller.
   `first/enabled`, `more/hygiene`, `more/line_alias` · `JL/macro_expansion.jl:165-190,233-332`
4. **A module is published before its body runs.** Each has Core and its own name; only a standard
   one also gets Base, `include` and `eval`. `more/defaults`, `more/defaults_bare`, `first/bare` ·
   `src/module.c:627-639`, `src/toplevel.c:41-61,135-181`
5. **Old code keeps the bindings of its age, and reads a variable's latest value.** By default rc1
   also shows a *first* constant to older code, with a warning; see the known difference below.
   `more/caught` · `src/module.c:716-745,1012-1036`
6. **`eval` starts a new evaluation in its module.** A plain `eval` restores the caller's age;
   `@eval` in a top-level thunk asks for the latest on return. `more/eval_views`, `more/evaluate` ·
   `base/boot.jl:615-621`, `base/essentials.jl:488-501`, `src/toplevel.c:842-864`
7. **The function that `include` names decides what is read, and into which module.** An imported or
   extended `include` changes both. `first/destination`, `first/rebind`, `first/dispatch` ·
   `base/Base.jl:358-361`
8. **A call *spelled* `include` asks for a new age after it, in a top-level thunk.** The same read
   through an alias doesn't. `first/direct` against `first/indirect`, `first/local_direct` against
   `first/local_indirect` · `JL/desugaring.jl:2013-2029`, `JL/linear_ir.jl:1106-1107`
9. **A path is relative to the file that includes.** Nested reads keep the new directory; the return
   restores the old one. `more/path` · `base/loading.jl:2894-2908,3741-3761`
10. **A file is parsed first, then each child is mapped and evaluated in turn.** One child can hold
    several statements joined by `;`. Each child starts in a fresh age. `more/mapped`,
    `more/transformed` · `base/loading.jl:3673-3699`
11. **`__init__` of a nested module waits for the outermost one to finish**, then they run in the
    order in which the modules finished, each in the latest age. `more/nested_init`,
    `more/init_error` · `src/toplevel.c:76-101,185-230`
12. **An uncaught error drops the work that was left and keeps everything already done**, effects of
    macro expansion included. `more/uncaught`, `more/body_error` · `base/loading.jl:3681-3699`

A case that is easy to get wrong: a macro sets `K` from 1 to 2 with `eval` and returns an empty top
level, and the next macro prints the `K` that it sees. On two lines of an included file it prints 2.
With the same two lines written in a module body it prints 1 (flisp: 2 both times).

## What was compared, and who predicted it

The AnTT [definition](definition/src/Driver.antt) computed both traces (rc1 and flisp) for every
generated set of files, and they were saved before Julia ran. All **3,700 agree on both lowerers**.
The two lowerers differ from each other on 1,304 of them.

- One author wrote the definition, the generator and the programs. **There is no held-out set:** the
  definition was changed while the set grew, and the rule for old readers came in during that time.
- The programs are chosen to tell rules apart. The counts don't say how often anything happens.
- Compared: the printed numbers, how the run ended (success, undefined name, error, missing file)
  and whether a few globals exist. Not compared: messages, warnings, return values, stacks.
- **Errors can't be caught** in the definition. An error drops all waiting work.
- **Its own lookup of names is wrong against rc1's default** for a name imported before it exists,
  read from an older age. [names/](../names/) is right there, so take lookup from names/.
  See [import_before_value.jl](../names/programs/repro/import_before_value.jl).
- Also outside: the parser, general method dispatch, package loading, conflicting exports.

**Proved about the definition, not about Julia:** stopping at any step and resuming gives the same
state; an uncaught error keeps exactly what was installed before it; and under stated conditions,
including a file's statements in place of the `include` gives the same result
([definition/src/](definition/src/), `Laws.antt`, `Paste.antt`).

## Known difference and doubtful behaviour

- **Older ages and later constants.** The rule we follow is that an older age doesn't see a later
  constant. The definition copies rc1's default, which does, with a warning (rule 5). With
  `--depwarn=error` rc1 is strict. None of the programs here prints anything else in that mode.
  Details: [names/README.md](../names/README.md#older-ages-and-later-constants).
- **Rule 8 makes a program's answer depend on how a call is spelled**, and rule 1 on the lowerer.
  The definition copies both. Neither is claimed as a proven bug, and neither has a verdict yet.

## Which files of Base depend on order

[base-files.tsv](base-files.tsv) has a row for each of the 281 files that building the rc1 image
(Linux) includes, standard libraries aside. 266 show a reason to keep their order; of the 204 under
`base/`, 191 do. It is a screen: it doesn't show that a given reordering changes anything.

| Column | Meaning |
|---|---|
| `id`, `file`, `module` | slot in `Base._included_files`, path, module it is included into |
| `from`, `loader` | **which includes this one:** caller's `id:line:function`; how paths resolve there |
| `includes` | **the `id`s that this file includes** |
| `frontend` | parser and lowerer: `fl` flisp, `JS+fl`, `JS+JL`, `fl>JL` the switch |
| `order` | reasons, `-` for none: **M** macro method from an earlier file (244 files), **I** loads through a temporary `include` (27), **D** `@doc` while the recording callback is on (233), **U** `import`/`using` before the helpers are replaced (14) |
| `cut` | the age at which macro methods were looked up |
| `macro_after` | **which file needs a macro from which earlier one:** `13:@inline/0=2:44+274` is: line 13 uses the zero-argument method from file 2, line 44; file 274 later adds to that macro |
| `macro_other`, `hooks`, `nested_syntax` | other macro sites; first line of each temporary hook; names inside macro arguments, not resolved |
| `call_candidates` | calls whose function gets methods later (`+N`: the last such file) |
| `ir`, `deferred_bindings` | method bodies stored; globals in them that were different when the method was published (`^` backdated constant, `?` nothing yet, `!` other value, `~` other kind) |

## Run it

```sh
docs/frontier/loading/definition/check.sh                    # the definition and its theorems
cd docs/frontier/loading/programs && bun ../../names/programs/run.ts first more
cd ../definition && export EVAL_WORK=$(mktemp -d)
bun generate.ts --check                                      # the 3,700, against scripts.tsv
RC1_SOURCE=/path/to/julia-source julia +1.14.0-rc1 --startup-file=no scan.jl   # base-files.tsv
```

`JULIA` names rc1's `julia`; `RATTLE` and `ANTT` are read by `check.sh` and `project.ts`.
