# An empty slice of a tuple is `()`, also where it starts past the end (`base/range.jl:460`).
record = (6, "beam", true)
println(record[2:3])
println(record[4:3])
