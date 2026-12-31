# types_testing: the type store's test helpers, and a runner that hands a body a store

`types`' testing subcrate ([docs/CRATES.md](../../../../docs/CRATES.md#a-testing-subcrate)): helpers that build
nodes in a type store and name them by `u32` handle without a panic, and a runner over `testkit`'s
that hands its body a fresh store and the builtin declarations (#977, #988). For the tests of every
crate that uses `types`' API.

**Use it when** a test builds types in a store (`types`' own tests in [`types/tests`](../tests/README.md), `dispatch`,
`eval`, `lower`), on `testkit`'s runner.

**Not for** a `#[test]` inside `types`: a crate's own tests can't depend on a crate built on it. `types`' tests are in
`types/tests` for that reason, too.

## What it offers

```rust
check_types(Env::new(), |log: &mut Log, _rng: &mut Rng, s: &mut Vec<Node>, ds: &[Decl]| -> Result<(), Failure> total_if { ⊤ } {
    let any = put(s, Node::Any)?;
    let u = union(s, ds, &[any, put(s, Node::Bottom)?])?;
    expect_that_pure!(log, u, eq(any));
    Ok(())
}).finish()
```

| Item | What it does |
|---|---|
| `handle(h)`, `handle_of(o, what)` | A store's `usize` handle as a node's `u32`, or `Err(Failure)` if it doesn't fit or `o` is `None` |
| `put(s, n)`, `tuple(s, xs)` | `n`, or the tuple of `xs`, interned as it is |
| `tup(s, xs, va)`, `union(s, ds, xs)` | The normal tuple (`tuple_of`) or union (`union_of`) |
| `shown(s, ds, h)` | Type `h`, as Julia prints it (`show_type`) |
| `gput(g, n)`, `closed(g, h)` | For the open store (#1765): `n`, or Stage A type `h` as a `Closed` node, interned as it is (`intern_g`) |
| `all_g(g, name, lb, ub, b)`, `wh(g, name, lb, ub, id, b)` | A `UnionAll` node over a body that names its binder by `BVar`; or `body where lb<:name<:ub` over the free variable `id` (`union_all`, which abstracts it) |
| `shown_g(s, ds, g, tv, h)` | Open type `h`, as Julia prints it (`show_open`), with the free variables `tv` |
| `yes_env(v)`, `said_no(v)`, `gave_up(v)` | A verdict's values if it is `Yes`; whether it is `No`; whether it is `GaveUp` |
| `check_types(env, body)`, `check_types_partial(env, body)` | Runs `body(log, rng, store, builtins)` as `Env::check` and `Env::check_partial` do, asking the same of the body. Free functions: a trait's generic method can't ask that of its closure (Rattle note #959). |

## How it is checked

- **Proofs:** the crate is `#![total]` and `#![never_panics]`; its helpers return `Err` in place of
  asserting.
- **Tests:** `check_types` hands the body a store in which `Union{Any, Union{}}` is `Any`.

## Pitfalls

- **`check_types` takes the body's four parameters typed**, as `|log: &mut Log, _rng: &mut Rng, s: &mut
  Vec<Node>, ds: &[Decl]|`.
