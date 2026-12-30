# lexer_testing: text to lex, and the lexer's laws, for tests and fuzzing

Generators of text for the [lexer](..) (#1716), arbitrary bytes and a soup of Julia-like pieces, as
functions of [`check`](../../../rattle/check)'s `Choices`; and `laws`, the lexer's properties as `check`
properties, which this crate's tests check and [`lexer_fuzz`](../fuzz) runs for as long as it is given.

**Use it when** a test or a fuzz target needs text that the lexer meets in Julia source, or bytes that
it must survive; or to run the lexer's laws, by their structs.

**Not for** comparing with Julia's lexer: that is `bun tools/typescript/src/spec_lex.ts --fuzz` and the conformance
check ([`tests/conformance/lexer/check`](../../../../tests/conformance/lexer/check)). Nor for programs
that parse: [`lower_testing`](../../lower/testing) generates those.

## What it offers

```rust
let src = text(c);                  // bytes or soup, half the time each
let tokens = lexer::lexer::tokenize(&src);
```

| Item | Gives |
|---|---|
| `any_bytes(c)` | about 40 bytes, biased to ASCII (`check::bytes`) |
| `soup(c)` | up to `MAX_PIECES` (48) pieces, about 12, each one of 210: space, line breaks and comments (nested, and `#=` left open); identifiers outside ASCII (a combining accent, a subscript, a ZWJ); every keyword; every ASCII operator, and some that are errors (`**`, `--`, `.!`); operators outside ASCII, those with kinds of their own and others; numbers of every base, with exponents, `f0`, and malformed ones (`1.2.3`, `0x1.8`, `0b2`, `1.+`); string, command and character delimiters, escapes and interpolation (an interpolated name ended by a character that can't end it, U+061F or an unassigned one); invisible and bidirectional characters, an unknown one, and invalid UTF-8 |
| `text(c)` | `any_bytes` or `soup`, half the time each |

### `laws`: the lexer's laws as properties

One public unit struct a law, each a `check::Property` that draws `text`, writes it with `note!`, checks
with `verify_that_why!`, and reports every token's kind as a feature (`kind`, `kinds::code`) for the
fuzzer's guidance.

| Law | What it checks |
|---|---|
| `Lossless` | Every token has a length and ends inside the text, and the last ends at its end: the tokens' texts, one after another, are the text (#21; proved of the spec as `lex-total`). |
| `NoEnd` | No token is `EndMarker` (#702; proved as `lex-no_end`). |
| `Prefixes` | Lexing a prefix agrees with lexing the text on every token of the prefix that ends `LOOKAHEAD` (8) bytes or more before the cut: the same kind and length. Not proved. Julia's lexer looks ahead: `<--` is one token but `<-` is two, so `<` is decided three bytes on; an identifier looks at the next character, and a ZWJ in one at the character after it. |

```rust
use lexer_testing::laws::{Lossless, NoEnd, Prefixes};
check_all_pure!(log, Config { cases: 500, seed: 1 }; Lossless, NoEnd, Prefixes);
```

## How it is checked

- **Tests** (`src/tests.rt`): `laws` checks the three laws on 500 cases each, seed 1; `finds_a_false_law`
  shows that a false law (every text is one token at most) is found and shrunk to a handful of choices.
  `reaches_every_kind`: on 50,000 fresh cases, `text` reaches every kind the lexer makes (all 131 codes
  but `Unsupported`, which `lex` never makes, and `EndMarker`, the parser's). `lookahead_find` keeps the
  find that gave `Prefixes` its window.
- **Proofs:** the crate is `#![total]` and `#![never_panics]`: `soup` stops at `MAX_PIECES`, and each law's
  loops run over the tokens. Its limit (`specs/Allows.antt`, #950) is allocation only.
- **Fuzzed:** `lexer_fuzz` runs the same structs. A 60-second run of each with `--seed 7` held (6 to 9
  million cases each), and reached 129 of the 131 kind codes: every kind `lex` makes. It never makes
  `Unsupported`, and `EndMarker` is the parser's.
- **The window:** `Prefixes` failed with no window on `<--` cut after `<-`, which is why `LOOKAHEAD` is
  there. Long fuzzing runs haven't found a token decided further on.

## Pitfalls

- **`PIECES` is an array of byte strings,** so the crate's rule has `const_eval = True`.
- **A stream means something else once `PIECES` changes:** an old fuzz corpus still runs, but may no
  longer reach what it was kept for. A find that must stay goes in a test, by its text.
