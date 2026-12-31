# A replaced method is used by the next top-level call also where two functions call each other (manual,
# "The World Age mechanism").
function descend(n::Int)
    bounce(n)
end

function bounce(n::Int)
    n == 0 ? 3 : descend(n - 1)
end

println(descend(2))
function bounce(n::Int)
    n == 0 ? 7 : descend(n - 1)
end
println(descend(2))
