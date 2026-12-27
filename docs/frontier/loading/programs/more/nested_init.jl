module M
module A
__init__() = println("A")
end
module B
__init__() = println("B")
end
__init__() = println("M")
println("body")
end
println("after")
