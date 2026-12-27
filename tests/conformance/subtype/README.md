# `<:` with type variables: the conformance cases (#1240)

Task 20 of [the M9 plan](../../../docs/design/parametric.md#5-tasks-for-the-m9-epic-in-dependency-order):
the subtyping queries that the literature and RFC 05 single out, with what the reference Julia answers
and what Verne answers today.

- [`cases.jl`](cases.jl) holds them: the survey's probes ([parametric.md §1](../../../docs/design/parametric.md),
  several from Zappa Nardelli et al., OOPSLA 2018), RFC 05's evidence (the intransitive triple, the
  diagonal rule's dependence on bounds), the PLDI 2024 looping gadget, and RFC 05's held-out queries
  (`docs/frontier/reviews/05/heldout/cases.jl` on `rfc/05`), each with its right answer and a check of it.
- [`record.txt`](record.txt) is what running `cases.jl` with the reference Julia prints. `regenerate.sh`
  rewrites it, and stops if Julia's answer to a case is no longer the recorded one, if a check of a
  right answer fails, or if a case's driver line doesn't build the case's query.

## What Verne answers

A case's `verne` is one of:

| Word | Means |
|---|---|
| `agree` | Verne answers as Julia does |
| `gave_up` | Verne gives up (`refused`), which is allowed. `sub_env` never says no yet, so each of Julia's noes is here |
| `fixed` | Verne gives the right answer where Julia is wrong, under an [ADR 0001](../../../adr/0001-fix-proven-julia-bugs/README.md) case |
| `differ` | Verne answers otherwise, which is a bug with an issue |
| `unposed` | Verne can't be asked yet, and `why` says what is missing: mostly a `where` on the left (`sub_env` takes a closed left side, #1231), declarations Verne doesn't have (`Ref`, `Array`, `String`, `Val`; task 19 and M8), a `where` inside a parameter or a union, and variable `Vararg` lengths (task 11) |

A posed case has a `driver` line, an operation of [`types_driver`](../../../crates/verne/types/driver/README.md).
Where a query uses what the driver can't build, a variant beside it swaps in what it can (`Float64` for
`String`, `UnitRange{Int64}` for `Vector`), and says so. Each driver line is pinned in the driver's tests
(`crates/verne/types/driver/src/tests.rt`), and those where Julia's answer is the right one are also in
the types difftest's regressions (`tests/difftest/types/regressions.txt`), which compare them with Julia.

When `sub_env` grows (#1231 and after), a `refused` pin that turns into an answer is a case to move to
`agree`, in `cases.jl` and in the pin together. An unposed case becomes posed when the driver can build
it. The gadget must then give up: never overflow or loop.

## Running

```sh
tests/conformance/regenerate.sh          # all the conformance expectations, this record among them
tools/shell/julia_probe.sh tests/conformance/subtype/cases.jl
```

The gadget overflows Julia's stack on a task of its own, which `cases.jl` catches; Julia warns about it
on stderr. It takes under a second.
