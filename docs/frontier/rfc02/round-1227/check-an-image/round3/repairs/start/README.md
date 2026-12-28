# Stop an export as soon as its starting state changes

Run `nice -n 19 bash docs/frontier/rfc02/round-1227/check-an-image/round3/repairs/start/run.sh` at the
worktree root. The test applies `start.patch` to a private working
copy under `EVAL_WORK`.

Before the run I expect a clean Julia call to answer true in
`docs/frontier/rfc02/round-1227/check-an-image/cases/state.jl`, `edge.jl` and `lamp.jl`. The first two
should export false. The lamp in the third program should change
twice and hide the change between runs. I expect the repair to stop
before the first native call on any of those changed roots, including
a single export and a mixed batch. A skipped check on a cycle, a
change to a pure answer or any remaining image for the changed batch
would rule it out.

The first two tests compare a typed record with another of the same
shape and a link with integer 2. They use the existing programs. The
lamp is the single-call spelling of the flip in `docs/frontier/rfc02/round-1227/check-an-image/cases/world.jl`.
The mixed batch has a pure neighbour on each side of a flip inside a
module. Run with `--setup` separately to exercise the existing 24 setup
checks against the patched source.

`starting_state` takes one snapshot before discovery. A record has a
type and fields. A link has an index and the original object, compared by
identity within one process. The graph visits each mutable object once.
`checked_run` compares against that snapshot in a `finally` block after
each toy and in-process native run. A changed root aborts the whole plain
batch before another call can use it. The single-entry setup path keeps
its existing exclusion protocol. An ordinary disagreement between the
toy and Julia excludes the call before settling can erase the evidence.
Use an empty destination and honour the exit status. Refusal does not
remove old output from an earlier run.

The guard watches initially defined writable globals of Main and the
program modules. With setup it also checks loaded packages. This is
conservative refusal. Repeated calls still share a process. No claim
about Base caches, compiled literals, newly bound names, binder identity,
external effects or hidden runtime state. The snapshot is unsuitable as
a portable certificate. The object identities only work in one process.
