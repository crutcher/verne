# Each arm is a scope of its own; `catch e` assigns an enclosing local `e` where there is one.
# Lifted by: #2091
function f()
    e = "before"
    local shared
    try
        only_body = 99
        shared = 1
        throw("thrown")
    catch e
        println(try only_body catch err; typeof(err) end)
    finally
        println(shared, " ", try only_body catch err; typeof(err) end)
    end
    e
end
println(f())
function g()
    try
        throw(:x)
    catch fresh
        println(fresh)
    end
    try fresh catch err; typeof(err) end
end
println(g())
