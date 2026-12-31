# Quick fix 13: move `lower-refines` into a `lemmas/` directory, so other crates can use it

*Issue draft, not filed. Checked 2026-12-23 against `4b500b9` and #795's body. Source: RFC 11, corrected by RFC 04's and RFC 11's reviews. Labels: `proof`, `area:lower`, `findability`.*

## Problem

`lower-refines` is at `crates/verne/lower/proofs/Refine.antt:5214`. Only a crate's `lemmas/` are
importable by other crates (`AGENTS.md`, Layout), and `crates/verne/lower/lemmas/` holds only `RunAt.antt`.
So a later crate (the CLI's claims, a program logic over `reval`, a second backend) can't state anything
through lowering's semantic theorem without re-proving it.

A re-export from `lower/lemmas/` can't fix this. `lemmas/` are checked with the specs (Rattle reads them
as `specs/Lemmas/`, `rattle/bazel/proofs.bzl:186-190`), and `proofs/` depend on the specs, so a `lemmas/`
file can't import a `proofs/` module; none in the repository does. The proof has to move:
`Refine.antt` (5,254 lines), and what it imports from `proofs/` (`Refine.antt:50-51`): `RevalLen.antt`
(413 lines) and `init-other` (`crates/verne/lower/proofs/Reval.antt:450`). `Front.antt` then imports
`lower-refines`, `Refines` and `Supp` from the new place (`Front.antt:18-19`).

## Fix

Move the theorem and what it needs into a `lemmas/` directory, together with #795's split of `lower`.
#795's seam puts `reval` with `Refine` and `Front` in a crate of their own, `lower_reference`; the
theorem belongs in that crate's `lemmas/`. `lower` is already twice its line budget (20,075 lines, #795),
so moving the proof within `lower` first would mean moving it twice. Once the theorem is importable, a
fact proved about `reval` transfers to `eval_ir` with one `subst`, as RFC 11's demonstrator shows.

## Done when

Another crate can import `lower-refines`, and `bun tools/typescript/src/lemmas.ts --name lower-refines`
finds it (`lemmas.py` was retired in #1436).
