# Refusal codes (#2544)

When Verne refuses a program, its status line names the site that refused it:

    not supported by verne yet [R4]

The site throws `Exception::Refused(4)` (spec `refused 4`), and `registry.tsv` names the code and ties
it to the open issues whose work lifts it. To find what stopped a refused program, read its last stderr
line, take the number after `R`, and look it up here.

## registry.tsv

One row per code, in code order, separated by tabs:

| Column | |
|---|---|
| `code` | the number the site throws, printed after `R`. Never reused |
| `name` | a stable dotted name, `crate.module.function`, with a suffix where one function refuses several things |
| `crate` | the crate that throws it |
| `function` | the function, `module::name` |
| `issues` | the open issues whose work lifts it, `#N`, comma-separated |
| `what` | one line: what is refused |

Each crate numbers its codes in a range of its own, so that layers in different crates don't collide:

| Range | Crate, file |
|---|---|
| 1–99 | base |
| 100–199 | cli |
| 1000–1499 | eval, builtins.rt |
| 1500–1999 | eval, eval_ir.rt |
| 2000–2499 | eval, reflect.rt |
| 2500–2999 | eval, eval.rt |
| 3000–3499 | eval, params.rt |
| 3500–3999 | eval, process.rt |
| 4000–4499 | eval, modules.rt |
| 4500–4999 | eval, any other file |
| 5000–5999 | ir |
| 6000–6499 | lower, reval.rt |
| 6500–6999 | lower, linearize.rt |
| 7000–7499 | lower, scopes.rt |
| 7500–9999 | lower, desugar (lib.rt) |
| 10000–10499 | lower, any other file (`base_source.rt`, …) |

`bun tools/typescript/src/refusals.ts --check` (a static presubmit step) checks:
- that every code in the code or a spec is registered;
- that every row is thrown by a site and cites an open issue;
- that no file holds more bare `Exception::Unsupported` than `unmigrated.tsv` allows.

The sites leave the bare `Unsupported` one file at a time, by the codemod: `bun tools/typescript/src/refusals.ts --assign FILE` (`--skip FN,…` leaves functions bare) numbers FILE's sites from its range, rewrites the spec functions their `ensures` name where it can match them, and adds a row for each code whose `what` begins `TODO`. Write each `what`, cite the issue whose work lifts the site (#2582 for an arm no run reaches), build, and run `refusals.ts --refresh` to lower the counts. A new refusal takes a new code and a row here, never a bare `Unsupported`.

The lowering refusals (`Core::Bad`, `Res::Bad`, linearize's `unreachable`) reach eval as a bare `unreachable` statement. They gain codes in lowering's own layers (#2544's plan).
