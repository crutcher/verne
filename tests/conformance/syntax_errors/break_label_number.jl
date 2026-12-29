# `break` takes a label, not a value, in a file read by Julia 1.14 (#2896).
println(1)
while true
    break 1
end
