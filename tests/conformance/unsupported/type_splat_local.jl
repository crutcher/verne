# The type of a local is read at assignment and has its own scope rules (#2787).
# Lifted by: #2787
const X = (Bool, Int)
function f()
    local y::Union{X...} = true
    y
end
println(f())
