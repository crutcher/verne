# Moving to another Julia: the bump playbook

How Verne changes its reference Julia (`tools/reference_julia`): from 1.14.0-rc1 to 1.14.0-rc2 (the
maintainer's decision of 2026-12-27, on #3099), to 1.14.0 when it is out (that of 2026-12-20, on #366),
and later to 1.15. One Julia is followed at a time, and no proof carries a version parameter
([fidelity.md](design/fidelity.md#version-as-data);
[ADR 0008](../adr/0008-fidelity-contract/README.md), decision 5).

#366, the move from 1.13.5 to 1.14, rewrote four layers at once and held up M5. This page is the
order that avoids it. The [ledger](julia-versions.md) is where each difference is written down, and
`tools/shell/drift.sh` is what finds them.

## Before the bump: weekly

The drift run against the nightly is weekly ([META_CYCLE.md](META_CYCLE.md#periodic-and-background-work)).
Each new line it lists is triaged into the ledger then, while the upstream change is fresh. At the
bump, most rows are already there.

## The bump, in order

1. **Install the new Julia beside the reference,** with juliaup, by its exact channel
   (`juliaup add 1.14.0`). A floating channel such as `1.14` is not a reference.
2. **Run drift against it:** `tools/shell/drift.sh +1.14.0`. It lists every expectation that
   differs, the difftests' regressions that differ, whether the reduction proviso holds, and whether
   the build-id table's module set changed.
3. **Triage each line into the ledger** (`docs/julia-versions.md`), in a section for the pair of
   versions: what differs, the upstream change, the Verne files it touches, and a class. A **harness**
   line (`tests/conformance/tools/` reads JuliaSyntax's internals) is fixed first, and drift is run
   again, since a broken tool hides what is behind it. An **upstream bug** gets its issue, labelled
   `upstream-julia`, and a row on #245.
4. **Renew everything that a tool makes, in one command:** `bun tools/typescript/src/renew.ts --julia PATH`,
   where PATH is the new `julia`. It writes the pin (`tools/reference_julia`), moves each block of the small
   prelude to the lines where its text stands in the new Base, and runs every generator in its order under the new
   Julia, recording the new keys (#4424; `renew.ts --list` shows them). It ends with what it can't do, which is a
   person's. Read these, in this order:
   - each line `gone`: a block of the prelude whose text the new Base doesn't have. Read the new definition, and
     take it or keep the block out; `prelude.ts --check`, which the command runs last, fails until each is settled.
     No block may differ from the lines it cites, but for the two kinds whose pin says so: `expanded` and `made L`
     hold what those lines make, and the check runs them in Julia instead;
   - the diff of `crates/verne/lower/prelude/files.jl`: what now goes in of Base's whole files, and what no longer
     does. A statement that left took its methods with it;
   - the diffs of the tables, where a name or method that went away may be one that a spec names.

   Commit first, so that the diffs are against a known state. Tried both ways between rc1 and rc2 on 2027-01-01: no
   block was gone, three pins of the small prelude moved by a line, and every table was made again. It took about
   20 minutes each way, and back at rc2 every file was as it had been.

   The tables among them that most often change:
   - the builtins table (`tools/julia/builtin_types.jl`);
   - the build-id table (`tools/julia/build_ids.jl`; it retires at 1.15, whose type hashes no longer
     read it, JuliaLang/julia#65077);
   - Base's names and methods (`base_names.jl`, `base_methods.jl`);
   - the Unicode tables;
   - and RFC 06's version rows, once they are generated.
5. **Rerun the bump-time checks:**
   - the reduction proviso (`tools/julia/reduction_proviso.jl`); drift runs it too;
   - the fusion maps (#1541), once they exist;
   - the build-id table, as in step 4.
6. **Change the specs, one branch per layer, bottom-up:** `lexer`, `parser`, `syntax`, `ast`, `lower`,
   `types`, `eval`, `cli`, each a layer of one stack, each with its proofs passing. A layer cites the
   ledger rows it follows. Upstream changes to `<:` are part of the bump (RFC 05), in `types`' layer.
7. **Flip the pin, in one layer at the top:**
   - `tools/reference_julia`, and what step 4's command wrote with it;
   - `@julia_src` and the external stdlib packages in `MODULE.bazel` (commit, `strip_prefix`, sha256;
     bazel/julia/README.md);
   - the reference profile (`tests/conformance/profiles/rc2.toml`, #1536), which its check holds equal to
     the pin; `tools/julia/build_ids.jl` writes the profile's name into its table;
   - the values that follow the build ids: two new runs of `tools/julia/typehash_probe.jl` in
     `tests/typehash/`, and the hashes that the tests of `types`, its driver and `base`'s `objectid` pin,
     taken from the new Julia;
   - `tests/conformance/regenerate.sh`, run under the new reference, which rewrites the expectations;
   - Julia's own tests (`tests/conformance/julia_tests/`): the commit in `files.txt`, then `passing.txt`,
     made anew. Its ids name lines of Julia's test files, which move, and each hash covers its program's
     first line, which names the version. Compare the programs of the old commit under the new Julia
     first, so that a program that leaves the set does so for a known reason;
   - SPEC.md, fidelity.md and the READMEs that name the version (`git grep` the old one);
   - `juliaup override set VERSION` in each checkout.

   Then run the full presubmit. The inventory's export (`docs/design/inventory-coverage.json`) isn't a
   presubmit artifact: when the batch lands, `merge_queue.ts land` sees the pin changed and starts
   `tools/typescript/src/inventory_refresh.ts`, which measures it again and opens a PR (#3292). Its pages'
   prose (`docs/design/base-inventory.md`, `stdlib-inventory.md`) is then redone from the tables it
   writes; until that lands the console shows the old export as stale.
8. **Update the version tags.** A spec definition whose behaviour is specific to a version says so in
   its comment, `julia>=1.14`, with the reason (`bun tools/typescript/src/version_tags.ts` lists them,
   and fails on a malformed tag or one newer than the reference). Each definition the bump changed
   gets the new version's tag, with the ledger row it follows, in place of its old one: the old tag is
   superseded, and goes. A definition the bump left as it was keeps its tag.

## What a bump refuses

Verne implements one syntax edition and refuses another. A program written for a syntax the reference
does not have is refused, as `tests/conformance/unsupported/` holds, not run as some other version
would run it.
