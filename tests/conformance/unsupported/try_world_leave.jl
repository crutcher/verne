# A `try` left without a throw keeps the newer world age in `else`, in `finally` and after.
# Lifted by: #2091
const c = 10
begin
    r = try
        global const c = 20
        :done
    catch
        :not_thrown
    else
        println("else ", c)
        :else
    finally
        println("finally ", c)
    end
    println("after ", (r, c))
end
