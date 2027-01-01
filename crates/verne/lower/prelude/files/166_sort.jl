# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/sort.jl:2585-2594 signature
function _sort!(v::AbstractVector, a::Algorithm, o::Ordering, kw)
    Core._unheld_body()
end
