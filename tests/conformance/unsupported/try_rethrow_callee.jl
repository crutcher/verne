# `rethrow()` in a function called from a `catch` block throws the exception being handled again.
# Lifted by: #2091, #1637
again() = rethrow()
function test()
    try
        try
            throw(:a)
        catch
            println("handling")
            again()
        end
    catch e
        println(e, " ", length(current_exceptions()))
    end
end
test()
