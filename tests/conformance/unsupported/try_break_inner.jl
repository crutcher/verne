# `break` out of an inner `try` removes only its handler; the outer `catch` still applies.
# Lifted by: #2091
try
    while true
        try
            break
        catch
            println("inner")
        end
    end
    throw(:after)
catch e
    println("outer ", e)
end
