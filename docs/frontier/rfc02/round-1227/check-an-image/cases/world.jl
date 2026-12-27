const A = Tuple{T,T} where T
const B = Tuple{T,T} where T
const Alias = A
const lamp = Ref(false)
t001() = (lamp[] = !lamp[])

module East end
module West end
module EW
using ..East
using ..West
end
module WE
using ..West
using ..East
end
