# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/mathconstants.jl:141-141
Base.literal_pow(::typeof(^), ::Irrational{:ℯ}, ::Val{p}) where {p} = exp(p)

#@ base/mathconstants.jl:143-143
Base.log(::Irrational{:ℯ}) = 1 # use 1 to correctly promote expressions like log(x)/log(ℯ)

#@ base/mathconstants.jl:144-144
Base.log(::Irrational{:ℯ}, x::Number) = log(x)

#@ base/mathconstants.jl:146-146
Base.sin(::Irrational{:π}) = 0.0

#@ base/mathconstants.jl:147-147
Base.cos(::Irrational{:π}) = -1.0

#@ base/mathconstants.jl:148-148
Base.sincos(::Irrational{:π}) = (0.0, -1.0)

#@ base/mathconstants.jl:149-149
Base.tan(::Irrational{:π}) = 0.0

#@ base/mathconstants.jl:150-150
Base.cot(::Irrational{:π}) = -1/0
