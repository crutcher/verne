# The value of a `try` comes from the arm that ran, never from `finally`.
# Lifted by: #2091
function choose(fail)
    x = try
        fail && throw(:bad)
        1
    catch e
        2
    else
        3
    finally
        println("finally")
        4
    end
    println(x)
end
choose(false)
choose(true)
