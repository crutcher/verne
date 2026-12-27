# `issingletontype` with a type whose property `layout` is its own.
struct One end
Base.getproperty(::Type{One}, s::Symbol) = s === :layout ? "a grid" : getfield(One, s)
check() = try string(Base.issingletontype(One)) catch; "caught" end
println(try check() catch e; string("THROWS ", nameof(typeof(e))) end)
