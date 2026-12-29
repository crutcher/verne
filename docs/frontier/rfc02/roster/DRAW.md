# Draw fixed before inspecting results

Use Julia 1.14.0-rc1, x86-64, and the guard at 4b7c7dfe5. Measure
signatures in the initial method table. Count each match once per query,
including less specific matches. Ask a second Julia process to scan by
tuple subtyping. Never choose a query using a match count, a winner,
a guard result or an index entry.

## One hundred observed dispatches

Take the sorted IDs of corrected images except C105. There must be
1,163. Divide into ten blocks at floor(i × 1163 / 10). In each block
start at its middle (zero based floor(length / 2)), proceeding forwards
and wrapping inside that block. Take ten distinct queries per block.
Skip failed exports and record them. Use fresh exports of the saved inputs
with the yardstick wrapper. Only the D group uses the documentation mode.

Use keys actually cached by the discovery interpreter's ordinary call
path, intersected with the program's trace. Take closed, concrete tuples
for named Base generic functions with types portable to a clean Julia.
Exclude program types, generated names and modules outside Base and Core.
Deduplicate across all blocks by printed tuple. Within a program sort by
the unsigned 64-bit FNV-1a of the UTF-8 printed tuple, then the tuple.
Exhaust each program or fill the block before moving on. Keep refusals
after selection. This draws clusters, not a uniform sample of calls.
It measures the discovery run, not every dispatch by a native compiler.

## One hundred Base probes

Cross the following ten functions with ten array types. Use the type
object for eltype, ndims, IndexStyle, IteratorSize and IteratorEltype.
Use instances for length, size, axes, firstindex and lastindex.

1. Vector{Int}
2. Vector{Bool}
3. Vector{Float64}
4. Matrix{Int}
5. Array{String,3}
6. BitVector
7. UnitRange{Int}
8. StepRange{Int,Int}
9. Base.OneTo{Int}
10. LinRange{Float64,Int}

In one shared image trace only the ten first-column calls. Name the other
types so the image can express the questions. Other calls may be reached
indirectly. Compare with a second export tracing the whole grid. Keep the
two counts separate. A method with no leaf is still missing if unheld.
Distinguish refusals from actual wrong answers.
