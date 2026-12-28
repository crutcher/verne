# The branch from #3172. Include an actual alias and two equal unions
# so an outermost-only fix has to face binders below the cached type.
const A = Tuple{T,T} where T
const B = Tuple{T,T} where T
const Alias = A
const AV = A.var
const C = Union{Nothing,A}
const D = Union{Nothing,B}
branch(p::Bool) = (p ? A : B).var === AV
t001() = branch(false)
t002() = branch(true)
