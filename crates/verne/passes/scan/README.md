# scan_driver_unproved: corpus scans, a query's sites in lowered code

The scan driver of the corpus scans (#4097). For each program, it lowers each top-level statement as the
[lower driver](../../lower/driver/README.md)'s `ir` lowers it: in the same module, with the globals made
so far, and running the statement before it lowers the next. It then embeds each code as `xir`'s `XCode`
and runs the scan's queries on it. [`tools/typescript/src/scan.ts`](../../../../tools/typescript/src/scan.ts)
sends it the inventory's statements and builds the table: sites per library and per set, the bodies that
call a body with a site, and the coverage denominator.

## Queries

A query is one of #4062's analyses in draft (`src/query.rt`). `run(q, x)` has the shape of
`run : (a : Analysis) → Context → XCode → R a`, where `R a = List ℕ` (statements, from 1) and there is
no `Context` yet. To add a query, add a `Query` variant, its name and its `run` arm. Its field then
appears on every code's line, and `scan.ts report NAME` tabulates it.

| Query | What it finds | Proved |
|---|---|---|
| `tail` | the calls in tail position: [`passes`](../README.md)' `tail_sites`, RFC 13, with SSA carriers only (#1697) | yes, by `passes` |

**Moving onto the analysis manager (#4062).** A query that pays off becomes an `Analysis` in `passes`,
with its `run-sound`. The driver then asks `require` for that analysis in place of `query::run`, and
reads `XCode.facts`. Nothing else here changes. The call edges (`query::callees`) are a summary rather
than a query. They become the `Context` that an interprocedural analysis reads.

## Running it

`bazel build //crates/verne/passes/scan:scan_driver_unproved`, then lines on standard input:

- `scan T` (or `scan T base`, lowered as `Base`'s own code, `lower::in_module`, #2449): the program `T`
  (in hex). The answer, in hex, has a line for each code: `KIND NAME STMTS DYNAMIC REFUSED QUERY=SITES…
  calls=CALLEES`.
  - `KIND` is `top` for a statement's code, or `body` for each method it defines.
  - `NAME` is the function's name in hex, taken from the `define_method` that names the body. It is `-`
    for a top-level code or a closure's method.
  - `STMTS` is the code's statement count.
  - `DYNAMIC` counts the calls whose callee is known only at run time.
  - `REFUSED` counts its `unreachable` statements, lowering's refusal stub.
  - Each query's sites are comma-separated, or `-` for none. A site that is a call with a static callee
    carries it as `@MODULE:NAME`.
  - `CALLEES` are the static callees, each `MODULE:NAME` with the name in hex. A callee is static when it
    is a global, or an SSA value whose statement is a global's atom.

  A statement that doesn't lower ends the answer with an `error` line. The answer is `error` for a
  syntax error and `none` for a program that doesn't convert.
- `asks T`: before each statement of the program `T` at top level, what [`passes`](../README.md)' `asks` answers (#4425): may
  the statement run with the pass that drops unused sums of `Int64`s? A word a statement: `BODIES,SUMS,GONE,OTHER`, the bodies
  that its calls can reach, their sums of known `Int64`s, how many of those go, and the other statements that go; then
  `,KIND:NAME:IN` for each reason for a no, with the name in hex and `IN` 1 for a reason in such a body. `!` ends a program
  that stops, and `?` one with a statement that doesn't lower.
- `queries`: the queries' names, in the order of their fields.

Most runs go through `scan.ts`:

```
bun tools/typescript/src/inventory.ts sources base && bun tools/typescript/src/inventory.ts split base
bun tools/typescript/src/scan.ts run base stdlib
bun tools/typescript/src/scan.ts report tail --json build/scan/tail.json --tsv build/scan/tail.tsv
```

It is unproved because it only reads, lowers and writes, like the lower driver. The queries it runs are
proved where `passes` proves them.

`asks.ts` runs `asks` over the conformance programs and ranks the reasons:

```
bun tools/typescript/src/asks.ts --json build/asks.json
```

## How it is checked

- `scan_driver_test_unproved`: `respond` on small programs, with recorded answers. These cover a body
  with a tail call, a call whose value reaches the `return` through a slot (no site yet, #1697), a syntax
  error, `queries`, and an unknown operation.
- `tools/typescript/src/scan.test.ts`: reading the answers, each statement's outcome as the inventory
  counts it, and the report's counts and reach, on stand-in codes.
- Not checked: that the scan's count of statements that lower equals the inventory's `lower` count. Both
  use the lower driver's lowering and the inventory's `outcome` rule, but no test compares the two at the
  same commit.
