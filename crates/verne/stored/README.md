# stored: Base's process as bytes

Every program starts from the process that Base's own source leaves (`lower`'s `BaseSource.base_process`). Running that source at
each start takes longer the more of Base there is. So the build runs it once and writes the process down, and a start reads it.

| Name | What it does |
|---|---|
| `base_process()` | The process every program starts from, read from the stored bytes. Its contract is word for word the one of `lower::base_source::base_process`: the same process, and every value in it is valid. |

## How it fits together

- `src/read.rt`: a reader for each type of a process. It takes a value from the front of some bytes and gives it with the rest. Any
  bytes give some value, so nothing here can fail. `specs/Lib.antt` has the same readers as functions on lists, and each
  reader is proved equal to its own.
- **Written by the build**, by [`prelude_laws`' program](../prelude_laws/print/README.md): `src/bytes.rt`, each list of the process in
  parts of at most 32 elements or about 4,000 bytes; `specs/Tables.antt`, which parts a list has; and `lemmas/Parts.antt`, a proof for each
  part that its bytes say what `prelude_laws` has there.
- `specs/Base.antt` puts the lists together, and `lemmas/Same.antt` proves that it is `base_process`, by `prelude_laws`' `base-is`.

Nothing here is trusted: the program that writes the bytes is unproved, and a wrong byte is a proof in `Parts` that fails.

## The format

A number is one byte below 255, or 255 and eight bytes, the lowest first. A `u8` is itself. A list is its length and its elements, an
enum the constructor's number and its fields, a struct its fields. A part is a list. A constant that a spec can name has at most 10,000
elements, so a part with more bytes is several, which `both` joins.

**When a type of a process changes,** its reader in `src/read.rt`, its spec in `specs/Lib.antt` and its writer in
`prelude_laws/print/src/stored.rt` change with it. A new field stops the build; a writer and a reader that disagree stop it in `Parts`.

To see them: `bazel build //crates/verne/stored`, then `bazel-bin/crates/verne/stored/`.
