# Lowering's validation errors come in the order the statement holds them (#2353): here the `const` in a
# function, after a `module` block that only desugaring refuses.
println(1)
begin
    module M
    end
    h() = (const z = 1)
end
