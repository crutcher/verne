@assert VERSION in (v"1.14.0-rc1",v"1.14.0-rc2")
println(VERSION)

# One constructor can be taken many times without checking this combination.
L = Tuple{A,Union{Int64,A}} where A>:Int64
R = Tuple{A,A} where A
@assert !(L <: R) && (1.0,1) isa L && !((1.0,1) isa R)

# Keep types separate. Read the sum as a byte. The limit in the
# reference interpreter for a single power applies after splitting.
primitive type Narrow 8192 end
primitive type Wide 8200 end
function lowbyte(T)
    a = Core.Intrinsics.zext_int(T, 0x01)
    Core.Intrinsics.trunc_int(UInt8, Core.Intrinsics.add_int(a,a))
end
for T in (Narrow,Wide)
    width = Core.bitsizeof(T)
    @assert (width, sizeof(T)*8) == (T === Narrow ? (8192,8192) : (8200,8320))
    @assert lowbyte(T) == 2
    println("width ",width,", storage bits ",sizeof(T)*8,", byte 2, larger exponent ",cld(width,2),", within 4096 ", cld(width,2) <= 4096)
end
