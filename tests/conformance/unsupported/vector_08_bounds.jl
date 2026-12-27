# Index zero raises BoundsError even on a nonempty vector.
# Also needs try/catch to observe the error.
# Lifted by: #2060
v = Any[7]
try
    println(v[0])
catch err
    println(typeof(err))
end
