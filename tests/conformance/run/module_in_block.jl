# A `module` block below the top level, but not in a function (here in a `begin` block), is desugaring's
# syntax error (#2353), after what runs before it.
println(1)
begin
    x = 2
    module M
    end
end
println(x)
