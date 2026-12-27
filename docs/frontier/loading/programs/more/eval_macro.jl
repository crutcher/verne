module M
end
let x = 17
    @eval M token = $x
end
println(M.token)
