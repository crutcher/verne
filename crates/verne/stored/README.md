# stored: Base's process as bytes

Every program starts from the process that Base's own source leaves (`lower`'s `BaseSource.base_process`). Running that source at
each start takes longer the more of Base there is. So the build runs it once and writes the process down, and a start reads it.

**Use it when** a program starts from Base, and the process is needed as a value.
**Not for** a proof about what Base's source leaves: `prelude_laws` has the process as a term.

## What it offers

| Name | What it does |
|---|---|
| `base_process()` | The process every program starts from, read from the stored bytes. Its contract is word for word the one of `lower::base_source::base_process`: the same process, and every value in it is valid. |

## Specs

- `src/read.rt`: a reader for each type of a process. It takes a value from the front of some bytes and gives it with the rest. Any
  bytes give some value, so nothing here can fail. `specs/Lib.antt` has the same readers as functions on lists, and each
  reader is proved equal to its own.
- **Written by the build**, by [`prelude_laws`' program](../prelude_laws/print/README.md): `bytes.rt`, each list of the process in
  parts of at most 32 elements or about 4,000 bytes; `specs/Tables.antt`, which parts a list has; `lemmas/Parts.antt`, a proof for each
  part that its bytes say what `prelude_laws` has there; and `proofs/Bytes.antt`, the answers for parts of several constants.
- `specs/Base.antt` puts the lists together, and `lemmas/Same.antt` proves that it is `base_process`, by `prelude_laws`' `base-is`.

Nothing here is trusted: the program that writes the bytes is unproved, and a wrong byte is a proof in `Parts` that fails.

## The format

A number is one byte below 255, or 255 and eight bytes, the lowest first. A `u8` is itself. A float is
always its eight bytes, the lowest first, with no mark before them. A list is its length and its elements, an
enum the constructor's number and its fields, a struct its fields. A part is a list. A constant that a spec can name has at most 10,000
elements, so a part with more bytes is several, which `both` joins.

## How it is checked

`lemmas/Parts.antt` has one theorem for each part, which the checker decides by running the reader on the part's bytes, and
`lemmas/Same.antt` joins them. The program that prints them has tests of its own (`prelude_laws/print`), [`tests/`](tests/README.md) has the readers' tests, and every test of `cli` starts
from the stored process.

## Pitfalls

**When a type of a process changes,** its reader in `src/read.rt`, its spec in `specs/Lib.antt` and its writer in
`prelude_laws/print/src/stored.rt` change with it. A new field stops the build; a writer and a reader that disagree stop it in `Parts`.

To see them: `bazel build //crates/verne/stored`, then `bazel-bin/crates/verne/stored/`.
