# prelude_print_unproved: prints Base's parses and processes for `prelude_laws`

Writes the three lemma files of [`prelude_laws`](../README.md) that the build makes (#4420). It parses and runs Base's own source
with `lower`'s compiled code, as `base_source::base_process` does, and prints the values as AnTT text, each with the proof by
which the checker computes it again. It also writes the same process as bytes, with their proof, for [`stored`](../../stored/README.md).

- `src/main.rt` writes the modules: `files`, `runs` and `prelude`; and for `stored`: `bytes`, `tables`, `reads` and `answers`.
- `src/codes.rt` answers `codes`: what calls of Base's functions are lowered to, for the script that writes the families
  (`tools/typescript/src/families.ts`).
- `src/printed.rt` prints a value: an expression, a type, lowered code, a process. Each type has one line for each constructor.
- `src/stored.rt` writes a value of a process as bytes, as `stored/src/read.rt` reads them.

## Running it

A module's name on standard input, the module on standard output:

```sh
bazel build //crates/verne/prelude_laws/print:prelude_print_unproved
echo runs | bazel-bin/crates/verne/prelude_laws/print/prelude_print_unproved
```

`codes` is the one word with more after it: one call a line, a name of Base and a letter for each argument's type
(`src/codes.rt`, `argument`). Its answer is one JSON object a line: the body that the call enters, or why it enters none.

```sh
printf 'codes\nflipsign i i\n' | bazel-bin/crates/verne/prelude_laws/print/prelude_print_unproved
```

The build runs it by itself (`../BUILD.bazel`). If it can't, it ends with 1 and a line that says why: which file doesn't parse,
throws (and what), has a statement that doesn't lower or runs out of fuel, or which type `src/printed.rt` or `src/stored.rt` has no line for.

**When a type of `ast`, `ir`, `types` or `eval`'s process changes,** `src/printed.rt` and `src/stored.rt` change with it, and `stored`'s readers. A new variant of an
enum either stops this build or gives the message above; a new field is a proof that no longer checks.

## How it is checked

`src/tests.rt` checks what `respond` answers to each name and to an unknown one. The values are checked by the proofs that are
printed with them, in `prelude_laws`. The program is unproved, since nothing rests on it: a wrong text is refused, and one that
is accepted says what it proves. So is `codes`' answer: a law about a body that Base doesn't have is refused.
