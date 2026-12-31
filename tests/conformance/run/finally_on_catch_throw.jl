# What `catch` throws runs `finally` first, and is then the error that goes on (manual, Control Flow,
# "`finally` Clauses").
try
    try
        throw(:first)
    catch e
        println(e)
        throw(:second)
    finally
        println("cleanup")
    end
catch e
    println(e)
end
