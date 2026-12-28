# A `using` and an `import` in a top-level `if` whose branch isn't taken (#3255): nothing runs them, in rc1
# or in Verne, whose lowering calls `Core._eval_using` and `Core._eval_import` there.
println(1)
if 1 > 2
    using Base.Iterators: take
    import Base: sin
end
println(2)
