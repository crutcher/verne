# A named `continue` with no `@label` of its name around it (#962) is a syntax error from lowering, after
# what runs before.
println(1)
let i = 0
    while i < 3
        i += 1
        continue blk
    end
    println(i)
end
