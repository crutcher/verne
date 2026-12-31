# Lifted by: #962
# Julia 1.14.0-rc2 prints before and nothing on separate lines.
println("before")
x = @label l begin break l end; println(x)
