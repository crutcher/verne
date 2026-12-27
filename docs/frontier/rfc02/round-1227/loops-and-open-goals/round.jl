# Observe the installed lowered code and the arithmetic of one turn. Never
# invoke the annotated internal method on a call that may not terminate.
function one_turn(a::Int64, b::Int64, za::Int)
    a >>= za
    absd, diff = Base.absdiff(a, b)
    za = trailing_zeros(diff)
    b = min(a, b)
    a = absd
    (a, b, za)
end

function main()
    m = which(Base._gcd, (Int64, Int64))
    code = only(code_lowered(Base._gcd, (Int64, Int64))).code
    println(VERSION, " ", basename(string(m.file)), ":", m.line, " statements=", length(code))
    for (i, stmt) in pairs(code)
        if stmt isa Core.GotoNode || stmt isa Core.GotoIfNot
            println(i, " ", stmt)
        end
    end
    ain, bin = Int64(1), Int64(0)
    zb, za = trailing_zeros(bin), trailing_zeros(ain)
    start = (abs(ain), abs(bin >> zb), za)
    after = one_turn(start...)
    @assert after == start == (1, 0, 0)
    @assert gcd(ain, bin) == 1
    println("a,b,za ", start, " -> ", after, "   zb=", zb, "   public gcd=", gcd(ain, bin))
end
main()
