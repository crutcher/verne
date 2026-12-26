# lower_testing: generators of Julia programs for lower's property tests

`lower`'s testing subcrate ([docs/CRATES.md](../../../../docs/CRATES.md#a-testing-subcrate)): generators
that write Julia source of M4's and M5's subsets from `check`'s choices, for `lower`'s property tests
(lowering agrees with the tree evaluator, gives well-formed code, and agrees with `reval`). Each
generator is `depth` levels deep at most, which is its size, so each ends: in `lower`'s own tests they
couldn't be given one (#1068). It doesn't depend on `lower`, so `lower`'s tests use it.

**Use it when** a property test needs a Julia program, statement or expression of the subsets `lower`
handles.

**Not for** the differential tests' programs, which `tools/typescript/lib/difftest_gens/` generates in
TypeScript (the two grammars are kept apart for now: #605).

## What it offers

```rust
let src = program(c);              // `begin`, one to four expressions, `end`
statement(c, 3, false, &mut src);  // a statement of M5's, three levels deep at most
definition(c, &mut src);           // an abstract type, a struct, a typed method or a typed closure (#1925)
```

| Item | What it writes |
|---|---|
| `expr(c, depth, out)` | An expression of M4's subset: literals, names, binary operators, calls (`NAMES`, `BINARY`, `CALLED`) |
| `program(c)` | A `begin` block of one to four expressions, so that every name is a global |
| `statement(c, depth, in_loop, out)` | A statement of M5's: an expression, `if`, `while`, `for` (with `break` and `continue` in loops), `let`, `local`, destructuring |
| `iter_spec(c, out)`, `pattern(c, out)` | A `for`'s iteration (`x in 1:3`, `(a, b) in …`) and a destructuring pattern |
| `tuple_value(c, depth, out)` | A tuple literal, nested `depth` levels at most (`TUPLE_DEPTH` from the others) |

## How it is checked

- **Proofs:** the crate is `#![total]` and `#![never_panics]`; each recursive generator's size is its
  depth (`proofs/Invariants.antt`).
- **Tests** (`src/tests.rt`): every program and statement it writes parses with no error (300 cases
  each), a program is a `begin` block, and an expression at depth 0 is a leaf.
- **Through `lower`'s tests:** its properties run the programs it writes.

## Pitfalls

- **`tuple_value` draws whether to nest even at depth 0**, so that the choices it takes are the same
  as before it had a bound, up to that bound.
