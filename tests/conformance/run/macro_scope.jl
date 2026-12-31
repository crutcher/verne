# A name imported into a bare module need not bring the module itself (#3030).
baremodule A
    using Base: @inbounds
    x = @inbounds 7
end
baremodule B
    import Base
    x = Base.@inbounds 8
end
println(A.x)
println(B.x)
# A skipped import leaves the original annotation in place.
false && (import Base: @isdefined as @inbounds)
x = 14
println(@inbounds x)
