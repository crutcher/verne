# lexer: Julia source to tokens, proved equal to its spec

`tokenize(src)` cuts Julia source into tokens, as Julia 1.14's own lexer (JuliaSyntax's
`Tokenize`) does. A token is a kind and a length in bytes. Whitespace, comments and invalid bytes
are tokens too, so the tokens cover the source with no gap. Its contract is `result ≡ spec.lex src`,
where `lex` in [`specs/Lex.antt`](specs/Lex.antt) is a reference lexer in AnTT, written for clarity.
The parser ([`syntax`](../syntax)) reads these tokens, and so do
[`syntax_matchers`](../syntax/matchers), the conformance test and the driver `lex_unproved`
([`tests/conformance/lexer`](../../../tests/conformance/lexer)).

**Use it when** you need Julia's tokens, a text's columns as Julia's `textwidth`, or test a character against
Julia's classes outside ASCII, or a text against `Base.isidentifier` (`scan::is_identifier`); or, in a
proof, when you need what the lexer's spec promises (`Rattle.lexer.specs.Lemmas.*`).

**Not for** trees or parsing (use [`syntax`](../syntax)), or for the values of literals: a token has
no value, only a span (reading literals is #69, #70).

## Modules

| Module | What it has |
|---|---|
| `bytes` | Classes of ASCII bytes: digits, identifier bytes, space, line breaks. |
| `token` | `Kind`, Julia's raw token kinds, with each operator outside ASCII as `UnicodeOperator(u32)`; and `Token`, a kind and a length. `EndMarker` is the parser's: `tokenize` never gives it (`lex-no_end`). As in Julia 1.14, a compound assignment is its operator (`CompoundOp`) and then `=`, dots are single tokens, and a character's quotes (`CharQuote`) are apart from the adjoint (`Prime`). Julia 1.14 names most operators `Operator`, with a precedence; Verne's kinds keep their names, and `syntax_matchers::julia` projects them. |
| `widths` | Over [`utf8`](../../util/utf8)'s decoding (#778): `char_width` (at most 2) and `text_width`, Julia's `textwidth`; `char_count`, Julia's `length`; `is_space_char`, Base's `isspace` (#533). Past ASCII they read [`unicode`](../../util/unicode)'s `width::textwidth` and `classes::is_space` (#1758), which `tools/shell/unicode_check.sh` compares with Julia on every code point. |
| `unicode` | Julia's classes of characters outside ASCII, as tables of ranges of code points. **Generated.** |
| `scan` | Classes of characters, and runs of them: lines, whitespace, comments, words, and an identifier's run through grapheme clusters (`identifier_rest`, `identifier_takes`: Julia's `lex_identifier`, by [`unicode`](../../util/unicode)'s grapheme machine, #42); `bidi_balanced`, whether a text's bidirectional embeddings and isolates balance as Julia's lexer counts them (#43, by `unicode`'s `bidi`), which makes an unbalanced block comment `ErrorBidiFormatting`; `is_identifier`, Julia's `Base.isidentifier` (one identifier, valid UTF-8, not `true` or `false`), which `types` uses to show a name. |
| `numbers` | Numeric literals, and the errors around them. |
| `kinds` | `code(kind)` and `point(kind)`, a kind as numbers, and the tests on the token before (`after_value`, `after_name`, ...). **Generated.** |
| `ops` | Operators and delimiters, and characters outside ASCII in code. |
| `literals` | String, character and command literals, and the code they interpolate. A string's or command's chunk whose bidirectional formatting doesn't balance is `ErrorBidiFormatting` (`bidi_kind`, #43), unless Julia set its count back where the chunk ends, at a continuation (`resets_at_end`). |
| `names` | Each kind's name in Verne and in Julia, for `Kind`'s `Show` and the conformance checks. **Generated** by `crates/verne/syntax/matchers/names.py`. |
| `lexer` | `tokenize`, and the stack of open literals it keeps (`Change`, `apply`, `top`). |

Each function's contract is that it returns what its namesake in the spec returns.

## Specs

| File | What it defines |
|---|---|
| [`Bytes.antt`](specs/Bytes.antt) | The ASCII byte classes. |
| [`Widths.antt`](specs/Widths.antt) | `char_width`, `text_width` (Julia's `textwidth`), `char_count` and `is_space_char`, over `utf8`'s `decode` and `sum_chars`. |
| [`Unicode.antt`](specs/Unicode.antt) | The classes outside ASCII, as range tables. **Generated.** |
| [`Kinds.antt`](specs/Kinds.antt) | `code`: each kind's place in `enum Kind`. **Generated.** |
| [`Lex.antt`](specs/Lex.antt) | `lex`: the tokens of a source text. The spec of the crate. |
| [`End.antt`](specs/End.antt) | `no_end`: that no token is `EndMarker`. The parser's contracts use it too. |
| [`Stack.antt`](specs/Stack.antt) | How a token changes the literals that are open, innermost first. |

[`lemmas/`](lemmas) holds what other crates import, as `Rattle.lexer.specs.Lemmas.*`
([`specs/Lemmas.antt`](specs/Lemmas.antt) lists them). `Lex.antt` there has facts that hold of any
lexer that meets the spec: each token takes its first byte and no more than there is (`*-fits`),
`lex-total` (the lengths add up to the source's: lossless), and `tokens-nonempty`. `End.antt` has
`lex-no_end`: no token is `EndMarker` (`no_end`), with a lemma `*-real` for each function that makes a
token. `parse_all`, which takes any tokens, keeps `no_end` as a premise of its `ends`; `parse_validated`,
which lexes for itself, discharges it with `lex-no_end` (#702). The others
(`Unicode`, `Scan`, `Numbers`, `Literals`, `Stack`, `Kinds`, `Members`) serve the proofs of
the module of the same name. [`proofs/`](proofs) holds the crate's own answers and loop invariants.

## Where it differs from Julia

- **Fixed on purpose** ([ADR 0001](../../../adr/0001-fix-proven-julia-bugs/README.md)): a word followed
  directly by an overlong encoding gives `ErrorInvalidUTF8`, where Julia throws
  ([case 0001](../../../variants/0001-overlong-utf8-after-word.md), #45); and a
  `'` right after a closing `"` or `` ` `` is the adjoint, where Julia opens a character
  ([case 0002](../../../variants/0002-prime-after-closing-delimiter.md), #47).

## How it is checked

- **Proofs:** the crate is `#![total]`, and every function is proved to return what the spec
  returns; `tokenize` is proved equal to `lex`. Losslessness (`lex-total`) and that no
  token is `EndMarker` (`lex-no_end`) are proved of the spec, so they hold of `tokenize`. `bazel build //crates/verne/lexer` is the verdict; an edit reproves in about
  8 s (`bun tools/typescript/src/crate_size.ts --time lexer`).
- **The spec against Julia:** [`tools/typescript/src/spec_lex.ts`](../../../tools/typescript/src/spec_lex.ts) evaluates `lex` with
  AnTT (after [`tools/shell/spec_check.sh`](../../../tools/shell/spec_check.sh)) and compares it with Julia's
  lexer, on files or on random texts (`--fuzz`; `--fuzz N SEED bidi` draws quotes, comments, continuations,
  line breaks and the nine bidirectional controls, #43), and `--utf8` compares decoding. `--binary` runs the
  compiled lexer instead, which is faster for long fuzzing runs. These are run by hand, not by
  presubmit.
- **Conformance:** [`tests/conformance/lexer/check`](../../../tests/conformance/lexer/check) lexes each
  file of `tests/conformance/lex` and checks Julia's tokens, written by `regenerate.sh` from the
  reference Julia; `tests/conformance/fixed` holds the hand-written tokens of the ADR cases. Presubmit reruns
  `regenerate.sh` when Julia is on the path, and fails if the expectations change.
- **Unit tests:** the lexer's tests are in [`syntax_matchers`](../syntax/matchers) (`src/tests.rt`),
  written with its matchers. `lexer_test` here runs one smoke test, `classes`, in `src/bytes.rt`.
- **Laws and fuzzing** (#1716): [`lexer_testing`](testing)'s `laws` (`Lossless`, `NoEnd`, and `Prefixes`:
  a prefix lexes as the text does up to 8 bytes before the cut) on arbitrary bytes and Julia-like text,
  500 cases each in its tests, and for as long as it is given by [`lexer_fuzz`](fuzz), guided by the
  token kinds reached (129 of the 131 codes, every kind `lex` makes, in a 60-second run with `--seed 7`).
- **Mutants** (#1710, #1484): recorded a file at a time in `tests/mutants/lexer/FILE.txt`, every file of
  `src/` (`bun tools/typescript/src/mutants.ts lexer --coverage`): 1,386 of 1,390 killed, by the proofs and the tests
  under this directory (the laws included). The 4 survivors are equivalent, each with its why: a
  `previous` byte that `block_rest` never reads when paired (`scan.rt`), a one-byte bound whose
  empty rest already answers (`ops.rt`), and a bound that lets in only byte 128, no digit
  (`numbers.rt`, twice).

## Pitfalls

- **Generated files are not edited by hand.** Rerun the generator instead:
  - [`tools/typescript/src/kinds.ts`](../../../tools/typescript/src/kinds.ts) (`bun tools/typescript/src/kinds.ts`), after changing `enum Kind` in `src/token.rt` or a
    test on kinds in `specs/Lex.antt` (it reads their clauses, such as `after_value`'s): writes
    `src/kinds.rt`, `specs/Kinds.antt`, `lemmas/Kinds.antt` and `proofs/Kinds.antt`. Then rerun
    `crates/verne/syntax/matchers/names.py`, and `tools/typescript/src/classes.ts` for the parser.
  - [`tools/julia/unicode_tables.jl`](../../../tools/julia/unicode_tables.jl), under the reference Julia only: writes
    `src/unicode.rt`, `specs/Unicode.antt` and `proofs/UnicodeTables.antt`.
  - [`tools/typescript/src/answer_unfolded.ts`](../../../tools/typescript/src/answer_unfolded.ts) `MODULE FILE`,
    after a module's code changes: writes `proofs/LexerUnfolded.antt`, `LiteralsUnfolded.antt` and
    `OpsUnfolded.antt` (`lexer`, `literals` and `ops`). Write the file with no answers first
    (`--from /dev/null`), so that `.dev` reports the goals open again.
- **`Kind` has no `PartialEq`.** Compare kinds by `kinds::code` and `kinds::point`, as
  `syntax::stream::same` and `syntax_matchers::kind_is` do.
- **A token has a length, not a place.** Its start is the sum of the lengths before it.
- **Other crates can't import `proofs/`.** A fact the parser or a test needs goes in `lemmas/`.
- **`spec_check.sh` is a faster loop, not the verdict.** It builds stand-ins for the types Rattle
  generates; at the split (#143), 7 modules failed under it, as before, because they import
  `Rattle.core`. Trust `bazel build`.
