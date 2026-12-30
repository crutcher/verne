# driver: what the test drivers share

The IO and number text that the drivers share: those of the differential test
([`nat`](../drivers/nat), [`bigint`](../drivers/bigint), [`bigfloat`](../drivers/bigfloat), and the
`driver` package of each crate under [`crates/verne`](../../crates/verne) that has one) and the lexer's,
[`lex_unproved`](../conformance/lexer). It reads all of standard input, writes standard output, splits
lines into words, and reads and writes numbers and bytes in hex. It is proved, though the drivers
aren't, and it is thin: each part calls something proved elsewhere.

**Use it when** a driver reads operations from standard input and writes answers for
`tools/typescript/src/difftest.ts` or a spec tool.

**Not for** code that ships: `hex_nat` panics on a bad operand, on purpose. `verne`'s `main` and
`show::report` call `io::write_all` themselves.

- **IO** is Rattle's std: `io::stdin().read_to_end`, and `io::write_all`, whose contract says which writes
  it made, and which gives an error for a write that takes nothing. No crate here has a write loop of its
  own (#140).
- **Lines and words** are [`testfiles`](../../crates/rattle/testfiles)', re-exported.
- **Numbers** are `Nat`'s `from_text`, `to_text` and `to_digits`, and a digit is `show::digit_char`.

| Function | Does |
|---|---|
| `read_all()` | all of standard input, or `None` if a read fails |
| `write_all(bytes)` | writes all of `bytes` to standard output; false if a write fails or writes nothing |
| `lines(src)` | each line's `(start, end)`, without its `\n`; a last line with no `\n` counts |
| `words(line)` | each word's `(start, end)`, split at white space |
| `hex_nat(text)` | the number in hex, digits in either case; panics if `text` isn't one |
| `hex_word(text)`, `low_word(n)` | the lowest 64 bits of the number in hex, or of a `Nat` |
| `hex_text(hex)` | the bytes of a number in hex, the most significant first: how difftest writes a text, `0` for the empty one |
| `hex_bytes(hex)` | the bytes hex spells, two digits to a byte, every one kept (`00ff` is two); an odd count reads as if led by `0`; `None` if it isn't hex, so a driver can report it (#1657). The `types` driver reads its programs so |
| `put_nat(out, n)`, `put_word(out, w)` | appends lowercase hex with no leading zeros, and `0` for zero |
| `put_hex_bytes(out, bytes)` | appends each byte as two lowercase hex digits |
| `put_number(out, n)` | appends `n` in decimal |
| `answers::is(op, name)` | whether the operation is `name`: facts' `same_bytes`, which a spec can name (#1883) |
| `answers::flag(b)`, `answers::word(w)` | `1` or `0`, and a word such as `none`, as a fresh answer |
| `answers::hex(n)` | `n` in hex as a fresh answer, as `put_nat` writes it |

**Answers** (`src/answers.rt`, `specs/Answers.antt`, #1883): a proved driver returns each answer as a
fresh `Vec` with an `ensures` against its operation table, a `When` chain over `is op "name"`, with
`Flag` and `Hex` for its answers' shapes (nat_driver's pattern, #1049). The proved drivers
([`bigint`](../drivers/bigint), [`unicode`](../drivers/unicode)) build theirs from these. `is` is a byte
comparison of its own, written before #1769 gave byte equality one home (`show`'s `bytes::same`).

**Whole output** (`specs/Respond.antt`, `lemmas/Respond.antt`, #2418): what a driver writes for its
whole input, `Respond R src out`, given its reply to one line as the relation `R`: for each line of
`src` (`testfiles`' `line_spans`), in order, the reply and a `\n`, and nothing for a line with no reply.
`Reply read A` is the usual `R`: the line's first word (`word_spans`) is the operation, the others are
operands read by `read`, and the reply is `malformed` if one doesn't read, and otherwise a text the
answer relation `A` allows for the operands (`operand d vs i` is the one at `i`, `d` past the last). The
lemmas are one turn or the end of a driver's two loops: `written-step` and `written-end` for the loop
over lines, which keeps `Written` (what is written, then what the lines left write, is what the input
writes), and `operands-step`, `operands-end`, `operand-at` and `operand-past` for the loop that reads a
line's operands. [`bigint`](../drivers/bigint)'s `proofs/Respond.antt` shows how a driver matches its
generated facts to them.

The evaluators' outcomes are written by [`driver_outcome`](outcome), a package of its own so that only the
drivers that evaluate depend on `eval` (#1098).

## How it is checked

- **Proofs:** `is` is `same_bytes`, `flag`, `word` and `hex` are what `Answers` says (#1883); the
  lemmas of `lemmas/Respond.antt` hold for every reply relation, reader and answer relation (#2418); `write_all` gives true only when all of the bytes were written, in order, to fd 1. Reading a
  number gives the one its text stands for (`Nat`'s `specs.read`), and writing one appends a text that
  reads back as it. Nothing panics but `hex_nat`, `hex_word` and `hex_text`, and those only on a text
  that isn't a number in hex (`panics_only_if`). `read_all` and `write_all` are `#[partial]`, since they do
  IO; the rest is total.
- **Not proved:** what `read_all` gives, what `put_hex_bytes` writes, and what `hex_bytes` reads (it never panics). The drivers are unproved, but for those that #1049 and #1883 prove: [`nat`](../drivers/nat), [`bigint`](../drivers/bigint) and [`unicode`](../drivers/unicode).
- **Tests** (`src/tests.rt`, #1189, #130): `lines`, `words` and the hex functions on examples, and the round
  trips as properties, 500 cases each: a number through `put_nat` and `hex_nat`, from capitals too; a word
  through `put_word` and `hex_word`, and in decimal through `put_number`; a number's bytes through `hex_text`
  and `put_hex_bytes`; and a text in Python's form (no leading `0` digit, so maybe an odd number) through
  `hex_text`; any bytes, leading zeros too, through `put_hex_bytes` and `hex_bytes`, and `hex_bytes`
  agreeing with `hex_text` on a text in Python's form.
- **Through the drivers:** every differential test (`tools/typescript/src/difftest.ts CRATE`) sends its operands
  through `hex_nat`, `hex_word` or `hex_text`, and compares the answers with Julia's. A bug here shows as
  a difference in every crate at once.

## Pitfalls

- **A malformed operand panics,** which `difftest.ts` reports as the driver's exit status.
- **`hex_word` drops all but the lowest 64 bits,** with no error.
- **`hex_text` can't give a text that starts with a zero byte,** since the text is a number: `00ff` and
  `ff` are the same one. Read such a program with `hex_bytes`, and have difftest write it as a `Program` (#1657).
