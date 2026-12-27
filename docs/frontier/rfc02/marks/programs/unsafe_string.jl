# Internal: only by calling `__unsafe_string!` itself, with a buffer of one's own.
struct Buf end
Base.pointer(::Buf, i::Integer) = throw(DomainError(i))
check(b) = try Base.__unsafe_string!(b, "abc", 1); "no error" catch; "caught" end
println(try check(Buf()) catch e; string("THROWS ", nameof(typeof(e))) end)
