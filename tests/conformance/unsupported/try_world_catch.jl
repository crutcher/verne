# A `catch` block runs in the world age of its `try`: a constant keeps its old value there, a global does not.
# Lifted by: #3140
const c = 10
g = 1
begin
    try
        global const c = 20
        global g = 2
        throw(:back)
    catch
        println("catch ", (c, g))
    end
    println("same statement ", (c, g))
end
println("next statement ", (c, g))
