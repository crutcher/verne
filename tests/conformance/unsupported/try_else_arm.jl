# `else` runs only when the body did not throw, and what it throws skips the `catch` of its own `try`.
# Lifted by: #2091
println(try 10 catch; 20 else 30 end)
println(try throw(:x) catch; 20 else 30 end)
function f()
    try
        try
            println("body")
        catch
            println("own catch")
        else
            println("else")
            throw(:from_else)
        finally
            println("finally")
        end
    catch e
        println("outer catch ", e)
    end
end
f()
