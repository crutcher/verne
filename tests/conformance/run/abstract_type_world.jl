# An abstract type is seen by the next statement of the block that declares it (#4646): the declaration
# advances the world, as `struct` and `const` do.
begin
    abstract type Shape1 end
    println(Shape1)
end
begin
    abstract type Shape2 end
    struct Square2 <: Shape2 end
    println(Square2 <: Shape2)
end
if true
    abstract type Shape3 end
    println(Shape3)
end
