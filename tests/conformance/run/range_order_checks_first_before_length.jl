# Two ranges that aren't empty and start differently are ordered by their first elements: no length is asked,
# which here would wrap (`base/range.jl:1209`).
long = 0:typemax(Int)
later = 1:2
println(long < later)
println(later < long)
