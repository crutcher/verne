# Base's submodules as module values (#2845): printed as rc1 prints them; their parent, name and full name;
# the names they share with Base; one nested in another, and another's name for it.
println(Base.Iterators)
print(repr(Base.Ryu))
println()
println(parentmodule(Base.Iterators), " ", nameof(Base.Libc.Libdl), " ", fullname(Base.Libc.Libdl))
println(parentmodule(Base.Libc.Libdl), " ", fullname(Base.Checked))
println(Iterators === Base.Iterators, " ", Base.Iterators.Iterators === Base.Iterators)
println(Base.Iterators.Base === Base, " ", Base.BinaryPlatforms.Libdl === Base.Libc.Libdl)
println(typeof(Base.Checked), " ", isconst(Base.Iterators, :Base), " ", isdefined(Base.Order, :Base))
println(Base.Iterators.first === first, " ", Base.Iterators.length === length)
println((Base.Meta, Base.Order))
println(string(Base.Meta), " ", repr(Base.Sys))
