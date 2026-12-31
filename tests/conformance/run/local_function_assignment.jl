let
    f = (x::Bool) -> 1
    before = f
    f = x -> 2
    println(before(true), f(true))
end
