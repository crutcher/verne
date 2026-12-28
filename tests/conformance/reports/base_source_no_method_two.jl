# Two methods of Base's source, the second a line into the block it comes in (#2911).
function own(x)
    x
end
println(own(1))
Base._findfirst_rec(own(1))
