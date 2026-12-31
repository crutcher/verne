# semantics: one structure specifying a run's semantics, with Verne's own resource limits, set per target

Verne is total, so wherever Julia nests or recurses until its native stack runs out, or loops without
end, Verne needs a bound. `Limits` holds the main ones ([RFC 12](../../../docs/frontier/rfcs/12-limits-and-profiles.md), #1248; it lists the others): the parser's depth, a type's
nesting, the call depth, a run's fuel, and the stack the host gives the program. Memory isn't one of them: "out of
memory" is the binding's reply to an allocation (ADR 0010, case 0004). A profile gives their
values for one target: `cli()` for the `verne` binary, `difftest()` for the differential drivers, and
`testing()` for the test runners. Its consumers take their bounds from a profile (#1251, #1252), with two exceptions
(see Pitfalls).

`Semantics` (#1688, in module `profile` and at the crate's root) is one structure specifying runtime semantics: `Limits` as its resource part,
and the switches a host chooses before a run: the evaluator root (`Root`, recursion or machine, #921),
RFC 13's tail calls (`Tail`: on or off, and how many dropped calls a frame records; nothing reads it yet, #1697), and the platform a run answers as (`Platform`,
ADR 0010: whose binding answers a program's foreign calls; only the reference platform for now). Each profile is a `Semantics` too, with ADR 0008's
reference profile, `profile::reference()`, pinning the values that must match Julia.

`Limits` and `Semantics` are no Julia values. No Julia binding reads or sets it; a program learns of a limit only by
reaching it, and only a host (ADR 0002) chooses the profile.

**Use it when** code needs a bound on a resource that a Julia program could exhaust: take it from the
host's profile, not a constant.

**Not for** bounds a program can never reach, which make a procedure provably total (the type decision's
fuel, `linearize`'s and printing's 2^60): those stay where they are, with a theorem that they suffice. Nor
for test generators' bounds (`MAX_LIMBS`, `TUPLE_DEPTH`).

## What it offers

| Item | What it is |
|---|---|
| `Limits` | `parse_depth` (levels of the parser's recursion, #108), `type_depth` (a type expression's nesting, #764), `call_depth` (#663), `fuel` (#664), `stack_bytes` |
| `cli()`, `difftest()`, `testing()` | The profiles. Each proves `fits` (its parser's levels and its calls' frames fit its stack together: `parse_depth · PARSE_LEVEL_BYTES + call_depth · CALL_FRAME_BYTES ≤ stack_bytes`) and `layered` (no layer bounds below the one before it: `parse_depth ≤ type_depth`, so what parses also lowers) |
| `Semantics`, `Root`, `Tail`, `Platform` (`profile`, re-exported at the root) | One structure specifying runtime semantics (#1688): `limits`, `root` (`Recursion` or `Machine`; the two agree, so it decides how a run goes, never what it gives), `tail` (`on`, `keep`: RFC 13's switch and K), `platform` (`Reference` only, ADR 0010, #2481: the platform whose foreign-call binding answers the run, `platform::Reference` for ADR 0008's Linux x86-64; a host picks the binding by it, with its own host part: the binary the OS's, the drivers and tests an in-memory one). eval re-exports `Root` as `eval::eval_ir::Root` |
| `profile::cli()`, `difftest()`, `testing()`, `reference()` | The profiles as `Semantics` values. Each proves its bounds are its namesake's `Limits` profile, unchanged, that tail calls are off, and that it answers as the reference platform; `cli` runs the machine (#2847), the others the recursion. What a host does with a run's effects is the binding it gives the run (eval's `Env`, #2415), not a profile's switch. `reference` is ADR 0008's reference profile: the drivers' bounds, tail calls off; its root is free, as the roots agree |
| `profile::TAIL_KEEP` | RFC 13's K, the dropped calls a frame records: 5, as MIT Scheme keeps 5 reductions a subproblem |
| `CALL_FRAME_BYTES`, `PARSE_LEVEL_BYTES` | The stack a waiting call takes, at most, 4 KB (measured at about 2.3 KB), and a level of the parser's recursion, 512 bytes (measured at 230) (#1254) |
| (values) | `cli` was sized from trials with Julia 1.14.0-rc1, on its 1 GiB stack (#1254): 400,000 parser levels (about 14,800 levels of nesting, where Julia's parser overflows near 9,675 on 8 MiB) and 200,000 calls (rc1 runs past 150,000; rc2 finishes 250,000, so `cli` doesn't cover all that Julia runs, RFC 12). Its fuel is 2^62 steps a statement, which no run spends (RFC 02, #921): a program that never ends runs until it is stopped, as in Julia, and `verne` writes what it does as it runs, each write before the program's next step, on either evaluator (#921). A deep recursion now meets `call_depth` (`StackOverflowError`) where it used to run out of fuel near 100,000 calls. `difftest` and `testing` keep 2,000 and 100,000: their programs run on 1 GiB stacks too, and don't nest deeper. |

The values started as the constants they gathered; #1254 set `cli`'s from trials with Julia 1.14.0-rc1 on its
target.

## How it is checked

- **Proofs:** the crate is `#![total]` and `#![never_panics]`, and limited to `no_more` (`specs/Allows.antt`);
  each profile's `fits` and `layered` are proved in its contract.
- **Tests** (`src/tests.rt`): each profile's values, and the fit as numbers; each `Semantics` profile's
  switches and platform.

## Pitfalls

- **Two bounds are `cli`'s, whatever profile the host runs** (#1727): the nesting of types in `lower`, and the call
  depth of the evaluator's entries without `_under`.
- **Changing `stack_bytes` doesn't change the stack.** Its size is written out as `1 << 30` where the threads start: in
  the `verne` binary, twice in `cli`, and in `lower`'s driver. `fits` speaks about the field.
- **`fits` rests on two measured sizes,** 512 bytes for a parser level and 4,096 for a call, not on a proof about native
  frames (#1254).
