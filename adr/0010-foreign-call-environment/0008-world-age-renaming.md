# 0010/0008: World ages are kept up to a strictly increasing renaming

- **Status:** Decided by the maintainer on #2868 and #3538 (2026-12-29). Recorded here. The law is a
  proof obligation (`eval.world-age-renaming`), proved for eval's machine: its run commutes with the
  renaming through a binding blind to it (`eval.world-age-renaming-machine`; no builtin on values gives
  a version, `call_full-unv`), and a program's run and its renamed copy's are `Alike` under the
  order-only binding (`ranked-alike`, #3540 B4). The tree evaluators are open until they run under any
  binding (#3844).
- **Amends:** case 0001's "World age is the binding store's version", and case 0005, whose renaming
  gains versions beside handles.

- **What is kept is where the version advances and in what order, not by how much.** Two histories are
  equivalent when a strictly increasing map takes one's versions onto the other's: an order-isomorphism
  of their version sequences. This is the version analogue of case 0005's renaming of handles (#2881's
  `Renaming`). Which definitions a call sees, and which partition a read finds, depends only on the
  order, so no step of eval can tell two such histories apart.
- **The raw number is an answer from the environment binding.** Julia shows it only through
  `get_world_counter` and `tls_world_age`, and both are `ccall`s (`jl_get_world_counter`), so under
  ADR 0010 they are foreign requests (#2473). A binding may answer with rc2's numbers, and nothing
  else in Verne depends on them.
- **#2876's counts stay, as one valid numbering.** Nothing is reworked. #3538's part (d), a top-level
  assignment declaring its global before the right side, stays, since it is a difference of place and
  order; its parametric-struct count (2 against rc2's 4) is dropped.
- **Conformance compares world numbers only up to the renaming.** A program prints the relations
  between versions (`w1 < w2`, `w1 == w2`) or deltas the tool normalizes, never raw counts. The same
  holds for messages that print a world number.
- **There is no per-construct count audit.** A new definition form must advance the version at the
  places rc2 does, in the same order, and needn't match rc2's count.
