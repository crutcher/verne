# `return` takes its value before `finally` runs, through two of them, the inner one first.
# Lifted by: #2091
function f()
    x = 1
    try
        try
            return x
        finally
            x = 2
            println("inner ", x)
        end
    finally
        println("outer ", x)
    end
end
println(f())
