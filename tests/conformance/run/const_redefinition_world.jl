# The const-redefinition block of docs/design/world-age.md (#2877): inside one top-level statement a
# constant's new value is seen once `latestworld` runs. `const` emits one after its declaration; a call of
# `Core.declare_const` emits none, so the next read is still in the older world until `Core.@latestworld`.
begin
    const c5 = 1
    println(c5)
    const c5 = 2
    println(c5)
    Core.declare_const(Main, :c5, 3)
    println(c5)
    Core.@latestworld
    println(c5)
end
# At the top level each statement starts in the newest world, so the declaration is seen at once.
Core.declare_const(Main, :c6, 4)
println(c6)
println(Core.@latestworld)
