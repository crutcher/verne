# An `export`, `public`, `using` or `import` inside a function is a syntax error from lowering's
# validation (#2354), as a `module` is, found before the statement runs, after what runs before it.
println(1)
function f()
    export g
end
println(2)
