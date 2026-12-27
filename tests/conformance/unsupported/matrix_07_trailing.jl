# Extra indices equal to one leave the selected element unchanged.
# Lifted by: #2728
m = [1 2; 3 4]
println(m[1, 2, 1, 1])
