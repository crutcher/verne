module M
module A
__init__() = println("A")
end
println("body")
throw(13)
end
println("after")
