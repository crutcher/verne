# `setglobal!` at the frame's world (#3812): a name `Core.declare_const` made constant in the statement is
# backdated in the statement's world, and can't be assigned there either, nor once the world moves on.
module A; global z; end
begin
    setglobal!(A, :z, 7)
    println(A.z)
    Core.declare_const(A, :q, 5)
    try
        setglobal!(A, :q, 9)
    catch e
        println(typeof(e))
    end
    Core.@latestworld
    println(A.q)
    setglobal!(A, :q, 9)
end
