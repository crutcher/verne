# tools/typescript

The project's tooling in TypeScript, run by [Bun](https://bun.sh) (#829: the Python tooling moves here,
one tool per layer, in the order #829 gives). The first port is `split_default`.

- **One package:** `tools/typescript/package.json`, with `"type": "module"` and a `tsconfig.json` set to
  `"strict": true` (and `noUncheckedIndexedAccess`). `typescript` and `bun-types` are the only
  dependencies, for type-checking; Bun runs TypeScript itself. The lockfile, `bun.lock`, is committed.
- **Layout:** the tools live in `src/NAME.ts`, each with `src/NAME.test.ts` beside it, run by Bun's own
  runner (`bun test`). Shared code goes in `lib/` once two tools need it: `lib/toolkit.ts` (`ROOT`, the
  reference Julia, `walk` and `isDir`, and Python's `\w`, whitespace, lines and path order, for ports
  whose output must match), `lib/repo.ts` (which files count, the tracked ones, and the crates with
  their deps and files: a new tool's crates and files come from here), `lib/crate_size.ts` (the crates and their lines), `lib/crate_dirs.ts`
  (where each crate is), `lib/devout.ts` (a `.dev` output, parsed), `lib/output.ts` (`writeOut`/`writeErr`: output a
  pipe gets whole, #1844), `lib/merge3.ts` (diff3 conflict blocks resolved line by line), `lib/pipes.ts` (a child's output read as Python's text mode reads it: `textLines`, `pyText`, #1948), `lib/difftest_gens/` (difftest's generators, a crate at a time, #1971), `lib/reuse.ts` (a check's pass reused on the same inputs: keys, the closures they hash, and the store, #2253), `lib/script_test.ts` (a shell script's test: stand-in commands in a scratch tree, and a run with a given environment, #2005) `lib/merge_queue.ts` (the merge queue's steps, over a `Runner` and a `Hub` that tests replace) and `lib/mutants.ts` (mutation testing's mutants, records, sample and runs, #829: `src/mutants.ts` is its command), `lib/inventory.ts` (the inventory's tables and coverage export, read from a measured root, #829: `src/inventory.ts` is its command), `lib/schedule.ts` (the schedule project's reads, `project`, `items` and `scheduled`, and the forecast's room, packing and parked work, `capacity`, `derive` and `parkedWork`, ported from `schedule.py`'s for #2117 and #2118, #829) and `lib/pyrepr.ts` (Python's `repr`s, number formats and `json.dumps`, with `PyFloat` for the numbers Python holds as floats). A shared Python module's port goes
  here while its Python copy stays for its Python importers (#829's one exception to one copy of a
  tool); the tool's command line moves to `src/` at once, and the Python copy keeps only what its
  importers use. `lib/`'s tests sit in `src/`, beside the tool's. A tool too big for one file keeps its
  parts in a folder of their own in `lib/`, with their tests (`lib/packages/`).
- **A port** keeps its tool's behaviour exactly: its Python tests are carried over as `bun test` cases,
  the two are compared on real inputs before the Python one is deleted (`split_default`: every `.antt`
  in the repository, outputs identical by hash), and its callers (presubmit, skills, docs) switch in the
  same layer. Python's `\w` knows Unicode and JavaScript's doesn't: write `[\p{L}\p{N}_]` with the `u`
  flag.
- **`bun run test`** type-checks (`tsc --noEmit`) and runs the tests. `tools/shell/presubmit.sh` runs it,
  after `bun install --frozen-lockfile`, among the static checks. `node_modules/` is git-ignored.
- **Output:** write with `console.log`/`console.error`, or `lib/output.ts`'s `writeOut`/`writeErr` for bytes
  or text that must end as given; never `process.stdout.write`. Every tool ends in `process.exit(main())`,
  and an exit right after `process.stdout.write` drops what a pipe hasn't read yet: a reader that waits
  gets at most 64 KiB (#1844).
- **Running a tool:** from the repository's root, `bun tools/typescript/src/NAME.ts ARGS`. Write its
  usage at the top of the file, as the Python tools' docstrings do, and add a row for it to
  `tools/README.md`.
