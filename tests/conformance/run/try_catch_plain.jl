# `try`/`catch` with no exception variable (#1637): the catch block runs when its body throws, and a
# callee's throw is caught in its caller. The exception's value (`catch e`) is #2898's.
println(1)
r = try
    div(1, 0)
catch
    2
end
println(r)
f(x) = div(x, 0)
function g(x)
    try
        f(x)
    catch
        -1
    end
end
println(g(5))
s = try
    10
catch
    20
else
    30
end
println(s)
function h(n)
    t = 0
    for i in 1:n
        try
            t += div(10, i - 2)
        catch
            t += 100
        end
    end
    t
end
println(h(4))
