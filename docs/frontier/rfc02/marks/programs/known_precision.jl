# crutcher/verne#2889: `lessrational` and `rationalize` read the precision of the moment.
below(q) = q < π
setprecision(BigFloat, 2); below(1 // 2); setprecision(BigFloat, 256)
println(below(25 // 8))
ratio() = rationalize(Int, π)
setprecision(BigFloat, 20); ratio(); setprecision(BigFloat, 256)
println(ratio())
