# `return` or `break` in `finally` replaces what was pending, a return or a throw.
# Lifted by: #2091
function over_return()
    try
        return 10
    finally
        return 20
    end
end
function over_throw()
    try
        throw(:dropped)
    finally
        return length(current_exceptions())
    end
end
function by_break()
    while true
        try
            throw(:dropped)
        finally
            break
        end
    end
    length(current_exceptions())
end
println(over_return())
println(over_throw(), " ", length(current_exceptions()))
println(by_break())
