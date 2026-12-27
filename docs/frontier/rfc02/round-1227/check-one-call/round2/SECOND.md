The first two string guards hit one of 53 other sites. They were
written after inspecting their two tickets, before that measurement.
I have seen the counts and a few neighboring source lines. I have
not inspected the list of other arguments. Keep all 53. Try the
function in widen.jl on ticket 10, keeping ticket 14 as it was.
Expect more hits, especially on malformed text. Count only if the
optimized code itself checks on hits and misses. A single wrong
answer in either kind of Julia closure disqualifies it.

After finding that no extra hit crossed a file boundary, measure the
two final string guards on the actual nested calls of the other 15
safe tickets. Ignore the two training runs entirely. Count every entry
at statement 1 on the same 30,000-step tracer prefixes, even on error
paths. Keep multiplicity and record the emitting tickets. No editing
the guards or removing arguments. Only replayed argument snapshots
can be checked in isolation. No claim about replacing a live frame.
