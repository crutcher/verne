# `==` of tuples of 32 elements and more where the program redefines `ismissing` of `missing` (R1584): the loop in Base's own method
# (`base/tuple.jl:593`) then asks `!missing` for a `Bool` and throws a `TypeError`, where the recursion that the
# prelude holds doesn't.
# Lifted by: #4424
Base.ismissing(x::Missing) = false
long(x) = (x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x, x)
try
    println(long(missing) == long(missing))
catch err
    println(typeof(err))
end
