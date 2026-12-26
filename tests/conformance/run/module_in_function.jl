# A `module` block inside a function is a syntax error from lowering's validation (#2353), found before
# the statement runs, after what runs before it.
println(1)
function f()
    module M
    end
end
println(2)
