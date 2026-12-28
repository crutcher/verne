# Writes made before a throw stay, and the assignment it interrupts does not happen.
# Lifted by: #2091
fail() = throw(:rhs)
function probe(assign_y)
    x = 1
    local y
    try
        x = 2
        if assign_y
            y = 20
        end
        x = fail()
        x = 4
    catch
        println("x=", x)
    end
    try
        println("y=", y)
    catch e
        println(typeof(e))
    end
end
probe(true)
probe(false)
