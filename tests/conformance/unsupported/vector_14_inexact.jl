# An inexact push raises InexactError before the vector grows.
# Also needs try/catch to observe the error.
# Lifted by: #2061
v = [1, 2]
try
    push!(v, 3.5)
catch err
    println(typeof(err), " ", length(v))
end
