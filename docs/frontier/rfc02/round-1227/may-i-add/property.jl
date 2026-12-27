# Compare an unannotated copy of the reflection expression with two field reads.
# This property returns a real TypeName of a different type, with no counter.
struct Shape end
mutable struct Box end

byproperty(x) = (typeof(x).name::Core.TypeName).flags & 0x2 == 0x2
byfield(x) = getfield(getfield(typeof(x), :name), :flags) & 0x2 == 0x2
function observe()
    println("TypeName=", Shape.name isa Core.TypeName,
            " property=", byproperty(Shape()), " field=", byfield(Shape()))
end
observe()
Base.getproperty(::Type{Shape}, s::Symbol) =
    s === :name ? getfield(Box, :name) : getfield(Shape, s)
observe()
