# `continue` and `break` in a `catch` block end that handling before `finally` runs.
# Lifted by: #2091
function f()
    for i in 1:3
        try
            throw(i)
        catch
            println("catch ", length(current_exceptions()))
            i == 1 && continue
            break
        finally
            println("finally ", length(current_exceptions()))
        end
    end
end
f()
