plain(x) = (foreach(i -> x += i, 1:3); x)
println(plain(1))
function typed(x)::typeof(x)
    foreach(i -> x += i, 1:3)
    return x
end
println(typed(1))
