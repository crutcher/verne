# An unsigned index past a range's end is reported as it was given (#4451).
println((-5:-3)[UInt(4)])
