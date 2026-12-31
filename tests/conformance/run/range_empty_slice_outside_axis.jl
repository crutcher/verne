# An empty range of indices is in bounds everywhere, and the slice says where it would have started
# (`base/abstractarray.jl:756`).
records = 10:12
println(records[8:7])
println(records[0:-1])
