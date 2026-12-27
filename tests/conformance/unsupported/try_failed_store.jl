# A store of a call's result that fails after the callee returned is caught by the caller's `catch`.
# Lifted by: #2091, #1637
const fixed = 1
function value()
    println("returned")
    2
end
function caller()
    try
        global fixed = value()
    catch e
        println(typeof(e), " ", fixed)
    end
end
caller()
