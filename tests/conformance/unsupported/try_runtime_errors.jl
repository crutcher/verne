# An error that Julia itself raises in a callee is caught like a thrown value.
# Lifted by: #2091
struct Boxed
    a::Int
end
divide() = 1 ÷ 0
index() = (10, 20)[3]
convert_field() = Boxed(1.5)
condition() = if 123; :bad end
assert_type() = "text"::Int
function unassigned()
    local u
    u
end
field() = Boxed(1).missing_field
arity() = Boxed(1, 2)

println(try divide() catch e; typeof(e) end)
println(try index() catch e; typeof(e) end)
println(try convert_field() catch e; typeof(e) end)
println(try condition() catch e; typeof(e) end)
println(try assert_type() catch e; typeof(e) end)
println(try unassigned() catch e; typeof(e) end)
println(try field() catch e; typeof(e) end)
println(try arity() catch e; typeof(e) end)
