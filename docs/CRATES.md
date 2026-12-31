# What every crate has

The baseline that every crate meets: libraries, binaries, drivers, test packages and conformance
checks (#234). A foundation library meets the stricter standard below, [the foundation standard](#the-foundation-standard),
on top of this. `tools/typescript/src/crate_docs.ts` checks the parts that can be checked, and presubmit runs it.

A crate is a package with a `rattle_library` or `rattle_binary` and a `src/`. Its **kind** decides
what its README holds:

| Kind | Which crates | Examples |
|---|---|---|
| **library** | any other `rattle_library` | `crates/math/nat`, `tests/driver` |
| **test package** | a package named `tests` or `laws`, or under `tests/conformance` | `crates/math/nat/laws`, `tests/conformance/parser/check` |
| **binary** | a `rattle_binary`, or a library whose name ends in `_unproved` | `tests/drivers/nat`, `tests/conformance/lexer` |

## Marks

A library's root has `#![total]` and `#![never_panics]`: our code carries the strongest marks that
prove, on the code itself ([ADR 0004](../adr/0004-strongest-marks/README.md); the tightening review in
[META_CYCLE.md](META_CYCLE.md)). A
function opts out only with a reason that it states:

- **`#[partial]`:** it prints, through `show::report` (whose `std::io::write` is partial), or it is a
  test.
- **`panics_only_if { ⊤ }`:** it is a test whose `assert!` can fail (until it moves to the runner,
  #943), or `expect`'s `assert_that_panics!`, which aborts by design.

`tools/typescript/src/crate_docs.ts` checks both marks. A library that doesn't have one yet is listed in its
`PENDING_MARKS`, with the issue that adds it.

**Limits** (#950): a proved crate also says what its functions may do, in Rattle's module limit,
`specs/Allows.antt` (listed in `specs/Lib.antt`): a crate-wide row that is a bound (`no_more`,
`heap_aborts`, `fallible_allocations` or `allocations`; today `no_more` for `facts` and `utf8`: nothing
beyond their bounds' methods) or `allocations` (every other library: allocation, and no system call
but memory's, no IO, no thread), an `unrestricted` row for each `#[cfg(test)]` module, and `unrestricted`
for a host at the system's edge, with its reason (`cli`'s `interpret_deep` starts a thread; the
`verne` binary's reads and writes). A call into a crate with a larger allowance is a goal, so a crate
is limited after the crates it calls. `tools/typescript/src/limits.ts` checks the tables in presubmit.

The marks are claims, so a library's ledger has a `CRATE.marks` row (`proved: `marks``, which
`proof_ledger.ts` checks against the root), and the stack's claims rest on them (`stack.never_panics`).
`proof_ledger.ts` refuses a crate's ledger without that row, or with another status in it (`open: #N`
is allowed while the root lacks a mark), so the id can't name another claim (#1096). A library or
driver under `tests/` keeps a ledger if it opts in by having a `PROOFS.md` (#1096): the tool then reads
it as a crate named by its target (`bigint_driver.marks`, in `tests/drivers/bigint`), checks its rows,
asks for its marks row, and `--missing` asks for a row for each of its public contracts. The proved
drivers and their shared `driver` have one; a package without the file is not read.

## Tests

Every crate has tests (#1189): libraries, binaries and drivers alike. A crate's tests are its own
`#[test]`s, run by a `rattle_test` target, or a package dedicated to them: `NAME/tests`, `NAME/laws`
(property tests), or a home that `crate_tests.ts` names (`syntax_matchers` for `syntax`). A test
package is tests itself.

A `NAME/tests` package suits two cases:

- **The tests need a library built on the crate** (`check`'s tests use `expect`, whose tests use
  `check`), so inside the crate they would be a build cycle.
- **The crate is large** (`eval`, #3266). A crate's own `#[test]`s make `NAME.tests` prove the whole
  crate again with them, twice for `bazel test` (a theorem, and a linked one for the harness). A
  package of tests proves only itself, on the crate's contracts.

A package's tests see only the crate's public items. Where a test needs an internal item, make that
one item `pub`, keeping its contract, or test it through a public function's contract. Never weaken
a contract for a test.

A crate with no code (`facts`: lemmas only) is checked by its proofs, and by the proofs that use them. Difftests and
conformance runs check a crate further, but are not its tests: a driver's tests cover its pure parts,
such as reading a line into an operation and writing an answer.

`tools/typescript/src/crate_tests.ts` checks it in presubmit. A crate without tests yet is in its
`PENDING`, with the issue that adds them.

## A testing subcrate

A crate may have a `testing/` subcrate, `NAME_testing` in `crates/GROUP/NAME/testing`: matchers,
property helpers, builders and environment wrappers for the crate's own API ([ADR 0005](../adr/0005-test-environments/README.md)).
It is public, so a crate that uses the API tests it with the same matchers. Examples: `nat_testing`
(generators of `Nat`s), `base_testing` (matchers on an `Outcome`), `types_testing` (the store's helpers
and a runner that hands a body a store), `lower_testing` (generators of Julia programs, total by their
depth), and `syntax_matchers`, the first of them, under its older name.

- **What goes in it:**
  - a **matcher** on the crate's values (with a spec, so `prove_that!` sees through it);
  - **property helpers:** generators of the crate's values or inputs (`nat_testing`'s `nats()`,
    `lower_testing`'s programs), and `Property` implementations of laws the API keeps (a round trip,
    an operation against its spec; `nat_testing`'s `laws`), so that the crate's tests and its users' (a fuzz
    binary) run the same properties;
  - a **helper** that builds the crate's values without a panic (`Result<_, Failure>`);
  - an **`Env` extension** that hands a runner's body what the crate's tests set up again and again.
- **Its rule:** a library with the marks above, and the README of a library.
- **The crate's own tests can't use it** (a crate's tests can't depend on a crate built on it): they
  keep a private copy, or move to a `tests` package that depends on both. A copy's header says
  `//! copy-of: PATH`, and `tools/typescript/src/copies.ts` (in presubmit) holds it to its source.
- **Parsimony:** the parsimony pass looks for duplication that recurs across `testing/` subcrates, and
  lifts it into a core: a shared Verne testing crate for what is Verne's, or `expect` and `testkit` for
  what is generic.

## The README

`README.md` beside the crate's `BUILD.bazel`. Agents are its main readers: it says what the crate is
for, where to look next, and what was checked, so that nobody has to read the source to find out.

**Every crate:**

- **The title,** `# NAME: what it is`, where NAME is the crate's name in its `BUILD.bazel`.
- **A summary paragraph:** what the crate does, and what uses it.
- **`## How it is checked`:** what is proved, what is tested and how (tests, laws, the differential
  test, conformance, mutation runs), and what isn't checked. Say plainly what is unproved, such as
  an `_unproved` target or code under `#[cfg(test)]`.

**A library also has:**

- **`**Use it when**`** and **`**Not for**`**, in the summary.
- **What it offers:** a module map, or a table of its surface with each contract in words.
- **`## Pitfalls`:** misuse that has happened, and what to do instead. "None recorded yet" is a
  valid entry; delete nothing from it that is still true.

**A test package also has:**

- **`## What it checks`:** which crate, which claims, and on what data.
- **`## Running it`:** the command, and how to read a failure.

**A binary also has:**

- **`## Running it`:** the command, its input and its output.
- If it is `_unproved`, why it is, and what would let it be proved (an issue).

Sections beyond these are welcome. A crate's own topics (Semantics, Representation, Proofs) go
between the summary and **How it is checked**.

## Beyond the README

- **Modules** start with a header comment: one summary line, then what the module is for.
- **Public items** have a one-line summary and their contract in words.
- **A proved library** has tests or laws beyond its proofs.
- **A proof ledger:** a top-level library crate has `PROOFS.md`, one row per claim it makes, with
  its status and what it rests on (#369). `tools/typescript/src/proof_ledger.ts` checks it, and `tools/typescript/src/crate_docs.ts`
  checks that it exists. A `checked:` status names a test function or a difftest operation first, and a check
  by hand only after it (spill 049). The README's **How it is checked** tells the story, and the ledger lists the
  claims.
- **Size:** under `tools/typescript/src/crate_size.ts`'s budget, or with an issue to split it (#143).
- **Published:** a library is a member of `maston-workspace.toml`, or is under its `[unpublished]` with a reason
  ([PACKAGING.md](PACKAGING.md)). A test checks it.
- **Listed:** a library has a row in its group's README (`crates/GROUP/README.md`, which
  `crate_docs.ts` checks), and a lemma library one in its crate's row; a tool, in
  [tools/README.md](../tools/README.md). A crate's test package (`<crate>/tests`, split out so that its proofs
  don't re-prove the library) is listed by that crate's README, not by the group table.

## No roll-up docs

What a crate offers is said once, in its README, and found through the crate index:
[crates/README.md](../crates/README.md), then the group's README, then the crate's (the maintainer,
2026-12-30). A page outside the crates (SPEC.md, a design page, README.md's documentation index, a
process doc) doesn't restate it: no table of crates with their contents, no per-crate rows in an
architecture section, no design page that summarizes what one crate built. Such a page says what is
across crates or before them (the pipeline, a decision, a survey of Julia) and points into the
index for the rest. When a crate's description is hard to find, improve the index (its group's row,
the crate's lead), not a roll-up. A folder of tests or tools is indexed the same way, by its own
README ([tests/README.md](../tests/README.md), [tools/README.md](../tools/README.md)).

The staleness review (META_CYCLE) treats a roll-up that restates crate docs as a finding: shrink it
to a pointer.

## The foundation standard

A foundation library, one that other crates stand on, meets this on top of the baseline. Agents are the main
readers, so the docs let them drill down: [crates/README.md](../crates/README.md), then its group's
README, then the library's README, then a module, then an item.

- **A library's README:**
  - a summary paragraph, with "use it when" and "not for";
  - a module map, one line per module;
  - quick examples;
  - how the library is tested;
  - "Pitfalls", which records misuse that has happened.
- **A module** starts with a header: one summary line, then its semantics.
- **An item:**
  - a one-line summary;
  - its semantics: what it promises, its contract in words, and its edge cases;
  - an example where use isn't obvious.
- **AnTT lemma libraries** follow the same shape: one file per concept (lists, arithmetic, bits, digits, limbs), a one-line comment per lemma, and documented rule sets.
- **Grouping is by meaning,** not by history or by the first user.
- **Testing:** a foundation library has tests of its own beyond its proofs, and mutation runs with tests (#117) with no unexplained survivors.
- **Findability and misuse are defects.** A utility that existed but wasn't found when it was needed, or one that was misused and needed several rewrites, gets an issue labelled `findability`. The fix goes into the docs, a group's README or the grouping, so that it doesn't happen again.
