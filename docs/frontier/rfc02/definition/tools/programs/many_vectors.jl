# The LLVM code that Random.XoshiroSimd runs, on vectors of eight UInt64: every element, and also the low bits that a conversion leaves out. Results
# are compared as the bits. t018 to t020 stop on purpose: `&`, which only arrays of Bool need, vectors of four, and Float32 aren't defined.
using Random
const XS = Random.XoshiroSimd
elements(xs) = map(x -> VecElement(UInt64(x)), xs)
const Z = elements(ntuple(i -> 0, 8))
const O = elements(ntuple(i -> 1, 8))
const M = elements(ntuple(i -> typemax(UInt64), 8))
const A = elements((0, 1, 2047, 2048, 2049, 0x8000000000000000, 0x8000000000000800, typemax(UInt64)))
const B = elements((0x5555555555555555, 0xaaaaaaaaaaaaaaaa, 0x0000ffffffffffff,
    0x0123456789abcdef, 0xfedcba9876543210, 0x4000000000000000, 0x7fffffffffffffff, 3))
const C = elements((0, 1, 2, 3))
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

# Julia runs these too.
t018() = output(XS._and(B, A))
t019() = output(XS._plus(C, C))
t020() = output(XS._bits2float(B, Float32))
