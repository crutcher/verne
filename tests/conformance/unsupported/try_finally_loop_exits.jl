# `continue` and `break` in the body of a `try` run its `finally` once each, from the inside out.
# Lifted by: #2091
function f()
    for i in 1:4
        try
            try
                if i == 1
                    continue
                elseif i == 3
                    break
                end
                println("body ", i)
            finally
                println("inner ", i)
            end
        finally
            println("outer ", i)
        end
        println("after ", i)
    end
end
f()
