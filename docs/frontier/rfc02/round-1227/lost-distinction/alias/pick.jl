const A = Tuple{T,T} where T
const B = A
const AV = A.var
branch(p::Bool) = (p ? A : B).var === AV
t001() = branch(true)
t002() = branch(false)
