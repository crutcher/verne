# Property destructuring (#3126): `(; a, b) = v` reads each name with `getproperty`, in order.
res = begin (; b, a) = (a=1, b=2, c=3) end
println(res, " ", a, " ", b)

# A repeated name is assigned again, as test/syntax.jl:3030 has it.
res = begin (; a, b, a) = (a=5, b=6) end
println(res, " ", a, " ", b)

# The right side is evaluated once, before any entry is read.
calls = 0
function nt()
    global calls += 1
    (x = 10, y = 20)
end
(; y, x) = nt()
println(calls, " ", x, " ", y)

# Typed entries convert, as `x::T = v` does.
function typed(v)
    res = begin (; p::Float64, q::Bool) = v end
    (res, p, q)
end
println(typed((p = 3, q = 1, r = 0x03)))

# Inside a function, the names are locals.
struct Point
    px::Int
    py::Int
end
function spread(pt)
    (; px, py) = pt
    px - py
end
println(spread(Point(3, -4)))

# A missing property is an error.
(; a, zz) = (a = 1,)
