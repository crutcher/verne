# show: how values read in diagnostics

`Text` is a message built in pieces, and `report` writes one to standard error. `Show` is how a value of
a type writes itself into a `Text`. Any crate may depend on this one and implement `Show` for its own
types, as Rust keeps `Debug` in core. That matters because Rattle enforces the orphan rule: `Show` for a
type can only be implemented in the type's crate or in this one.

**Use it when** a value has to be read by a person in a test's failure, an error message, or a log, and
your crate defines the value's type.

**Not for** a language's own printing, whose output is a feature with its own spec, or for parsing.
The one exception is the digit alphabet (`digits`), GMP's for bases 2 to 62, which numbers' text in a
base shares: `Nat` and `BigInt` write and read their digits through it. And like `report`, `args` serves a
program's edge: `arguments()` reads the program's arguments, here because every host already depends on
this crate.

The testing libraries re-export it, so tests keep writing `testkit::Text` and `expect::Show`.

## Modules

| Module | What it holds |
|---|---|
| `args` | The program's arguments as byte strings, once for every host at the system's edge (#1468): `arguments()` is std's `env::args` list, the program's name first, each argument its bytes (proved: `result ≡ specs.env.arguments this-call.ends`). It reads memory, with no system call. bench, fuzz and the command line read their arguments through it; they write through std's `io::write_all`. |
| `bytes` | Byte strings and ASCII bytes, once for every crate (#1769), proved: `same(a, b)` (facts' `same_bytes`, the one equality of byte strings, #811), and the ASCII classes `is_digit`, `is_letter` and `is_word` (a letter, a digit or `_`), each `specs.Bytes`'. For the rest of what crates wrote for themselves, use what exists: std's `Vec::extend_from_bytes` appends (`old ++ bytes`), `to_vec()` copies, and `digit_char(d, 16)` and `digit_value(c, 16)` are the hexadecimal digits. |
| `digits` | GMP's digit alphabet for bases 2 to 62 (`mpz_get_str`, `mpz_set_str`), proved: `digit_char(d, base)` writes a digit (`specs.digit_char`), and `digit_value(c, base)` reads one, or gives `None` (`specs.digit_value`). Up to base 36 a letter reads in either case. `specs/Lib.antt` proves that reading a written digit gives it back (`digit_value-char`). |
| `text` | `Text`: `new`, `bytes`, `push`, `push_text`, `push_byte`, `push_decimal` and `push_hex` (for `u64`), and `report`. The free function `report(bytes)` writes bytes to standard error. |
| `values` | `Show`, with `show` and `show_list`, and its implementations: integers (in decimal), `bool`, `char`, `&str` and `String` (quoted, with escapes), `Vec` and slices, `Option`, `Result`, and pairs and triples. `push_quoted` writes bytes between quotes, with escapes. |

## Semantics

- **Writing is total.** Everything here is proved to end and never to panic, except the two functions that print, `report` and `Text::report`. They are `#[partial]`.
- **`report` says what it writes** (#1484): each of its calls is a write of the next bytes to standard error (`always io`, over `specs.Writing 2 bytes io.old`, std's `WritesOn`), and nothing else; true means every byte went (`specs.Reported bytes io.old io.new true`), false that a write failed or took nothing (std's `GivesUp`). `Text::report` says the same of the text's bytes. A caller's own `io` contract can cite them.
- **`report` stops at a failed write,** or at a write of no bytes, and returns `false`. It is std's `io::write_all`, which tries again only after a signal interrupts a write.
- **Lists:** `show_list` prints `[a, b, c]` by default. A type may print its lists another way: `u8` prints a list of bytes as `b"text"`, with `\xNN` for the bytes outside ASCII's printable ones.
- **`Text`'s bytes are stated** for `new` (empty), `bytes`, `push`, `push_text` and `push_byte` (the old bytes, then the new). What `push_decimal`, `push_hex` and `Show`'s implementations add is tested, not specified.

## Implementing `Show`

```rattle
use show::{Show, Text};

impl Show for Nat {
    fn show(&self, out: &mut Text) {
        // decimal, from the proved to_digits(10)
    }
}
```

`Nat` and `BigInt` implement it in decimal, with a `-` for a negative integer. So `expect`'s `eq(x)` and `note!` work on
them directly.

## How it is checked

- **Proofs:** totality, for all but the two printing functions; what `report` and `Text::report` write; what `Text`'s `push`, `push_text` and `push_byte` add; and the digit alphabet's contracts and round trip.
- **Tests:** `crates/rattle/show/src/tests.rt` prints through `report`. [`tests`](tests/README.md), a package of its own so that it can use `expect` (which depends on `show`), checks with `expect_that_io!` the exact text that every `Show` implementation, `push_decimal`, `push_hex` and `push_quoted` write, each kind of escape included, and the whole digit alphabet in bases 36 and 62. A mutation run over the crate runs both packages' tests (`bun tools/typescript/src/mutants.ts` takes every test target under `crates/rattle/show`), so together they have to cover it.

## Pitfalls

- **A test that prints must be `#[partial]`** in a `#![total]` crate, since IO isn't total.
- **Implement `Show` in the type's own crate.** A third crate can't, because of the orphan rule. That rule is why this crate exists, and why `Show` doesn't live in `expect`.
