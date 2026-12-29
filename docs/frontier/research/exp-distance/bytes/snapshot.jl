# Read the selected specialization, without asking for a disassembly.
# Each position below counts bytes back from the first instruction.
@assert VERSION in (v"1.14.0-rc1", v"1.14.0-rc2") && Sys.ARCH == :x86_64 && Sys.islinux()
@assert rounding(Float64) == RoundNearest && !get_zero_subnormals()
@noinline call_exp(x::Float64) = Base.exp(x)
@assert call_exp(0x1p-53) === nextfloat(1.0)
mi = Base.specialize_method(which(exp, (Float64,)), Tuple{typeof(exp),Float64}, Core.svec())
ci = mi.cache
@assert ci.def === mi && ci.owner === nothing && !isdefined(ci, :next)
@assert ci.min_world <= Base.get_world_counter() <= ci.max_world
entry = Int(ci.specptr)
@assert entry > 0 && entry % 16 == 0
image = unsafe_string(Base.JLOptions().image_file)
function read_at(back, n, perm="r--p")
    addr = entry - back
    for line in eachline("/proc/self/maps")
        endswith(line, " " * image) || continue
        span, access = split(line)
        lo, hi = parse.(Int, split(span, "-"); base=16)
        if access == perm && lo <= addr <= hi - n
            return copy(unsafe_wrap(Vector{UInt8}, Ptr{UInt8}(addr), n))
        end
    end
    error("Outside the expected system image mapping")
end
n, table, lits = if VERSION == v"1.14.0-rc1"
    352, 54309904, [54264152,54264848,54264944,54263720,54265936,54266008,54265664,54266568,
                     54266128,54272272,54272264,54264032,54266256,54265920,54265928,54265408]
elseif ARGS[1] == "host"
    320, 31520912, [31498424,31499120,31499224,31500168,31497992,31500264,31499920,31500824,
                     31500384,31506576,31506568,31498272,31500512,31500160,31500216,31499672]
else
    352, 31205024, [31182536,31183232,31183336,31182104,31184280,31184376,31184032,31184936,
                     31184496,31190688,31190680,31182384,31184624,31184272,31184328,31183784]
end
words = reinterpret(UInt64, read_at(table, 256*8))
@assert collect(Base.Math.J_TABLE) == words
hex(x) = "0x" * string(x; base=16, pad=16)
@assert endswith(join(split(read("src/Words.antt", String))), "words=[" * join(hex.(words), ",") * "]")
println("$(ARGS[1]) = ($n, 0x", bytes2hex(read_at(0, n, "r-xp")), ", $table, [")
println(join(["    ($d, 0x$(bytes2hex(reverse(read_at(d,8)))))" for d in lits], ",\n"), " ])")

# Reuse the Float64 exp inputs from Julia's own accuracy test.
file = joinpath(Sys.BINDIR, "..", "share", "julia", "test", "math.jl")
X = Base.include_string(Main, "let T=Float64, invfunc=log\n" * join(readlines(file)[430:436], "\n") * "\nend")
open(ARGS[2], "w") do io
    for x in X
        y = call_exp(x)
        ref = exp(widen(x))
        @assert isfinite(eps(Float64(ref)))
        @assert abs(y-ref) <= 1.2*eps(Float64(ref))
        write(io, x, y)
    end
end
