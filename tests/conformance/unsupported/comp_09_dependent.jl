# A second for can depend on the first and emits one flat sequence.
# Also needs typed vectors, printing, closure capture and Flatten under #2071.
# Lifted by: #2070
println(Int[10 * i + j for i in 1:2 for j in 1:i])
