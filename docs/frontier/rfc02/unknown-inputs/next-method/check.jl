# Compare raw result bits and thrown indices on small and boundary inputs.
# These comparisons exercise the executable. The proof covers run itself.
const sample = Dict(
    "Int" => Int64[0, 1, -1, 2, -2, typemin(Int), typemax(Int), 1024, -1024, -1075],
    "UInt64" => UInt64[0, 1, 2, 63, 64, typemax(UInt64)],
    "Vector{Int}" => [Int[], [1], [-1, 0], [typemax(Int), typemin(Int), 1]],
    "Bool" => [false, true],
    "Char" => reinterpret.(Char, UInt32[0, 0x41000000, 0x41000001, 0x61000000, 0xffffffff, 0x30000000, 0xff000000, 0x80000000, 0x39000000, 0x3a000000]))
word(x::Union{Int64, Float64}) = reinterpret(UInt64, x)
word(x::Char) = UInt64(reinterpret(UInt32, x))
word(x::Union{UInt64, Bool}) = UInt64(x)
function check(binary, name, types)
    f = getglobal(Base, Symbol(name))
    n = 0
    reader = "Vector{Int}" in split(types, ',')
    for xs in Iterators.product((sample[t] for t in split(types, ','))...)
        args = [string(word(x)) for x in xs if !(x isa Vector)]
        if reader
            append!(args, string.(word.(only(filter(x -> x isa Vector, xs)))))
        end
        fields = split(read(`$binary $args`, String))
        length(fields) == (reader ? 3 : 2) && parse(UInt64, fields[2]) > 0 || error("no charged return")
        val, thrown = try
            word(f(xs...)), false
        catch e
            e isa BoundsError && reader || rethrow()
            word(e.i isa Tuple ? only(e.i) : e.i), true
        end
        parse(UInt64, fields[1]) == val || error("different result at ", xs)
        reader && fields[3] != (thrown ? "1" : "0") && error("different exit at ", xs)
        n += 1
    end
    println(n, " answers agree")
end
check(ARGS...)
