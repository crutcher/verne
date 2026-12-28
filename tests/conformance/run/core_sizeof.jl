# `Core.sizeof` (#3152): rc1's `jl_f_sizeof` for the types Verne lays out. A primitive type's size, a
# singleton's 0, a `String`'s or a `Symbol`'s bytes, and a value's type's size; `Sys.WORD_SIZE` is
# `Core.sizeof(Int) * 8`, from rc1's sysinfo.jl in the small prelude. rc1's errors for a type with no
# definite size: an abstract one's, `Any`'s, `Union{}`'s and `Type{T}`'s.
println(Core.sizeof(Int), " ", Core.sizeof(Int8), " ", Core.sizeof(UInt16), " ", Core.sizeof(Int32), " ", Core.sizeof(Int128))
println(Core.sizeof(Float64), " ", Core.sizeof(Bool), " ", Core.sizeof(Char), " ", Core.sizeof(Nothing), " ", Core.sizeof(UInt))
println(Core.sizeof(1), " ", Core.sizeof(1.5), " ", Core.sizeof(true), " ", Core.sizeof('a'), " ", Core.sizeof(nothing))
println(Core.sizeof(0x01), " ", Core.sizeof(Int16(3)), " ", Core.sizeof(UInt128(1)))
println(Core.sizeof("abc"), " ", Core.sizeof(""), " ", Core.sizeof("αβ"), " ", Core.sizeof(:abcd))
f(x) = x
println(Core.sizeof(f), " ", Core.sizeof(typeof(f)))
println(Sys.WORD_SIZE, " ", typeof(Sys.WORD_SIZE))
abstract type Shape end
for T in (Integer, Real, Any, Union{}, Type{Int}, Shape)
    try
        Core.sizeof(T)
    catch e
        println(typeof(e), ": ", e.msg)
    end
end
try
    Core.sizeof()
catch e
    println(typeof(e), ": ", e.msg)
end
