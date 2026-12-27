# `throw` takes any value, and `catch` gets that same value.
# Lifted by: #2091
function caught(x)
    try
        throw(x)
    catch e
        println(e === x, " ", e)
    end
end
caught(nothing)
caught(42)
caught(false)
caught("text")
caught((1, :tag))
