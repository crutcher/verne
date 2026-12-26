# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0739 is one program asking for Base.operator_associativity.
# which on the original calls selected show.jl:1731.

# base/ctypes.jl:35
const Cint = Int32

# base/show.jl:1705
operator_precedence(s::Symbol) = Int(ccall(:jl_operator_precedence, Cint, (Cstring,), s))

# base/show.jl:1707-1712
const prec_assignment = operator_precedence(:(=))
const prec_pair = operator_precedence(:(=>))
const prec_control_flow = operator_precedence(:(&&))
const prec_arrow = operator_precedence(:(-->))
const prec_comparison = operator_precedence(:(>))
const prec_power = operator_precedence(:(^))

# base/meta.jl:86-87
isunaryoperator(s::Symbol) = ccall(:jl_is_unary_operator, Cint, (Cstring,), s) != 0
is_unary_and_binary_operator(s::Symbol) = ccall(:jl_is_unary_and_binary_operator, Cint, (Cstring,), s) != 0

# base/essentials.jl:523
argtail(_, rest...) = rest

# base/essentials.jl:541
tail(x::Tuple) = argtail(x...)

# base/operators.jl:1444
in(x, itr::Tuple) = _in_tuple(x, itr)

# base/operators.jl:1448-1456
function _in_tuple(x, @nospecialize(itr::Tuple), result = false)
    @inline
    isempty(itr) && return result
    v = (itr[1] == x)
    if v === true
        return true
    end
    return _in_tuple(x, tail(itr), result | v)
end

# base/tuple.jl:670-671
isempty(x::Tuple{}) = true
isempty(@nospecialize x::Tuple) = false

# base/tuple.jl:701-708
# In Main, @_total_meta → Base.@_total_meta.
function sym_in(x::Symbol, itr::Tuple{Vararg{Symbol}})
    @noinline
    Base.@_total_meta
    for y in itr
        y === x && return true
    end
    return false
end

# base/tuple.jl:709
in(x::Symbol, itr::Tuple{Vararg{Symbol}}) = sym_in(x, itr)

# base/show.jl:1731-1740
function operator_associativity(s::Symbol)
    if operator_precedence(s) in (prec_arrow, prec_assignment, prec_control_flow, prec_pair, prec_power) ||
        (isunaryoperator(s) && !is_unary_and_binary_operator(s) && operator_precedence(s) != prec_comparison) ||
        (s === :<| || s === :|| || s == :?)
        return :right
    elseif operator_precedence(s) in (0, prec_comparison) || s in (:+, :++, :*)
        return :none
    end
    return :left
end

# Calls
println(operator_associativity(:x))
println(operator_associativity(:+))
println(operator_associativity(:!))
println(operator_associativity(:*))
println(operator_associativity(:sin))
println(operator_associativity(:in))
