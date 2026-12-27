# A named `break` with no `@label` of its name around it (#962) is a syntax error from lowering, after
# what runs before.
println(1)
r = while true
    break blk 42
end
println(r)
