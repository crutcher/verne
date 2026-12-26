# A double semicolon places scalars in adjacent columns.
# Lifted by: #2728
m = [1;; 2]
println(size(m), " ", m[1, 2])
