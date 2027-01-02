# A number type's constructor converts a number, each time it is called (#4644).
function total(n)
    s = 0
    i = 1
    while i <= n
        s += Integer(i) + Signed(i) + Real(i)
        i += 1
    end
    s
end
println(total(100))
println(typeof(Integer(0x01)), " ", typeof(Signed(0x01)), " ", typeof(Real(1.5)), " ", typeof(Number(true)))
for x in (2.0, 2.5, 3)
    try
        println(Integer(x))
    catch
        println("not whole")
    end
end

# No method takes the call, twice; then one over open types does.
g(x::Int) = 1
for i in 1:2
    try
        g("a")
    catch
        println("no method")
    end
end
g(x::T) where {T<:AbstractString} = (2, T)
println(g("a"), g(3))
println(Integer(7))
