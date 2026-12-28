# 1.14.0-rc1's compiled code takes the wrong branch here, and its interpreter the right one.
const A = Tuple{T,T} where T
const B = Tuple{T,T} where T
const AV = A.var
branch(p::Bool) = (p ? A : B).var === AV
t001() = branch(false)
t002() = branch(true)
