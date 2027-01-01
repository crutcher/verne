# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/math.jl:1342-1352 made 1351 in Math
tanpi(::Missing) = missing

#@ base/math.jl:1354-1358 made 1355 in Math
atan(::Missing, ::Missing) = missing

#@ base/math.jl:1354-1358 made 1356 in Math
atan(::Number, ::Missing) = missing

#@ base/math.jl:1354-1358 made 1357 in Math
atan(::Missing, ::Number) = missing

#@ base/math.jl:1354-1358 made 1355 in Math
hypot(::Missing, ::Missing) = missing

#@ base/math.jl:1354-1358 made 1356 in Math
hypot(::Number, ::Missing) = missing

#@ base/math.jl:1354-1358 made 1357 in Math
hypot(::Missing, ::Number) = missing

#@ base/math.jl:1354-1358 made 1355 in Math
log(::Missing, ::Missing) = missing

#@ base/math.jl:1354-1358 made 1356 in Math
log(::Number, ::Missing) = missing

#@ base/math.jl:1354-1358 made 1357 in Math
log(::Missing, ::Number) = missing

#@ base/math.jl:1360-1360
exp2(x::AbstractFloat) = 2^x

#@ base/math.jl:1361-1361
exp10(x::AbstractFloat) = 10^x

#@ base/math.jl:1362-1362
fourthroot(::Missing) = missing
