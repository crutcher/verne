# A trailing index of two raises BoundsError.
# Also needs try/catch to observe the error.
# Lifted by: #2728
m = [1 2; 3 4]
try
    println(m[2, 1, 2])
catch err
    println(typeof(err))
end
