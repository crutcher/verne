# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/float.jl:1169-1174
function float(A::AbstractArray{T}) where T
    if !isconcretetype(T)
        error("`float` not defined on abstractly-typed arrays; please convert to a more specific type")
    end
    convert(AbstractArray{typeof(float(zero(T)))}, A)
end

#@ base/float.jl:1176-1176
float(r::StepRange) = float(r.start):float(r.step):float(last(r))

#@ base/float.jl:1177-1177
float(r::UnitRange) = float(r.start):float(last(r))

#@ base/float.jl:1178-1179
float(r::StepRangeLen{T}) where {T} =
    StepRangeLen{typeof(float(T(r.ref)))}(float(r.ref), float(r.step), length(r), r.offset)

#@ base/float.jl:1180-1182
function float(r::LinRange)
    LinRange(float(r.start), float(r.stop), length(r))
end
