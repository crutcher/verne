# Lifted by: #962
# Julia 1.14.0-rc2 prints before, 1 and 2 on separate lines.
println("before")
for i in 1:2
    @label l begin
        break l
    end
    println(i)
end
