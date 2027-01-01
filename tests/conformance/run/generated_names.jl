# Names that lowering makes for itself, written by a program (#3712): each is the program's own.

# A keyword method's body has a mark with a leading `@` until it takes its name.
var"@f"() = 1
println(isdefined(Main, Symbol("@f")), " ", var"@f"())
var"@0#f"() = 2
println(var"@0#f"())

# The type that `new` makes is the constructor's, whatever a local is called.
mutable struct U
    x
end
mutable struct T
    x
    function T()
        var"#ctor-self#" = U
        new(1)
    end
end
println(T() isa T)

# A struct's type is kept in a global while the types of its fields are read.
var"#Node" = 5
struct Node
    next::Union{Node, Nothing}
end
println(var"#Node", " ", Node(nothing).next)
