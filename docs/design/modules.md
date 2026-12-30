# Modules: a survey of Julia 1.14, and M11's design

The issue is #1998, under M11 (#30). This page records how Julia 1.14.0-rc1 binds a name in a
module: `module` and `baremodule`, `import`, `using`, `export` and `public`, `const` and typed
globals, and `include`. It then says what Verne has today, and orders the layers that take Verne
from one implicit `Main` to modules that can load Base's first files. It follows the 1.14.0-rc1
source at `31c5bbd047` (`src/module.c`, `src/toplevel.c`, `src/julia.h`, `base/boot.jl`,
`base/Base_compiler.jl`, `base/Base.jl`, `base/sysimg.jl`, `base/loading.jl`, `base/module.jl`,
`base/runtime_internals.jl`, and JuliaLowering as 1.14 ships it). Line numbers are at that commit.
Each behaviour quoted was probed under 1.14.0-rc1 through `tools/shell/julia_probe.sh`; the probe
files and their whole output are on #1998.

It extends [world-age.md](world-age.md), which describes binding partitions for one module, and
it answers RFC 07's open question (#948): whether M11 takes `(module, name) → partitions` in one
step. [base-inventory.md](base-inventory.md) supplies the counts that order the layers.

**In 1.14, JuliaLowering lowers.** NEWS.md says so, and `Base.jl:333-334` activates it. Flisp
lowers only while Base bootstraps (`Base_compiler.jl:416-418`). So the error texts below are
JuliaLowering's, and the lowered forms are the calls it emits.

## What 1.14 does

### Bindings and their partitions

A binding is `(module, name)`. It holds one value cell, flags, and a chain of partitions, newest
first. Each partition is `[min_world, max_world] ↦ (kind, restriction)`. The kinds are listed at
`julia.h:806-900` and mirrored at `runtime_internals.jl:249-268`:

| Kind | Strength | Made by | Restriction |
|---|---|---|---|
| `CONST` | strong | `const x = v`; a function, type or module definition | the value |
| `CONST_IMPORT` | strong | `import Pkg` of a package root; `using Pkg` in `Main` | the module |
| `GLOBAL` | strong | `global x::T`, or an assignment `x = …` (type `Any`) | the declared type |
| `IMPLICIT_GLOBAL` | implicit | a `using`'d module's exported global | the binding it reaches |
| `IMPLICIT_CONST` | implicit | a `using`'d module's exported constant | the value |
| `EXPLICIT` | strong | `using M: x` | the binding it reaches |
| `IMPORTED` | strong | `import M: x`, `import M.x` | the binding it reaches |
| `FAILED` | implicit | two `using`s that export different bindings | — |
| `DECLARED` | weak | a bare `global x` | — |
| `GUARD` | implicit | a name looked up with nothing behind it | — |
| `UNDEF_CONST` | strong | `Core.declare_const(m, s)` with no value (struct lowering) | — |
| `BACKDATED_CONST` | — | the first constant of a name backdates its older guards (below) | the value |

- **The strength rules** are in the comment at `julia.h:806-853`. A stronger kind may replace a
  weaker one. An implicit kind is recomputed when the `using` list changes. A `CONST` may replace a
  `CONST`. A change installs a new partition at `W+1`, and then `W` becomes `W+1`
  (`jl_replace_binding_locked`).
- **The flags** are `EXPORTED` (on the partition, so exporting bumps the world), `DEPRECATED`, and
  `IMPLICITLY_EXPORTED` (`@reexport`, experimental). `public` isn't a partition flag: it is
  `BINDING_FLAG_PUBLICP` on the binding (`module.c:1720-1742`).
- **A plain global's value has no world range.** A read in any world gets the one cell. Only the
  kind, a constant's value and a declared type have ranges ([world-age.md](world-age.md)).
- **Backdating.** When `declare_const` finds no earlier const, global or import partition, it turns
  the older guards into `BACKDATED_CONST`, back to world 0 (`module.c:724-757`). A read from an older
  world then succeeds, with a warning that 1.14 says will become an error:

  ```
  WARNING: Detected access to binding `Main.bd` in a world prior to its definition world.
    Julia 1.12 has introduced more strict world age semantics for global bindings.
    !!! This code may malfunction under Revise.
    !!! This code will error in future versions of Julia.
  ```

  A non-constant global isn't backdated. Read from a world before it existed, it is an
  `UndefVarError` with `The binding may be too new: running in world age …, while current world is
  ….`

### `using`, `import`, `export`, `public`

- **`using M`** appends `{M, min_world = W+1, max_world = ∞}` to the module's `usings`
  (`module.c:1602-1684`). It marks the importer's existing implicit bindings for the names M exports
  as to be recomputed, and bumps the world. It also makes the name `M` visible: every module exports
  a constant of its own name (`module.c:627-640`).
- **Resolution is lazy and per world.** On the first lookup of a name with no strong partition,
  `jl_resolve_implicit_import` (`module.c:278-432`) scans `usings` from last to first. It considers
  only exported partitions, follows explicit imports to their end, and gives `IMPLICIT_CONST`,
  `IMPLICIT_GLOBAL`, `GUARD` when no module exports the name, or `FAILED` when two give different
  bindings. Exporting a name later, or defining an exported name later, changes the answer from the
  next world on. Two exports of one constant (egal values) aren't ambiguous.
- **Ambiguity is silent until the name is used.** Nothing is printed at `using`. A use of the name is
  an `UndefVarError` with a hint (`errorshow.jl:1628-1632`):

  ```julia
  module A; export f; f() = 1; end
  module B; export f; f() = 3; end
  module C; using ..A, ..B; end
  C.f
  # UndefVarError: `f` not defined in `Main.C`
  # Hint: It looks like two or more modules export different bindings with this name, resulting in
  # ambiguity. Try explicitly importing it from a particular module, or qualifying the name with the
  # module it should come from.
  ```

  An explicit `import ..B: f`, or a definition of `f` in `C`, settles it.
- **`import M: x`** makes a strong `IMPORTED` binding, which the `using` list no longer changes. It
  is what lets `x`'s methods be extended. **`using M: x`** makes `EXPLICIT`, and doesn't add M to
  `usings` (it lowers to `eval_import(false, …)`). Neither can be assigned through: `import ..A: f;
  f = 3` gives `cannot assign a value to imported variable A.f from module L`. The conflicts warn
  and are ignored:
  - `WARNING: ignoring conflicting import of B.f into O6` (`module.c:1540`);
  - `WARNING: import of A.f into O7 conflicts with an existing identifier; ignored.` (`:1547`);
  - `WARNING: Imported binding A.nothere was undeclared at import time during import to O5.` (`:1487`;
    the import is still made).
- **An assignment over an implicit binding replaces it silently.** `module I; using ..A; f = 5; end`
  makes `I.f` a `GLOBAL` holding 5, even after `f()` was called in `I`. A bare `global f` after
  `using` makes `DECLARED`, which hides the import and holds nothing.
- **Paths.** A leading `.` is relative, and each further `.` goes one `parentmodule` up. A bare first
  name is `require(at, name)` (a package), except `Core` and `Base`. Each later element must name a
  module: `using ..A.f` gives `invalid using path: "f" does not name a module`. Renaming takes `as`:
  `using Base: sin as mysin`, `import Base.tan as mytan`; `import ..A.f as @m` gives `cannot rename
  non-macro "f" to macro "@m" in "import"`. The full forms are `base/module.jl:16-146`.
- **What each form binds** (probed):

  | Statement | Kind |
  |---|---|
  | `import ..A: f`, `import ..A.f`, `import Base.tan as mytan` | `IMPORTED` |
  | `using ..A: f`, `using Base: sin as mysin` (`sin` itself stays implicit) | `EXPLICIT` |
  | `import ..A` | `IMPORTED` of the parent's binding `A` |
  | `import LinearAlgebra` (a package root) | `CONST_IMPORT` |
  | `using Random` in `Main`; in another module | `CONST_IMPORT`; `IMPLICIT_CONST` through Random's export of its name |
  | `module O; module Sub; export s; …; end; using .Sub; end` | `Sub` is `CONST` in O, `s` is `IMPLICIT_GLOBAL` |

- **`export` and `public`** both go through `jl_module_public` (JuliaLowering emits
  `eval_public(M, exported, names)`, `desugaring.jl:4271-4287`). `export` sets `PUBLICP` and the
  `EXPORTED` flag; only exported names feed `using`. `public` sets `PUBLICP` only. Declaring both
  errs: `cannot declare P1.a public; it is already declared exported` (`module.c:1729`), and the
  reverse. A name may be exported before, or without, being defined.

### A module at run time

- **`Core`, `Main`, `Base`.** C makes `Core` (`jltypes.c:3822`), then `Main` with no `using Core`
  (`toplevel.c:66-73`), and binds `Main.Core` and `Core.Main` as constants. `Main.Base === Base`,
  `Base.Core === Core` and `Main.Main === Main`.
- **What a new module holds** (`jl_begin_new_module`, `toplevel.c:135-183`):
  - **its own name**, as an exported constant, and a `CONST` of its name in its parent;
  - for `module`, an initial `using Base`, plus `include = Base.IncludeInto(m)` and
    `eval = Core.EvalInto(m)` as constants that aren't exported. They are set in C, not by lowered
    code;
  - for `baremodule`, `using Core` only, with no `eval`, no `include` and no `Base`. A Base name read
    there is `` UndefVarError: `sin` not defined in `Main.BM` `` with `Hint: a global variable of this name
    also exists in Base.`.
- **Reflection.** `parentmodule(M)`, `nameof(M)`, `fullname(M.Sub) == (:Main, :M, :Sub)`. `names(M)`
  gives the public names (and M); `names(M; all = true)` adds every global, constant and declared
  name, and the hidden ones (`#f`, `eval`, `include`); `imported = true` and `usings = true` add the
  imports and the used modules' exports (`module.c:2386-2473`). In `Main`, every defined name counts
  as public except `eval` and `include`. Also `isdefined(M, :x)`, `isdefinedglobal`, `isconst` (in
  the current world), `Base.isexported` and `Base.ispublic`.
- **Reading and writing through a module.** `getproperty(::Module, s)` is `getglobal`
  (`Base_compiler.jl:52`). `M.x = v` lowers to `Base.setproperty!(M, :x, v)`, which converts to the
  binding's declared type and calls `setglobal!` (`Base_compiler.jl:72-77`). `setglobal!` itself
  doesn't convert: `` TypeError: in setglobal! of global binding `Main.y`, expected Int64, got a
  value of type Float64 ``. Only `GLOBAL` and `DECLARED` bindings are writable (`module.c:937-975`):

  ```julia
  module M; const d = 4; end
  M.zz = 1    # Global M.zz does not exist and cannot be assigned.
              # Note: Julia 1.9 and 1.10 inadvertently omitted this error check (#56933).
              # Hint: Declare it using `global zz` inside `M` before attempting assignment.
  M.d = 1     # invalid assignment to constant M.d. This redefinition may be permitted using the `const` keyword.
  M.sin = 1   # cannot assign a value to imported variable Base.sin from module M
  ```

- **`Module(:Anon)`** makes a module whose parent is `Main` ("the parent module is a lie",
  `module.c:772-784`), with `eval` and `include`. `Module(:B, false)` makes a bare one.

### The top level, `module` blocks and `include`

- **`module` is top-level syntax.** Inside a function it is `syntax: this syntax is only allowed at
  top level` with the expression (`validation.jl:379`); so are `import`, `using` and `export`. Also
  `syntax: type declarations for global variables must be at top level, not inside a function` and
  `` syntax: unsupported `const` inside function ``.
- **A module's body runs statement by statement**, each lowered on its own and run at the latest
  world (`toplevel.c:596-616`), so a later statement sees an earlier one's definitions. Within one
  statement the world is fixed ([world-age.md](world-age.md)). JuliaLowering brackets the body with
  `:begin_module` and `:end_module` (`eval.jl:121-140`). `jl_end_new_module` runs `__init__` for
  finished children.
- **What declarations lower to** (`Meta.lower`, probed):

  | Source | Lowered |
  |---|---|
  | `x = 1` | `Core.declare_global(Main, :x, true)`; `latestworld`; `get_binding_type`; `convert`; `Core.setglobal!` |
  | `global x` | `Core.declare_global(Main, :x, false)` |
  | `global y::Int` | `Core.declare_global(Main, :y, true, Int)`, then `declare_global(Main, :y, false)` |
  | `const c = 1` | `Core.declare_const(Main, :c, 1)`; `latestworld` |
  | `import Base: sin` | `JuliaLowering.eval_import(true, Main, Base path, sin path)`; `latestworld` |
  | `using Base` | `JuliaLowering.eval_using(Main, Base path)` |
  | `include("f.jl")` | `Main.include("f.jl")`; `latestworld` (only for a call written `include`) |

  The builtins are at `builtins.c:1856-1882` and `:1932-1967`.
- **`include(path)`** is `Base.IncludeInto(m)`, which calls `_include` (`Base.jl:358-361`,
  `loading.jl:3741-3760`). A relative path is resolved against the including file's directory, from
  task-local `:SOURCE_PATH`, which holds the file while it runs; with none, against the working
  directory (`loading.jl:2894-2902`). The file is parsed whole (`include_string`,
  `loading.jl:3673-3701`) and its top-level forms are evaluated in turn, each through `mapexpr` in
  `include(mapexpr, path)`. An error is wrapped in `LoadError(file, line, exc)`. A missing file is
  `SystemError: opening file "…": No such file or directory`. `@__FILE__`, `@__DIR__`, `__source__`
  and `@__MODULE__` see the included file and module. `include` called inside a function still
  evaluates at the module's top level.
- **Core's bootstrap `include(m, path)`** (`boot.jl:614`, `jl_load_`) tracks no source path: its
  paths are relative to the working directory, which the sysimage build sets to `base/`.

### `const` and typed globals

- **Redefining a `const` is allowed** (outside precompilation): an egal value is a no-op, and another
  value or type opens a new partition at a new world, silently. Methods compiled before see the new
  value. Under incremental precompilation it is an error: ``Redefinition of constant `M.x` is not
  permitted during Module precompilation``.
- **The errors.**
  - Assigning to a constant: `` invalid assignment to constant Main.x. This redefinition may
    be permitted using the `const` keyword. ``
  - Typing a global that has a value: `z = 1; global z::Int` gives `cannot set type for global
    Main.z. It already has a value or is already set to a different type.` (`toplevel.c:344`), even
    when the value fits, since `z = 1` made it `GLOBAL` of type `Any`. Typing it again the same way
    is fine.
  - Typing a constant or an import: `cannot set type for constant Main.x.`, `cannot set type for
    imported binding Main.sin.`
  - Making a global or an import constant: `cannot declare Main.y constant; it was already declared
    global`, `cannot declare Main.sin constant; it was already declared as an import`.
  - A `DECLARED` binding is weak: `global dq; const dq = 5` makes it constant, and `global zz;
    global zz::Float64; zz = 1` stores `1.0`.
- **A typed global converts on assignment:** `global y::Int; y = 2.0` stores `2`. `y = 2.5` gives
  `InexactError: Int64(2.5)`, and `y = "s"` gives the `` MethodError: Cannot `convert` an object
  of type String to an object of type Int64 `` with its candidates.

### How Base starts

- **Core** is made in C, with its types, intrinsics and builtins. Then `boot.jl` runs in it. It
  defines the export list, `getproperty = getfield`, `include(m, path)` and `eval(m, e)` as foreign
  calls, `EvalInto` (`boot.jl:617-621`) and `Module(…)`. It also defines a minimal `_eval_import`
  and `_eval_using` (`boot.jl:864-916`). Those take only `import .M: a, b`, `import Core: …`,
  `import Base: …` and `using .A.B`, and refuse anything else with `ArgumentError("unsupported
  import/using while bootstrapping")`.
- **Stage 1**, `Base_compiler.jl`, runs in `Main`:
  - `module Base`, which, since no Base exists yet, gets `using Core` and becomes the top module;
  - `Core._import` of `_eval_import` and `_eval_using` (lines 5-6), since flisp lowers an import to
    `(top _eval_import)`, Base's;
  - `using .Core.Intrinsics, .Core.IR` (8), `import .Core: …` (9);
  - its own `include(mod, path)`, which records `_included_files` and calls `Core.include` (14-30),
    `IncludeInto` (32-36), `getproperty(::Module, …) = getglobal` (52), `eval(x)` (152-153);
  - then the files, from `coreio.jl`, `exports.jl`, `docs/core.jl`, `public.jl`, `essentials.jl`,
    `ctypes.jl`, `gcutils.jl`, `generator.jl`, `runtime_internals.jl`, `options.jl`, `promotion.jl`,
    `tuple.jl`, … to `module.jl` (370), which installs the full `_eval_import` and `_eval_using`.
    Submodules are brought in with `using .Checked`, `using .Iterators: …`, `using .Order`;
  - `baremodule BuildSettings end` and an `include` into it, `Compiler.jl`, then `end # module Base`
    and `using .Base` in `Main`.
- **Stage 2**, `sysimg.jl`, includes `Base.jl`, which loads JuliaLowering and redefines `include` and
  `IncludeInto`; then `using .Base` and `Main`'s own `include` and `eval` (lines 61-62).

**What loading Base's first files needs of modules**, in short:
1. bindings keyed by `(module, name)`, with constant, global (typed, converting) and import kinds,
   and a world bumped by each declaration;
2. `module` and `baremodule` blocks: the implicit `using Core` while Base is absent, the name
   constant in the module and in its parent, and the body run statement by statement;
3. a `usings` list resolved lazily through exports, with `FAILED`;
4. the builtins `Core._import`, `Core._using`, `declare_global`, `declare_const`,
   `get_binding_type`, `getglobal`, `setglobal!` and `isdefinedglobal`;
5. the bootstrap import forms: `using .Core.X`, `import .Core: names`, `import Core: @macros`,
   `using .Sub`, `using .Sub: names`;
6. `Core.include(m, path)` relative to the working directory, `export` and `public` setting their
   flags, and `getproperty(::Module)` as `getglobal`.

## What Verne has today

There is one module, `Main`, and it isn't a value. `Core` and `Base` are two tags on the IR's
globals, backed by static name tables.

- **The IR's global** is `Operand::Global(Module, name)`, with `Module = Main | Base | Core`
  (`ir/src/lib.rt:15-52`, `ir/specs/Lib.antt:21-38`). A `Main` global can't be an argument (#345);
  `Base`'s and `Core`'s are lowering's `top` and `core` references.
- **The process's globals** are `Main`'s, a flat list in the order they were first bound, scanned
  by `find` (`eval/specs/Process.antt:52-138`, `eval/src/process.rt:61-207`). A `Global` is a name and
  a `BindingKind`: `constant v | declared | imported | typed h ov` (a global of type `h`, `Any` by default, #3728), chosen on 2026-12-20 (#336) so
  that M6's `const` and M11's imports could add their meaning. Only a global and `constant` are
  made; `constant` only by `define_const`, for functions and types. There is no module on a global
  and no world range. The store's version (`Store.version`, #2873) is the one counter. `Process.naming` is the only per-module state,
  after `jl_module_t.counter`.
- **Reads and stores.** `read_global` gives a `Main` binding's value, or `UndefVarError` when it
  holds none, and falls back to Base's tables (`base_name`) for an unbound name
  (`eval/specs/EvalIr.antt:102-133`). `base_name` gives values for a few names, `Unsupported` for any
  other export of Base or Core (`eval/src/base_names.rt`, #513), and `UndefVarError` otherwise. A store
  to `Main` checks `assignable`, which refuses a constant with Julia's text; a store to any other
  module is `Unsupported` (`EvalIr.antt:439-447`).
- **Lowering.** `global x` and `local x` are declarations that emit nothing; scope analysis makes a
  name assigned at the top a global (`lower/specs/Scopes.antt`). `Lower` reads every global as
  `Main`'s, synthesises calls of `Base.getproperty`, `Base.iterate` and the like, and of
  `Core.tuple`, `Core.apply_type` and the like, and emits `latestworld` after definitions only,
  not after a global or `const` (`lower/specs/Lower.antt:707-821`).
- **The special cases a module would subsume:**
  - `Core.Intrinsics.x` and `Base.x` for an intrinsic read it by name (#1595,
    `Desugar.antt:826-834`): "Verne has no module values".
  - `Core.IntrinsicFunction` and `Core.Builtin` are core type paths (#1650).
  - A local named `Core` or `Base` makes a path through it a refusal (`Scopes.antt:309-315`; #1859
    asks for the local's field instead).
  - `Base.@m` and `Core.@doc` are recognised as macro names (#2077).
  - Any other `a.x` is `Base.getproperty(a, :x)`, so `Base.f(x)` reads `Main.Base`, which `base_name`
    refuses (#2081).
  - `Base.f(x) = …` isn't a method name yet (`Desugar.antt:523-530`, #2082).
  - `Core = 1` made a new global, where Julia refuses it, since `Main.Core` is a constant (#1608).
    #2352's first layer made `Core`, `Base` and `Main` Main's constants, holding `Module` values.
    Its second made a module's globals readable (`M.x`, `getglobal`, `isdefined`, `isdefinedglobal`,
    `isconst`) and `parentmodule`, `nameof` and `fullname` of Main, Base and Core (`eval/specs/Modules.antt`).
- **What is refused.** `module`, `baremodule`, `const`, `import`, `using`, `export` and `public`
  have no case in `Desugar`. They lower to `unreachable`, which runs as `Unsupported` ("not
  supported by verne yet"), with no reason given (base-inventory.md). `include("…")` lowers as a
  call of a global `include` and loads nothing.
- **The CLI** runs one file as Julia's `include` does, statement by statement against the globals
  that exist when each is reached (`cli/specs/Lib.antt:1-4`, `lower/specs/Run.antt:1-10`). It names
  `Main` in its messages.
- **Elsewhere:** `types/src/build_ids.rt` holds 80 sysimage modules' ids, used only for a type name's
  hash; user types are `Main`'s (`eval/src/define.rt:190,274`).
- **Conformance.** `tests/conformance/unsupported/` holds `module_block.jl` (#30), `const_global.jl`
  and `closure_const_name.jl` (#1867), and `module_path_local_call.jl` (#2550). Nothing yet covers
  `using`, `import`, `export`, `public`, `baremodule`, `include`, typed globals, or assigning `Core`.

## M11's design

- **One table, keyed by `(module, name)`.** A module is a record: its name, its parent, its `usings`
  (each with the world it was added in), and its naming counter. A binding is a module, a name, the
  value cell, the `PUBLICP` flag, and its partitions, `[min, max] ↦ kind`. The kinds are 1.14's, but
  `CONST_IMPORT` (packages are out, below). `Process` stays first-order: two vectors, scanned as
  `find` scans today. An index can come later, as dispatch's cache did (#352).
- **Module values.** `Value` gains a module, by its index in the table. `Main`, `Base` and `Core` are
  the first three, so the IR's `Module = Main | Base | Core` gains one constructor, `user ℕ`, and its
  proofs stand. `Base` and `Core` keep their static tables until the prelude defines them in Julia:
  their bindings are read through the tables, and their modules are values like any other.
- **Partitions arrive in Main first, then gain the module.** That answers RFC 07's question with
  two steps, not one. `const` and typed globals are the largest gap in Base and need only `Main` (132
  files and 863 statements, the first stop of 27 files), so they come first, with the partitions that
  M7's model already describes. Keying the table by module is then a mechanical step, in its own
  stack. Done in one step, both would land in one long stack across `eval`, `lower` and `ir`, and
  `const` would wait on module work it doesn't need.
- **Lowering takes the module it lowers in.** Today `Lower` reads every name as `Main`'s; it gains
  the current module as a parameter, and a `module` block lowers its body in the new module. The
  builtins that 1.14's lowering calls (`declare_global`, `declare_const`, `get_binding_type`,
  `setglobal!`, `_import`, `_using`, `eval_import`, `eval_using`, `eval_public`) become IR statements
  or builtins, so a lowered program says what it binds where, as JuliaLowering's does.
- **`latestworld`** goes where JuliaLowering puts it (after a `const`, an assignment's global declaration,
  an `import` and a syntactic `include`), as world-age.md's model already requires.
- **Backdated constants are refused**, not warned, as world-age.md decided: it is the case 1.14 says
  will become an error.
- **`include` is a host effect**, under ADR 0002: the proof goes to a file-reading interface, and the
  CLI's host reads the file. The source path is a frame's, as 1.14's task-local `:SOURCE_PATH` is.
- **Packages are out.** A bare first name in an import path other than `Core`, `Base` or a module
  bound in scope (1.14's `require`) is refused with a message that says so. So are `Module(…)` built
  at run time and `__init__`, until something needs them.
- **Messages.** The errors and warnings above are 1.14's texts. Each layer's conformance programs pin
  them, and the CLI stops naming `Main` where the module is another.

## The layers

Each is one stack's worth, under #30, in this order. The counts are base-inventory.md's (files a gap
stops; statements; files it stops first).

1. **#1867 `const` globals, and binding partitions in Main** (`lower`, `eval`). `const x = v` as
   `declare_const` with `latestworld`; the partitions with their world ranges for `Main`'s bindings;
   redefinition as 1.14 does it; the errors above; backdated reads refused. Lifts `const_global.jl`
   and `closure_const_name.jl`. (132; 863; 27.)
2. **#2351 Typed globals** (`lower`, `eval`). `global x::T`, `x = v` as `declare_global`, conversion
   on assignment, `DECLARED` and its upgrades, and the type errors above. Blocked by 1.
3. **#2352 Module values and the `(module, name)` table** (`ir`, `eval`, `base`, `types`). The
   module records, a module `Value`, the IR's `user` module, `Main.Core`, `Main.Base`, `Core.Main`
   and `Main.Main` as constants, so #1608 falls out. Also `parentmodule`, `nameof`, `fullname`,
   `getglobal`, `setglobal!`, `isdefined`, `isconst`, `getproperty` and `setproperty!` on a module,
   with the qualified-assignment errors. #1859 is then ordinary scoping: a local named `Core` is
   read like any local. Blocked by 1.
4. **Qualified names** (`lower`), the existing issues: #2081 (calls and signature types through a
   module path), #2082 (methods of another module's function) and #1680 (`Core.X` for Core's other
   types) become reads of `(module, name)`, and the intrinsic-path special cases (#1595, #1650) are
   folded in. Blocked by 3. (#2081: 136; 869; 2. #2082: 54; 316; 2.)
5. **#2353 `module` and `baremodule` blocks** (`lower`, `eval`, `cli`). Top-level only, with the
   syntax error; the body lowered in the new module and run statement by statement; the name
   constant in the module and its parent; `using Base` or `using Core`; `eval` and `include` as
   `EvalInto` and `IncludeInto` values; user types and functions named in their module, and printed
   so. Lifts `module_block.jl`. Blocked by 3. (51; 57; 32.)
6. **#2354 `import`, `using`, `export` and `public`** (`lower`, `eval`). The `usings` list and its
   lazy, per-world resolution with `FAILED`; `IMPORTED` and `EXPLICIT`; `as`; relative paths;
   `export` and `public` and their conflict; `names`; the warnings and errors above; package paths
   refused. Blocked by 5. (83; 249; 27.)
7. **#2355 `include`** (`eval`, `cli`, a host). A file-reading interface and its host; paths
   relative to the including file; `LoadError` and `SystemError`; `include(mapexpr, path)`;
   `@__FILE__`, `@__DIR__` and `__source__`; Core's `include` relative to the working directory;
   conformance programs of more than one file. Blocked by 3; best after 5.
8. **#2356 A spike: Base's stage 1 through its first files** (`cli`, measurement). Run
   `Base_compiler.jl`'s prologue and its first included files under Verne with the layers above,
   using the bootstrap's own minimal `_eval_import`, and record where each stops, beside
   base-inventory.md. It feeds #30's prelude line and #948's prelude decision. Blocked by 4 to 7.

The REPL, the command line and the CLI's claim (#30's other lines) are outside this page.
