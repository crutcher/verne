# The arguments of a call are evaluated from left to right: after one that throws, the later ones are not, the
# function is not called, and what the earlier ones did stays (`JuliaLowering/src/linear_ir.jl:159`).
seen = 0
function note(k)
    global seen = 10 * seen + k
    k == 3 && throw(:three)
    k
end
function add(a, b, c, d)
    println("called")
    a + b + c + d
end
try
    add(note(1), note(2), note(3), note(4))
catch e
    println(e, " after ", seen)
end
