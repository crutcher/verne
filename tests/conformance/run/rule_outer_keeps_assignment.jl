# docs/rules/control.md (#3071): With `outer`, a new value for `i` is still there in the inner loop's next round.
# Printed by tools/typescript/src/rules.ts; change its table.
let i = 0
    for outer i in 1:1, j in 1:2
        println((i, j))
        i = 3
    end
end
