# A throw passing through `finally` runs it with the exception still being handled, then goes on.
# Lifted by: #2091
function f()
    try
        try
            throw(:original)
        finally
            println("finally ", length(current_exceptions()))
        end
    catch e
        println(e, " ", length(current_exceptions()))
    end
end
f()
