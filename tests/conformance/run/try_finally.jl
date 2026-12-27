# `try`/`finally` (#2091): the block runs on every way out of the `try` part, which then goes on: its
# value, a `return`, a `break` and a `continue` out of it, and a throw, which a `catch` further out takes
# after the block (`Base.rethrow()`).
function f(x)
    try
        return x + 1
    finally
        println("f's finally")
    end
end
println(f(1))
function g(n)
    t = 0
    for i in 1:n
        try
            if i == 2
                continue
            end
            if i == 4
                break
            end
            t += i
        finally
            println("g's finally ", i)
        end
    end
    t
end
println(g(5))
function h()
    try
        try
            div(1, 0)
        finally
            println("inner finally")
        end
    catch
        println("caught")
    end
    7
end
println(h())
r = try
    10
finally
    println("top finally")
end
println(r)
function k()
    try
        return 1
    finally
        return 2
    end
end
println(k())
function m()
    n = 0
    while true
        try
            n += 1
            return n
        finally
            if n < 3
                continue
            end
        end
    end
end
println(m())
function w()
    s = 0
    i = 0
    while i < 3
        i += 1
        try
            try
                s += i
            finally
                s *= 10
            end
        finally
            println(s)
        end
    end
    s
end
println(w())
