# Qualification cannot create a local shadow of an implicit import.
module A
export vx
vx = 7
end
module B
using ..A
end
B.vx = 8
