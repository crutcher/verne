# A second index 1 changes nothing, also for a range whose length is past `typemax(Int)`
# (`base/abstractarray.jl:1404`).
offsets = 0:typemax(Int)
println(offsets[typemax(Int), 1] == typemax(Int) - 1)
