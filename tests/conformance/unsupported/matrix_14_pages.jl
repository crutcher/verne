# A triple semicolon starts a new page along the third dimension.
# Lifted by: #2728
m = [1 2; 3 4;;; 5 6; 7 8]
println(m[2, 1, 2])
