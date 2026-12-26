# A throw from `finally` wins over the pending exception, which stays beneath it.
# Lifted by: #2091
function f()
    try
        try
            throw(:first)
        finally
            throw(:second)
        end
    catch e
        s = current_exceptions()
        println(e, " ", length(s), " ", s[1].exception)
    end
end
f()
println(length(current_exceptions()))
