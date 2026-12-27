# Declare the third function before the experiment so only its method is new.
function h end
g(x) = Core.Intrinsics.mul_int(x, 2)
f(x::Int64) = Core.Intrinsics.add_int(g(x), 0)

function change(x)
    @eval g(x) = Core.Intrinsics.mul_int(x, 20)
    latest = Base.invokelatest(f, x)
    older = f(x)
    return latest, older
end

first_answer = f(11)
latest, older = change(11)
h(x::Int64) = Core.Intrinsics.mul_int(x, 7)
after_h = f(11)
g(x::Int64) = Core.Intrinsics.mul_int(x, 30)
println(first_answer, " ", latest, " ", older, " ", after_h, " ", f(11))
