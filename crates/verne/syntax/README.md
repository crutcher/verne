# syntax: Julia's parser and green tree, proved equal to its spec

`parse_all(depth, src, tokens)` parses Julia source, from [`lexer`](../lexer)'s tokens, into
JuliaSyntax's lossless green tree, kept flat in postorder: every byte of the source is in one leaf,
and the tree holds kinds, flags and spans but no values. The spec is a reference parser in AnTT,
[`specs/Parse.antt`](specs/Parse.antt), which follows JuliaSyntax's recursive descent
(`julia/parser.jl`) function by function, over a model of its `ParseStream`
([`specs/Stream.antt`](specs/Stream.antt)). The parser in Rattle is proved equal to it, function by
function. [`syntax_matchers`](matchers) and the parser's conformance test use it; lowering, still
planned (`crates/verne/lower` in [docs/SPEC.md](../../../docs/SPEC.md)), will.

For triple-quoted strings the parser follows the manual where Julia 1.14 differs (#3040).
Blank lines do not set the indentation. Like other lines, they lose the common prefix only
if they start with it. The closing line still counts, even when it holds only spaces or tabs
before the quotes. Run `bazel test //crates/verne/syntax/matchers:syntax_matchers_test`
to check the indentation and the spans of the remaining text.

**Use it when** you need the tree Julia 1.14's parser gives for some source, or, in a proof, what
the parser's spec says (`Rattle.syntax.specs.*`, and the lemmas as `Rattle.syntax.specs.Lemmas.*`).

**Not for** tokens alone (use [`lexer`](../lexer)), the values of literals (#69, #70), or
JuliaSyntax's `validate_tokens` messages, which aren't in Rattle yet (#92).

## Modules

| Module | What it has |
|---|---|
| `tree` | `Head` (a token's kind, or a syntax kind such as `Call`; 1.14's `op=`, `DotsIdentifier` for `..` and `...` as names, and `...` for a splat, all built from tokens), `Node` (a node in postorder: its head, flags, span and how many descendants it has), and the flag bits (`TRIVIA`, `INFIX`, ...). |
| `classes` | The classes of token kinds the parser tests, `Prec`, and range tables for `UnicodeOperator`. **Generated.** |
| `stream` | JuliaSyntax's `ParseStream`: `State`, `Ctx`, `Mark`, `Diagnostic`, and the peek and bump functions. Its types are the ones the spec uses. |
| `parser` | The recursive descent: each `parse_*` takes `d`, the nesting it has left. `parse_all` is the entry. |
| `literal` | Numeric literals' exact values: `scaled` (a float as `m × base^±e`), `int_literal`, and `literal_values`, one per node. |
| `validate` | `validate_tokens` (#92): each leaf's check (`leaf_check`: float ranges by `float_check` on exact values, escapes, error tokens' messages), the walk (`check`) and the stable sort of the diagnostics (`sort_by_first`). The entries: `parse_validated` (lex, parse, validate; a source under 2^60 bytes), `try_parse_validated` (any source: none from 2^60 bytes on, #1209), and `has_error`, whether a parse's diagnostics hold an error rather than only warnings. |
| `messages` | `token_error`: the message of each error token kind, with Julia's `repr` of the character (`repr_char`) or the token's text (`repr_invalid`: invalid UTF-8, or unbalanced bidirectional formatting, #43) it names. For `validate_tokens` (#92). The `repr` is [`unicode::escape`](../../util/unicode)'s since #1770; `repr_char`, `repr_invalid` and `push_escaped_char` stay here as calls to it until `eval`, `cli` and `syntax_treeform` call `unicode` themselves. |
| `shape` | `well_formed`: whether nodes in postorder are one tree over the source (`specs/Tree.antt`). Proved equal to the spec; the difftest runs it on every parse (#21). |
| `align` | `aligned`: whether a parse's leaves follow its tokens (`specs/Align.antt`): each token a run of leaves whose spans add up to its length, one of them of its kind (`steal` moves bytes into a leaf of another kind), or two tokens glued into one leaf (a signed number). Proved equal to the spec; the difftest runs it on every parse (#634). |
| `escapes` | `unescape`: the escapes of character and string literals (`unescape_range`), as the bytes they stand for and a diagnostic for each bad one; `unescape_raw`: a raw string's or command's text (`unescape_raw_range`), where only backslashes before the delimiter or the end are escapes, and `\r\n` is `\n`. For `validate_tokens` (#92). Literal values (#70), as `parse_julia_literal` gives them: `string_value(text, cmd, raw)`, a `String` or `CmdString` chunk's bytes (none for a bad escape), and `char_value(text)`, a character literal's `Char` from the text between its quotes, its bytes left-aligned in a `u32` (none for a bad escape or other than one character); `read_char`, the bytes `read(io, Char)` takes. |

## Specs

| File | What it defines |
|---|---|
| [`Classes.antt`](specs/Classes.antt) | The kind classes, `prec`, `kind_text`, and `utf8` (a code point's bytes). **Generated.** |
| [`Tree.antt`](specs/Tree.antt) | `well_formed`: a list of nodes in postorder that is exactly one tree, whose leaves cover its span. |
| [`Align.antt`](specs/Align.antt) | `aligned`: the leaves, read in order, follow the tokens: every token boundary is a leaf boundary but a glued pair's, and each token's run has a leaf of its kind. |
| [`Stream.antt`](specs/Stream.antt) | `ParseStream` as a value, and its functions (`peek`, `bump`, `emit`, ...). Bytes count from 0, where JuliaSyntax counts from 1. |
| [`Parse.antt`](specs/Parse.antt) | The parser: a recursive function is named by a `Which`, and `run` dispatches on it with fuel. `parse_all` is the whole source. |
| [`Model.antt`](specs/Model.antt) | Which spec `Stream` a Rattle `State` is (`model`), `total` (the tokens' bytes), and `runs`, `run` at a depth. |
| [`Validate.antt`](specs/Validate.antt) | `validate`: JuliaSyntax's `validate_tokens` (error messages, escapes, float ranges, sorted diagnostics), and the values of string and character literals (`string_value`, `char_bits`, `char_value`, #70). All of it has Rattle code: `validate`, `escapes` and `messages`; `repr_char`, `repr_invalid` and `escape_char` are `unicode`'s `specs.Escape` (#1770). |
| [`Literal.antt`](specs/Literal.antt) | Integer literals' values (`int_literal`) and `values`, a value per node. |

[`lemmas/`](lemmas) (`Classes`, generated, `Depth`, `Marks`, `Model`, and `Tree`) is what other crates may import.
`Depth` holds the parse's monotonicity in its depth (RFC 12, #1253): a run that never reaches its nesting
limit (`settled`: the same whatever happens at depth zero) is the same at every larger depth (`settled-up`,
`parse_all-monotone`), proved through `run_with`, `run` with its bottom as a parameter, without looking
inside `dispatch`. `Tree` holds how nodes read into
trees (#21): reading in two parts (`trees-app`), on a deeper stack that is left alone (`trees-base`), the
reads' sizes and spans adding up to the nodes' count and leaf bytes (`trees-sums`), and a forest taken
off exactly by its size and span (`take-exact`). `Marks` holds `good` marks, the ones `emit` may close: a
leaf keeps them good (`good-leaf`), and so does `emit` at a good mark, for the marks at or below it
(`good-emit`, through `forest-close`). Every function that takes the parser's state says so in its clauses (#21):
- **Requires:** its marks good (`requires good_X`, for each `Mark`, `CallState.mark`, `StrState.mark`, and
  `BracketsState.start` when `has_start`).
- **Ensures:** `keeps` up to the lowest of them, or the node count.
- **`emit`:** requires its mark good and the leaves to cover the bytes read.
- **`steal`:** moves bytes between two leaves, so it keeps every mark but one between them
  (`keeps_but`, `good-steal`), given a good mark just after them. `dedent` keeps the string's mark,
  given that every indentation has one (`indents_ok`), which `chunk_step` establishes and the string
  loop carries.
- **`parse_all`:** its nodes are whole trees (`whole`). When the last node is over all the others
  (`last_covers`), as when the parse reached its end, they are one tree over the tokens' bytes
  (`one`, through `one-tree`). A parse that reaches its end (`spec.parse_ends`: `parse_toplevel_from`'s
  loop takes its `EndMarker` path within its depth and steps), over tokens none of which is the end
  marker (`no_end`, as the lexer's), has that last node (`ends`, #633): `parse_toplevel_from` returns
  whether it ended (`ended`), and then its `Toplevel` is last over everything after its mark
  (`covers_from`, `emit-last`) and every token has been read (`at_end`, `trivia-ends`), so
  `bump_rest` adds nothing. A parse that ran out of depth or steps ends in error leaves after its
  trees (#108).
- **`parse_validated`:** lexes for itself, so its `ends` needs no premise on the tokens (#702): a
  parse that reaches its end is one tree over the whole source. The lexer's tokens are never the end
  marker (`lex-no_end`), `lex-total` makes their bytes the source's, and `validate` keeps each node's
  `shape` (leaf, descendants, span; `check-shape` in `proofs/Leaves.antt`), on which alone reading
  trees depends (`well_formed-shape`, `lemmas/Tree.antt`).
[`proofs/`](proofs) holds the loop invariants and the answers for `stream`, `literal` (`Literal.antt`),
`validate` (`Validate.antt`), `escapes` (`Escapes.antt`), the pass (`Pass.antt`), the leaves' bytes (`Leaves.antt`) and `shape` (`Shape.antt`); `align`'s answers are all the tactic's.

## How it is checked

- **Proofs:** the crate is `#![total]`. `parse_all`'s contract is
  `m.model src tokens result ≡ spec.parse_all depth src tokens`, given
  `m.total tokens ≤ length src`; each stream and parse function is proved equal to its namesake.
  `bazel build //crates/verne/syntax` is the verdict.
- **The spec against Julia:** [`tools/typescript/src/spec_parse.ts`](../../../tools/typescript/src/spec_parse.ts) evaluates the spec
  with AnTT (after [`tools/shell/spec_check.sh`](../../../tools/shell/spec_check.sh)), on tokens from the proved
  lexer, and compares trees and diagnostics (through `validate`) with Julia: on the parse corpus
  (`--corpus`), on texts, and on random texts (`--fuzz`).
  [`tools/typescript/src/spec_tree.ts`](../../../tools/typescript/src/spec_tree.ts) checks that Julia's own trees in the corpus are
  `well_formed` (312 of 312 at the split, #143). Both are run by hand, not by presubmit.
- **Float literals and escapes against Julia:** [`tools/typescript/src/difftest.ts`](../../../tools/typescript/src/difftest.ts) `syntax`
  runs `validate::float_check` through [`driver`](driver) on literals biased to the edges of
  Float64's and Float32's ranges, `escapes::unescape` on texts dense with escapes, `escapes::string_value` (plain, raw and a raw
  command's) on the same and `char_value` on character literals' texts (#70), and
  `messages::repr_char` and `repr_invalid` on good and bad characters, literal values
  (`literal::int_literal` and `scaled`, #273), and the whole pass
  (`validate`: lexed, parsed and validated) on texts dense with what it checks, and compares
  each answer with JuliaSyntax's
  ([`tools/julia/difftest/syntax.jl`](../../../tools/julia/difftest/syntax.jl)). Its regressions
  (`tests/difftest/syntax/regressions.txt`) hold the ties and the two spec bugs it and a planted bug
  found (#272). Presubmit runs it when this crate or the difftest tools change.
- **Conformance:** [`tests/conformance/parser/check`](../../../tests/conformance/parser/check) runs
  the parse tests of `tests/conformance/parse`, each a source and its `.tree` (#755): the validated
  tree (`parse_validated`), projected by `syntax_treeform`, against Julia's, 319 of 321 (the other
  2 are `Float32` leaves, #1523, in
  [`known_differences.txt`](../../../tests/conformance/parser/known_differences.txt)). It also
  matches the validated tree with Julia's lossless `.green`, for the 320 tests that have one, which
  catches trivia, spans and leaf kinds: all agree (escapes and over-long characters, once 8
  differences, are error leaves after `validate` as in Julia, #70). Presubmit reruns
  `regenerate.sh` when Julia is on the path, and fails if the expectations change.
- **Unit tests:** in [`syntax_matchers`](matchers) (`src/tests.rt`, `parses_*`). This crate has no
  `rattle_test` of its own.
- **Mutants** (#1710): recorded a file at a time in `tests/mutants/syntax/FILE.txt`
  (`bun tools/typescript/src/mutants.ts syntax --coverage`), the build's proofs and every test under this directory
  (`syntax_matchers`' included) against each. Recorded so far: `lib.rt` and `tree.rt` (no mutants),
  `messages.rt`, `shape.rt`, `align.rt`, `stream.rt` and `escapes.rt` (all killed), `literal.rt` (160 of
  163; the 3 are equivalent: two hex bounds that let in only `g` or `G`, whose value there is the 16 of
  "no digit", and a bound whose arms agree at equality) and `validate.rt` (103 of 106; the 3 are
  equivalent: an unreachable arm and two shortcuts the general test agrees with). A mutant here takes
  about 80 s, so `parser.rt` (3,360 mutants) and `classes.rt` (935) are left to presubmit's sampled
  kill rate.
- **Not proved:** that `parse_all`'s tree is `well_formed`. [docs/SPEC.md](../../../docs/SPEC.md)
  states it as the goal, and #21 tracks the proof (#108: deep nesting breaks it as stated); no
  theorem uses `Tree.antt` yet, and only the conformance test and `spec_tree.ts` bear on it. Of
  `parse_validated` (lex, parse, validate) is proved equal to the spec's whole pipeline: `fits`
  carries `leaf_span s.out ≤ s.byte` through every stream function, so a parse's leaves fit in its
  source (#277). Nor that the leaves follow the tokens (#634): the difftest's `aligned` checks it on
  every parse, and its regressions hold a glued number and dedented strings. No mutation run is recorded.

## Pitfalls

- **`parse_all` requires tokens that cover no more than the source.** Pass `tokenize(src)` of the
  same `src`.
- **`depth` is a nesting limit, not fuel for the whole parse.** Past it the parser stops with
  "expression is nested too deeply for the parser". The tests and `spec_parse.ts` use 2000
  (`syntax_matchers::tree::DEPTH`).
- **The diagnostics are before `validate_tokens`:** no messages for error tokens, and a bad escape
  or a long character is a plain `String` or `Char` (#70, #92).
- **`Prec` shares variant names** with `Kind` (`Arrow`, `Colon`, `Dot`, `Plus`) and with `Head`
  (`Comparison`). AnTT variants are bare, so a spec that imports both renames one, as
  `Parse.antt` does (`Arrow as PArrow`, `Colon as PColon`, `Plus as PPlus`, `Comparison as
  PComparison`). In Rattle, qualify them (`Kind::Plus`, `Prec::Plus`).
- **Compare kinds with `stream::same`,** by number: `Kind` has no `PartialEq`.
- **Generated files are not edited by hand.** [`tools/typescript/src/classes.ts`](../../../tools/typescript/src/classes.ts), under
  the reference Julia, writes `specs/Classes.antt`, `src/classes.rt` and `lemmas/Classes.antt` from
  JuliaSyntax and from `Kind`, `Prec` and `Head`; rerun it when any of them changes. When `Kind` or
  `Head` changes, also rerun `matchers/names.py`; a new head may need a name in
  `tests/conformance/lexer/julia_names.py`'s `HEAD_NAMES` (and its TypeScript copy).
- **The crate is over the size budget:** 13,400 lines against
  [`tools/typescript/src/crate_size.ts`](../../../tools/typescript/src/crate_size.ts)'s 10,000 (#143), and an edit reproves all of it,
  in about 39 s. While working, check one module with
  `bazel run //crates/verne/syntax:syntax.dev -- --only PREFIX`.
