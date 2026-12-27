# Short controls. The exporter loads these together into a fresh image.
t001() = typemax(Int128) * Int128(2)
t002() = typemax(Int128) *% Int128(2)
function t003()
    try
        typemax(Int) + 1
    catch
    end
    return 42
end
t004() = hash(10)
t005() = Int8(-1) + UInt8(1)
t006() = Int8(-1) + UInt8(0)
t007() = sum(Int8[100, 28])
t008() = reduce(+, Int8[100, 28])
