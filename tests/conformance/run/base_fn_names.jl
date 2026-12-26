# The names of functions Base's own source defines, printed (#2065): the small prelude runs in Base
# (module 1), so a function it defines prints by its bare name as rc1's does, an export (`isnothing`) and
# Base's own helpers (`Base.tail`, `Base._findfirst_loop`) alike, never qualified as Main's.
println(isnothing)
println(Base.tail)
println(Base._findfirst_loop)
println(Base.argtail)
println(findfirst)
println(typeof(isnothing))
println(Base.indexed_iterate)
println(string(isnothing, "/", Base.tail))
