# World-specific dispatch checks for five conformance programs

From the worktree root run `nice -n 19 bash docs/frontier/rfc02/round-1227/check-an-image/round2/run.sh --no-cache`.
Omit the flag for a warm check. Use the rc1 and AnTT paths in
`docs/frontier/rfc02/round-1227/check-an-image/env.sh`, an existing scratch directory in `EVAL_WORK`, the Rattle
tree at `RATTLE` and the corrected archive at `YARD`. The latter two have
defaults in `prepare.sh`. Only use trusted Julia input and local archives.

The script prints a scratch project path. The selected filenames and
archive identifiers are in `selected`. For each identifier the TSV file
lists each distinct query in order of first use, with its world, method
event and static arguments. Read the ticket numbers in the `.order` file
to reconstruct the full sequence. Events are numbered from zero, tickets
from one. The prefix is the number of visible events. Julia world numbers
are local to one reader process. Printed type names are for people.
Only structural terms are used by the guard.

The reader first lowers the source again and evaluates each top-level
statement in a fresh process. It matches thunk entries to this lowering
and aligns declarations, constant definitions, constructor installations
and global creation with the live binding partitions and method worlds.
It checks the exact winners, static arguments and lowered executable bodies.
It emits limited permissions. Read the generated `Proof*.antt` files for
the claim on each image. Only use permissions regenerated in this run.
A successful unguarded trace alone cannot establish coverage.

Scope is intentionally narrow. Only these single-threaded struct scripts,
the trusted prelude and the definition's primitive semantics are in scope.
No support for replacing a method, generators, overlays or a mutable
starting heap. Compiler metadata and foreign ABI details omitted by the
project's reader remain outside the comparison.

The checked-in `calls.tsv` groups the display strings for comparison.
For instance, `4@233x2,38@235x1` in column C039 means two entries on
ticket 4 with 233 visible events and one on ticket 38 at prefix 235.
A dash means no entry. The command regenerates the file and checks it.
It also compares the numeric lists for C136 and C137 byte for byte.
The same numbers in different scripts can stand for different types.

There are two extra experiments after each run. They do not add tickets.
For every constructor, ask the final table about a tuple on both sides
of the method's installation. For each new type, ask whether Main defines
its name at the declaration and publication prefixes, after execution.
The latter intentionally exposes a difference described in
`docs/frontier/rfc02/names/DEPARTURES.md` row 1. The proofs use the
actual builtin row. The current task argument of `perform` is unused
by that read. The branch is scoped to ordinary dispatch. Historical
global reads, including these probes, have no dispatch certificate.

`Order.antt` checks the positions of the top-level thunks as well as the
dispatch order on the guarded trace. Its lists run backwards. Zero marks a
thunk, which does not appear in the chronological `.order` file. The Julia
reader compares each thunk's code, slots, home, arity and world. The
wrapper calls conversion methods before entering a thunk. All counts
before statement two include that work.
