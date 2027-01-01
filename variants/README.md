# Behavior variants: where Verne fixes Julia

Verne copies the reference Julia's behavior (1.14.0-rc2, `tools/reference_julia`), bugs included, except where
[ADR 0001](../adr/0001-fix-proven-julia-bugs/README.md) lets it fix a bug that is proven, recorded and
has an obvious fix. Each such fix is a case, written up in this folder. Julia's own bugs, fixed or
not, are issues labelled [`upstream-julia`](https://github.com/crutcher/verne/issues?q=label%3Aupstream-julia).

Differences that aren't fixes live elsewhere: a feature Verne doesn't have yet stops with "not
supported by verne yet", and conformance's `known_differences.txt` lists (`tests/conformance/`) hold
each program whose output differs, with its reason.

## Fixes in Verne: the cases

`tools/typescript/src/adr_cases.ts` is the list, with where each case is encoded (a spec, a test, a
conformance file); presubmit checks that this table, the write-ups and those places agree with it.
Add a case there first, then its write-up here.

| Case | Bug | Issue |
|---|---|---|
| [0001](0001-overlong-utf8-after-word.md) | The lexer throws on a word followed by an overlong UTF-8 encoding (closed: fixed in Julia 1.14) | #45 |
| [0002](0002-prime-after-closing-delimiter.md) | A `'` after a closing quote opens a character, swallowing the code after it | #47 |
| [0003](0003-prime-after-suffixed-prime.md) | A `'` after a suffixed adjoint opens a character, swallowing the code after it (new in 1.14) | #370 |
| [0004](0004-unsound-tuples-of-unions.md) | `<:` is unsound on tuples of unions | #540 |
| [0005](0005-no-vararg-length-split.md) | `<:` doesn't split a `Vararg` on the left by length | #579 |
| [0006](0006-kind-cover-over-tuples.md) | `<:` isn't transitive through `Type{T}`'s kind cover over tuples | #598 |
| [0007](0007-closer-at-first-byte.md) | A file whose first byte is `)` or `]` fails with an `AssertionError`, not a `ParseError` (new in 1.14) | #537 |
| [0008](0008-bigint-second-sign.md) | `parse(BigInt, …)` accepts a second sign and inner spaces that every other integer type rejects | #189 |
| [0009](0009-bottom-bound-specificity.md) | Two types can each be more specific than the other, through a variable bounded by `Union{}` | #2393 |
| [0010](0010-unpacking-value.md) | An assignment that unpacks into its own right-hand side has the wrong value | #3035 |
| [0011](0011-static-parameter-order.md) | Whether a static parameter has a value can depend on how the `where` is written | #3053 |
| [0012](0012-default-argument.md) | A positional default changes an argument already given | #3034 |
| [0013](0013-string-search.md) | A string search matches only part of a character | #2854 |
| [0014](0014-blank-indentation.md) | Blank lines change the indentation of a triple-quoted string | #3040 |
| [0015](0015-keyword-order.md) | A keyword call reads earlier names too late | #3596 |
| [0016](0016-update-operands.md) | An update reads its receiver too late | #3668 |
| [0017](0017-macro-world.md) | A macro in a module's body doesn't see what the statement before it defined (new in 1.14) | #3060 |
| [0018](0018-unsigned-range-index.md) | An unsigned index can't reach a range's negative element | #4451 |

## Fixes in the fork's Julia

The maintainer's fork of Julia ([`napes/julia`](https://github.com/napes/julia), checked out at
`~/git/julia`) carries a fix for many of these bugs on `verne/1.14-patches`, on top of
`verne/base-1.14.0-rc1`. A patch fixes Julia; a case fixes Verne. Where Verne has no case, it follows
1.14.0-rc1, bug included, until a case is written. Refresh this table when the branch changes
(`git -C ~/git/julia log --oneline origin/verne/base-1.14.0-rc1..origin/verne/1.14-patches`).
When a patch may correct one of Julia's own tests, and how that is recorded, is condition 5 of
[ADR 0001](../adr/0001-fix-proven-julia-bugs/README.md).

| Patch | What it fixes | Issue | Verne |
|---|---|---|---|
| `350d32d02b` | subtype: Make the reported static parameters hold (upstream 64829) | #930 | follows the reference |
| `78df94db1b` | JuliaSyntax: Lex `'` after a string or command as an adjoint | #47 | case [0002](0002-prime-after-closing-delimiter.md) |
| `28ecb1eac7` | math: round `fourthroot` and `ComplexF16` `sqrt` only once again | #1010 | follows the reference |
| `1437678d5a` | iterators: let `last(::Flatten)` use `last` of the inner collections | #1011 | follows the reference |
| `090fb9344e` | irrationals: remove `cmp` methods that take "not less" for "greater" | #1012 | follows the reference |
| `93bed860e9` | gmp: Reject extra signs and inner whitespace when parsing a `BigInt` | #189 | follows the reference |
| `c3eb928b38` | JuliaSyntax: Lex `'` after a suffixed adjoint as an adjoint | #370 | case [0003](0003-prime-after-suffixed-prime.md) |
| `da2df622c9` | JuliaLowering: Accept an empty span at the first byte | #537 | follows the reference |
| `985c2133bf` | subtype: Give each choice on the left the same meaning in every pass | #540 | case [0004](0004-unsound-tuples-of-unions.md) |
| `fb0b6506ec` | subtype: Split a tuple of any length over a union | #579 | case [0005](0005-no-vararg-length-split.md) |
| `132de0e1e2` | subtype: Apply the kind cover to the elements of a tuple | #598 | case [0006](0006-kind-cover-over-tuples.md) |
| `e43cc8af56` | errorshow: Explain `@world(T, ages)` in a `MethodError` | #773 | follows the reference |
| `2b6f5333a6` | errorshow: Don't contradict "no constructors have been defined" | #775 | follows the reference |
| `a4c09161f3` | show: Print type-valued arguments in errors as `Type{T}` | #776, #916 | follows the reference |
| `a489c54170` | types: Substitute into internal `Intersect` nodes | #915 | follows the reference |
| `bb890711ab` | math: Round the last step of `x^n` once for `Float64` | #917 | follows the reference |
| `021cff496f` | broadcast: Keep the exact type when inferring the element type | #918 | follows the reference |
| `e94c62f04e` | promotion: Give `promote_typejoin_union` a right answer for `Type` | #918 | follows the reference |
| `aec5e5af83` | subtype: Compare the declared bounds of a type variable | #926 | follows the reference |
| `ef3cc2b812` | lowering: Keep the box of a captured variable that a loop reassigns | #936 | follows the reference |
| `bac4e4eed9` | lowering: Don't count an assignment that a labeled break skipped | #937 | follows the reference |
| `4002651753` | JuliaLowering: Let a macro assign to a global it declares | #939 | follows the reference |
| `d9405b1fca` | subtype: Keep static parameters within each other's bounds (corrects two tests that expect the bug) | #944 | follows the reference |
| `7d19032611` | lowering: Visit the value of a labeled break | #951 | follows the reference |
