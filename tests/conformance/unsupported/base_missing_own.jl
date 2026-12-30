# A program's own type named `Missing` (#3194): `print` writes Base's `missing` by its type's name, as
# rc1's `show(io::IO, x::Missing)` does, and can't tell the program's instance from it, so `new` of it is
# refused (R1519).
# Lifted by: #3194
println(ismissing(1))
struct Missing end
println(Missing())
