# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/traits.jl:5-5
abstract type OrderStyle end

#@ base/traits.jl:6-6
struct Ordered <: OrderStyle end

#@ base/traits.jl:7-7
struct Unordered <: OrderStyle end

#@ base/traits.jl:9-9
OrderStyle(instance) = OrderStyle(typeof(instance))

#@ base/traits.jl:10-10
OrderStyle(::Type{<:Real}) = Ordered()

#@ base/traits.jl:11-11
OrderStyle(::Type{<:AbstractString}) = Ordered()

#@ base/traits.jl:12-12
OrderStyle(::Type{Symbol}) = Ordered()

#@ base/traits.jl:13-13
OrderStyle(::Type{<:Any}) = Unordered()

#@ base/traits.jl:14-14
OrderStyle(::Type{Union{}}) = Ordered()

#@ base/traits.jl:15-15
OrderStyle(::Type{Union{}}, slurp...) = throw(MethodError(OrderStyle, (Union{}, slurp...)))

#@ base/traits.jl:17-20
function OrderStyle(T::Type{<:Tuple})
    isconcretetype(T) || return Unordered()
    all(map(S -> OrderStyle(S) === Ordered(), fieldtypes(T))) ? Ordered() : Unordered()
end

#@ base/traits.jl:23-23
abstract type ArithmeticStyle end

#@ base/traits.jl:24-24
struct ArithmeticRounds <: ArithmeticStyle end     # least significant bits can be lost

#@ base/traits.jl:25-25
struct ArithmeticWraps <: ArithmeticStyle end      #  most significant bits can be lost

#@ base/traits.jl:26-26
struct ArithmeticUnknown <: ArithmeticStyle end

#@ base/traits.jl:28-28
ArithmeticStyle(instance) = ArithmeticStyle(typeof(instance))

#@ base/traits.jl:29-29
ArithmeticStyle(::Type{<:AbstractFloat}) = ArithmeticRounds()

#@ base/traits.jl:30-30
ArithmeticStyle(::Type{<:Integer}) = ArithmeticWraps()

#@ base/traits.jl:31-31
ArithmeticStyle(::Type{<:Any}) = ArithmeticUnknown()

#@ base/traits.jl:32-32
ArithmeticStyle(::Type{Union{}}) = ArithmeticUnknown()

#@ base/traits.jl:33-33
ArithmeticStyle(::Type{Union{}}, slurp...) = throw(MethodError(ArithmeticStyle, (Union{}, slurp...)))

#@ base/traits.jl:66-66
abstract type RangeStepStyle end

#@ base/traits.jl:67-67
struct RangeStepRegular   <: RangeStepStyle end # range with regular step

#@ base/traits.jl:68-68
struct RangeStepIrregular <: RangeStepStyle end # range with rounding error

#@ base/traits.jl:69-69
RangeStepStyle(::Type{Union{}}) = RangeStepIrregular()

#@ base/traits.jl:70-70
RangeStepStyle(::Type{Union{}}, slurp...) = throw(MethodError(RangeStepStyle, (Union{}, slurp...)))

#@ base/traits.jl:72-72
RangeStepStyle(instance) = RangeStepStyle(typeof(instance))
