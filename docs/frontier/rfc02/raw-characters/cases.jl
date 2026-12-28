# Compare the rule selected on ASCII-leading words with Julia's raw predicates.
@assert VERSION == v"1.14.0-rc1"
function table(name)
    data = split(read(only(ARGS),String),"pub const $name: ")[2]
    body = first(split(split(data,"= [")[2],"];"))
    parse.(Int, split(body, r"[,\s]+"; keepempty=false))
end
const starts = table("STARTS")
const categories = table("VALUES")
@assert length(starts) == length(categories) == 4203 && issorted(starts)
function check(pred, lo, hi, firstbad)
    total = differences = 0
    firsthit = nothing
    for b in 0:127, suffix in (0,1,0x80,0x100,0x8000,0x10000,0x800000,0x808080,0xffffff)
        w = (UInt32(b) << 24) | UInt32(suffix)
        c = reinterpret(Char,w)
        @assert reinterpret(UInt32,c) == w
        cat = categories[searchsortedlast(starts, w >> 24)]
        expected = lo <= cat <= hi
        malformed = suffix ∉ (0,0x800000,0x808080)
        @assert Base.ismalformed(c) == malformed
        @assert Base.Unicode.category_code(c) == (malformed ? 31 : cat)
        @assert pred(c) == (!malformed && expected)
        if pred(c) != expected
            differences += 1
            isnothing(firsthit) && (firsthit = w)
        end
        total += 1
    end
    @assert total == 1152 && firsthit === firstbad
    @assert pred(reinterpret(Char, firstbad - UInt32(1)))
    println(pred, " first mismatch 0x", string(firsthit,base=16), ", ", differences, "/", total)
end
check(ispunct,12,18,0x21000001)
check(isletter,1,5,0x41000001)
