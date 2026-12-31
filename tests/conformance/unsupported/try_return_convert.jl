# A declared return type converts a `return` after its `try` handler is left, and before a `catch` ends.
# Lifted by: #2953
function from_body()::Int
    try
        return 2.5
    catch
        println("own catch")
        return 1
    end
end
function from_catch()::Int
    try
        throw(:active)
    catch
        return 2.5
    end
end
println(try from_body() catch e; (typeof(e), length(current_exceptions())) end)
println(try from_catch() catch e; (typeof(e), length(current_exceptions())) end)
