# Julia warns about the loop when it lowers it, after the first line has run and before the last one.
print(stderr, "before\n")
s = 0
for i in 1:3
    s = i
end
println(stderr, "after")
println(s)
