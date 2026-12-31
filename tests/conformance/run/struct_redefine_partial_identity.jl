# A change to the minimum number of fields a constructor initializes changes type identity (#4015).
struct S
    x
end
old = S
struct S
    x
    S() = new()
end
println(old === S)

# Self-referential field types take the reserve-and-fill path.
struct Link
    next::Union{Nothing, Link}
end
old_link = Link
struct Link
    next::Union{Nothing, Link}
    Link() = new()
end
println(old_link === Link)
