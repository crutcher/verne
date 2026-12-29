# rc1's `const Bottom = Union{}` (base/essentials.jl:7) as Base's own binding (#2065): `import Base: Bottom`
# finds it, and it is `Union{}`.
import Base: Bottom
println(Bottom, " ", Bottom === Union{}, " ", Bottom <: Int, " ", Int <: Bottom)
println(typeof(Bottom), " ", Base.Bottom, " ", Union{Bottom, Int})
