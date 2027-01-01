# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/float.jl:1048-1048
floatmin() = floatmin(Float64)

#@ base/float.jl:1049-1049
floatmax() = floatmax(Float64)

#@ base/float.jl:1050-1050
floatmin(::Type{Union{}}, slurp...) = throw(MethodError(floatmin, (Union{}, slurp...)))

#@ base/float.jl:1051-1051
floatmax(::Type{Union{}}, slurp...) = throw(MethodError(floatmax, (Union{}, slurp...)))

#@ base/float.jl:1134-1134
bswap(x::IEEEFloat) = bswap_int(x)

#@ base/float.jl:1137-1137
uinttype(::Type{Float64}) = UInt64

#@ base/float.jl:1138-1138
uinttype(::Type{Float32}) = UInt32

#@ base/float.jl:1139-1139
uinttype(::Type{Float16}) = UInt16

#@ base/float.jl:1140-1140
inttype(::Type{Float64}) = Int64

#@ base/float.jl:1141-1141
inttype(::Type{Float32}) = Int32

#@ base/float.jl:1142-1142
inttype(::Type{Float16}) = Int16

#@ base/float.jl:1144-1144
floattype(::Type{UInt64}) = Float64

#@ base/float.jl:1145-1145
floattype(::Type{UInt32}) = Float32

#@ base/float.jl:1146-1146
floattype(::Type{UInt16}) = Float16

#@ base/float.jl:1147-1147
floattype(::Type{Int64}) = Float64

#@ base/float.jl:1148-1148
floattype(::Type{Int32}) = Float32

#@ base/float.jl:1149-1149
floattype(::Type{Int16}) = Float16

#@ base/float.jl:1176-1176
float(r::StepRange) = float(r.start):float(r.step):float(last(r))

#@ base/float.jl:1177-1177
float(r::UnitRange) = float(r.start):float(last(r))

#@ base/float.jl:1180-1182
function float(r::LinRange)
    LinRange(float(r.start), float(r.stop), length(r))
end
