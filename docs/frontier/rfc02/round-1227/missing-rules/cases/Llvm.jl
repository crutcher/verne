# Check every lane, including the low bits thrown away by conversion.
# Compare bit patterns as decimal integers, even when the result encodes a Float64.
using Random
const XS = Random.XoshiroSimd
lanes(xs) = map(x -> VecElement(UInt64(x)), xs)
const Z = lanes(ntuple(i -> 0, 8))
const O = lanes(ntuple(i -> 1, 8))
const M = lanes(ntuple(i -> typemax(UInt64), 8))
const A = lanes((0, 1, 2047, 2048, 2049, 0x8000000000000000, 0x8000000000000800, typemax(UInt64)))
const B = lanes((0x5555555555555555, 0xaaaaaaaaaaaaaaaa, 0x0000ffffffffffff,
    0x0123456789abcdef, 0xfedcba9876543210, 0x4000000000000000, 0x7fffffffffffffff, 3))
const C = lanes((0, 1, 2, 3))
function output(xs)
    for x in xs
        println(x.value)
    end
end

t001() = output(XS._plus(O, M))
t002() = output(XS._plus(A, B))
t003() = output(XS._plus(A, A))
t004() = output(XS._xor(B, B))
t005() = output(XS._xor(M, A))
t006() = output(XS._xor(A, B))
t007() = output(XS._shl17(M))
t008() = output(XS._shl17(A))
t009() = output(XS._shl17(B))
t010() = output(XS._bits2float(A, Float64))
t011() = output(XS._bits2float(B, Float64))
t012() = output(XS._bits2float(Z, Float64))
t013() = output(XS._bits2float(M, Float64))
t014() = output(XS._rotl45(A))
t015() = output(XS._rotl23(B))
t016() = output(XS._rotl23(XS._rotl45(A)))
t017() = output(XS._bits2float(XS._plus(XS._rotl23(XS._plus(A, B)), A), Float64))

# Valid calls outside the four strings or the vector type.
t018() = output(XS._and(B, A))
t019() = output(XS._plus(C, C))
t020() = output(XS._bits2float(B, Float32))
