# An error in an untaken branch prevents this statement from running (#1057).
println(1)
if false
    break
end
println(2)
