# A throw two calls down is caught by the caller: the pending assignment is dropped, its local kept.
# Lifted by: #2091, #1637
leaf() = throw(:leaf)
middle() = leaf()
function caller()
    x = 4
    try
        x = middle()
    catch e
        println(e, " ", x)
    end
    x
end
println(caller())
