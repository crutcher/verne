# Architectural decision records

Each decision that shapes how Verne is built has a folder here, named with its number and a short
name. The folder's `README.md` is the decision: its context, what was decided and what follows from
it. A decision that is applied case by case has a file for each case beside it, named with its own
number, which says what the case was and how the decision applies.

A decision is changed by a new one that replaces it, and never by editing the old one. Cases are
added as they come, and a case file may update its own status; only a decision's text is frozen.

The decision is distinct from the machinery that enforces it. Where a decision names a tool or a library
(a check in presubmit, a crate, a script), the reference is kept current as the machinery moves or is
ported: that is upkeep, not a change of the decision. `tools/typescript/src/adr_refs.ts`, in presubmit,
checks that every path an ADR names exists.

| Number | Decision | Status |
|---|---|---|
| [0001](0001-fix-proven-julia-bugs/README.md) | Verne may fix a proven bug in Julia instead of copying it | Accepted; condition 5 added 2026-12-30 (#3976) |
| [0002](0002-prove-to-a-proxy-at-the-boundary/README.md) | Prove to a proxy at every boundary with the outside world; one thin host per real system | Accepted |
| [0003](0003-build-our-own-surface/README.md) | Where Rattle's surface is thin, build our own clean library over its machinery | Accepted |
| [0004](0004-strongest-marks/README.md) | Our own code carries the strongest marks it can prove | Accepted |
| [0005](0005-test-environments/README.md) | Tests run in named environments, and climb toward proof | Accepted |
| [0006](0006-rattle-policy/README.md) | Rattle is read-only for now; its gaps are filed as ready-to-file reports | Accepted |
| [0007](0007-fp-alignment-scope/README.md) | Specs align with standard functional-programming structures, locally | Accepted |
| [0008](0008-fidelity-contract/README.md) | Verne refines one reference Julia profile, and every observable has a class: the fidelity contract | Accepted |
| [0009](0009-foreign-surface/README.md) | The foreign surface: a ledger of what Verne takes from outside Rattle, Julia's `Char`, and one Unicode crate | Accepted |
| [0010](0010-foreign-call-environment/README.md) | Foreign calls resolve through eval's environment binding, each bound entry under a formal contract | Accepted; amended by its cases 0001–0008 |
| [0011](0011-plain-tree-evaluators/README.md) | The tree evaluators (eval's and lowering's `reval`) are plain reference implementations, and never optimize | Accepted; its last consequence amended 2026-12-31 (#3852) |
| [0012](0012-external-specs-modeled-directly/README.md) | An external standard is modeled from the standard; Julia's library and its bindings are implementations of it that may diverge | Accepted |
| [0013](0013-phase-names/README.md) | The pipeline's phases have identifier names, `{AgentNoun}Phase`, and a pass is named for its phase (`{Thing}{AgentNoun}Pass`); "compile" is kept for code generation | Accepted |
