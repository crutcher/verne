# An error that `finally` throws and catches itself doesn't replace the one that is on its way out (manual,
# Control Flow, "`finally` Clauses").
function f()
    try
        throw(:first)
    finally
        try
            throw(:second)
        catch e
            println("in finally ", e)
        end
    end
end
try
    f()
catch e
    println("outside ", e)
end
