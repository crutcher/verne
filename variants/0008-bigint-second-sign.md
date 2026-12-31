# Case 0008: `parse(BigInt, …)` accepts a second sign and inner spaces that every other integer type rejects

- **Issue:** #189 (`upstream-julia`); upstream, the spaces half only:
  [JuliaLang/julia#44570](https://github.com/JuliaLang/julia/issues/44570) ("BigInt parsing allows
  whitespace", open, labelled `bug`). The second sign isn't reported upstream.
- **Julia:** 1.14.0-rc1 and 1.13.5, `base/gmp.jl` (`tryparse_internal(::Type{BigInt}, …)`)
- **Applies to:** `BigInt::from_text` and Julia-level `parse` and `tryparse` of a `BigInt`.
- **Decided by:** the maintainer, 2026-12-25, on #189 ("record both", answering the `decision` comment;
  [the answer](https://github.com/crutcher/verne/issues/189#issuecomment-8075236595)). Verne's spec already read `Int`'s grammar, so the decision records it and
  changes no behaviour.

## The bug

`BigInt` reads a second sign, and spaces between digits, that `Int`, `Int128` and `BigFloat` reject. On
1.14.0-rc1 (rerun 2026-12-25, through `tools/shell/julia_probe.sh`):

| text | `tryparse(BigInt, s)` | `tryparse(Int, s)`, and `Int128` | `tryparse(BigFloat, s)` |
|---|---|---|---|
| `"--5"` | `5` | `nothing` | `nothing` |
| `"+-5"` | `-5` | `nothing` | `nothing` |
| `"- -5"` | `5` | `nothing` | `nothing` |
| `"100 10"` | `10010` | `nothing` | `nothing` |
| `"-+5"`, `"++5"`, `"---5"` | `nothing` | `nothing` | `nothing` |
| `" 5"`, `"5 "` | `5` | `5` | `5.0` |

The last row isn't the bug: every type allows spaces around the number.

## Why it qualifies

1. **Shown:** the reproduction above, and the cause in the source. `tryparse_internal` (`gmp.jl:312`)
   takes the sign and the base with `Base.parseint_preamble`, as every integer type does, then hands
   the rest of the text to GMP's `mpz_set_str` (`MPZ.set_str!`, `:333`). GMP reads a leading `-` of
   its own and skips whitespace between digits, so after Julia's sign a second `-` is read again and
   spaces vanish; a second `+` isn't, which is why `"-+5"` fails. The maintainer's fork carries the fix
   on `verne/1.14-patches` ("gmp: Reject extra signs and inner whitespace when parsing a `BigInt`").
2. **Recorded:** #189.
3. **Obvious fix:** every other integer type, and `BigFloat`, reject all of these texts; the same text
   shouldn't be a number to one type and nothing to the rest. Upstream labels the spaces half a `bug`.

## What Verne does

`BigInt::from_text` reads `Int`'s grammar: a `-` or a `+` or neither, then one digit or more, and
`None` for anything else. Its spec is `read_signed` (`crates/math/bigint/specs/Lib.antt:102-106`),
whose `read` takes the digits only. (`Int` also allows spaces around the number, which `read_signed`
doesn't: that is a plain gap, not this case.)

- `difftest bigint fromtext` compares `from_text` with `tryparse(BigInt, …)`
  (`tools/julia/difftest/bigint.jl`). Its generator keeps away from the difference: `genSignedText`
  (`tools/typescript/lib/difftest_gens/bigint.ts`) adds at most one sign, and `TEXT_CHARS`
  (`common.ts`) has no space or sign.
- Julia-level `parse` and `tryparse` use [`read_big`](../crates/util/numtext/specs/Ints.antt). It keeps
  the integer preamble and reads digits after trimming trailing Julia whitespace. The case
  is recorded in the [run corpus](../tests/conformance/run/known_differences.txt) (#3667).
- If a Base or compliance test turns out to depend on GMP's reading, `read_signed` can model it
  instead, and this case closes, as 0001 did.
- **Still open, under #963:** ADR 0001 asks the conformance tooling to set the affected inputs aside
  and say how many it set aside. The difftest's generators avoid them without counting; the count is 0
  until a generator draws a second sign or inner spaces. #963 keeps that half, with the citations in
  bigint's own README and spec.
