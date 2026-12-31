# Mutation is seen through every name of the object; assignment gives one name another object (manual,
# Variables, "Assignment expressions and assignment versus mutation").
mutable struct Score
    points::Int
end

current = Score(4)
saved = current
current.points += 3
println(saved.points)
current = Score(12)
println((saved.points, current.points))
