# A public name is listed without being exported to users.
module A
public vx
const vx = 7
end
module B
using ..A
end
println(Base.ispublic(A, :vx), " ", Base.isexported(A, :vx), " ", isdefined(B, :vx))
