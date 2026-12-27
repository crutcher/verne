# One in a module the program makes: Main sees it too, as it is the type's (#2910).
# Lifted by: #2910
println(1)
module M
Int8(x::String) = 3
end
println(Int8("a"), " ", Int8(4), " ", M.Int8 === Int8)
