# `break` out of two `catch` blocks drops their exceptions and keeps the one of the `catch` around them.
# Lifted by: #2091
function f()
    try
        throw(:outer)
    catch
        while true
            try
                throw(:middle)
            catch
                try
                    throw(:inner)
                catch
                    break
                end
            end
        end
        rethrow()
    end
end
println(try f() catch e; e end)
