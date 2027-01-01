# A closure with a field (#3385) in the program, and an object of another type called: no candidate.
function adder(n)
  x -> x + n
end
h = adder(3)(4)
println(h)
h(1)
