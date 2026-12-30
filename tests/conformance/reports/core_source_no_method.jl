# A constructor that boot.jl defines is Core's (#2911).
println(ErrorException("a").msg)
ErrorException(:a)
