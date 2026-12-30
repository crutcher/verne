# Conformance profiles

A profile is one Julia the conformance expectations can be written for: a binary, a platform and a
command line ([ADR 0008](../../../adr/0008-fidelity-contract/README.md);
[fidelity.md](../../../docs/design/fidelity.md), "Conformance profiles"; #1536). Each is a file here,
`NAME.toml`, read by `tools/typescript/src/profiles.ts`.

| Profile | What it is |
|---|---|
| [`rc2`](rc2.toml) | **The reference.** The official Julia 1.14.0-rc2 for Linux x86-64, at `-O1`, with FMA. Every expectation without a tag is written for it |
| [`arm64`](arm64.toml) | A name held for later. It has no binary, so the harness refuses to run it |

`patched` (a 1.14 with Verne's upstream fixes) gets a file when one patched binary is archived with its
build-id table.

## Where a profile's expectations are

An expectation belongs to the reference unless its name says otherwise. Where another profile's Julia
writes something else, its expectation sits beside the reference's, tagged with the profile's name:

```
run/pow.out             the reference's
run/pow.out@patched     the patched profile's, only because it differs
```

A profile reads its own file if there is one, and the reference's if not
(`profiles.ts expectation --profile P FILE`). So a profile costs files only where it differs. A
version-tagged expectation (`X.out@1.15`) is the same thing: a profile named for the version.

## Adding a profile

1. **Archive the binary.** A profile names one binary, by its version and the commit it was built from
   (`julia -e 'print(VERSION, " ", Base.GIT_VERSION_INFO.commit)'`), and a URL where a copy is kept.
2. **Write `NAME.toml`,** after [`rc2.toml`](rc2.toml): `name` (the file's; lower-case letters, digits,
   `.`, `_`, `-`), `[binary]`, `[platform]`, `[command]`, and `[build_ids]` once its table of the system
   image's module build ids is generated (`tools/julia/build_ids.jl`; the type-hash rule reads it,
   #1610). Leave `[binary]` out to hold a name with nothing to run. Only the reference has
   `reference = true`.
3. **Point the harness at the binary:** `VERNE_JULIA_NAME=/path/to/julia` (the name in capitals, other
   characters as `_`). `profiles.ts command NAME` prints the command, and refuses a binary whose version
   or commit isn't the profile's.
4. **Record its expectations:** `tests/conformance/regenerate.sh --profile NAME`. It runs the profile's
   Julia over the corpus and writes `X.out@NAME` only where the output differs from the reference's
   `X.out`; a tagged file that has come to equal the reference's is deleted, and the reference's own
   files are never touched. A `float` program that agrees with the reference by its relation gets no
   file. (`profiles.ts record` is the rule; `regenerate.sh` pipes each expectation through it.)
5. **Run `bun tools/typescript/src/profiles.ts check`.** Presubmit runs it: each tagged file names a
   profile here, sits beside its reference file, and differs from it.
6. **Say why each tagged file exists,** in the ledger of version differences,
   [docs/julia-versions.md](../../../docs/julia-versions.md) (#1542), and in the pull request.

`tools/reference_julia` and `tools/reference_julia_flags` stay the files the tools read for the
reference. `check` holds `rc2.toml`'s version and flags equal to them, so a version bump changes all
three together.
