# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/reducedim.jl:1264-1264
argmin(A::AbstractArray; dims::D=:) where {D} = findmin(A; dims=dims)[2]

#@ base/reducedim.jl:1289-1289
argmax(A::AbstractArray; dims::D=:) where {D} = findmax(A; dims=dims)[2]
