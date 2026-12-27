# A loop over a matrix visits elements in column order.
# Lifted by: #2728
m = [1 2 3; 4 5 6]
for x in m
    println(x)
end
