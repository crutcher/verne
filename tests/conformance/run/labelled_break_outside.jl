# A named `break` outside any loop (#962), here in a function's body, is a syntax error from lowering,
# after what runs before.
println(1)
function f()
    break blk
end
println(2)
