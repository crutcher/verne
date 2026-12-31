# A `return` in a `try` whose conversion fails: the error leaves the method, not into its `catch` (#4076).
f()::Int = try
    return 2.5
catch
    7
end
f()
