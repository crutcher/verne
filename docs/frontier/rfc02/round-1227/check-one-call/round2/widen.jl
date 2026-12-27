# Drop the sampled length and byte. Keep first-position iteration.
# Below 0xc0 both ASCII and stray continuation bytes consume one byte.
function lead(s::String, i::Int)
    i == 1 || return nothing
    sizeof(s) == 0 && return nothing
    b = GC.@preserve s unsafe_load((@noinline pointer(s)))
    0xc0 <= b && return nothing
    return (reinterpret(Char, UInt32(b) << 24), 2)
end
