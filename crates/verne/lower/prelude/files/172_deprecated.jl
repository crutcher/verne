# Base's files (#4424): the reference Julia's own text, as much of each file as goes in, each block pinned to its lines.
# Written by tools/typescript/src/base_files.ts --write, checked by prelude.ts --check; see ../README.md.

#@ base/deprecated.jl:23-35
const __internal_changes_list = (
    :invertedlinetables,
    :codeinforefactor,
    :miuninferredrm,
    :codeinfonargs, #54341
    :ocnopartial,
    :printcodeinfocalls,
    :syntacticccall, #59165
    :svectvar, #61645
    :syntacticcglobal, #61709
    :foreigncall_id, #65780
    # Add new change names above this line
)

#@ base/deprecated.jl:254-260
@nospecializeinfer function depwarn(msg, funcsym; force::Bool=false)
    @nospecialize
    # N.B. With this use of `@invokelatest`, we're preventing the addition of backedges from
    # callees, such as `convert`, to this user-facing method. This approach is designed to
    # enhance the resilience of packages that utilize `depwarn` against invalidation.
    return @invokelatest _depwarn(msg, funcsym, force)
end

#@ base/deprecated.jl:292-292
firstcaller(bt::Vector, ::Nothing) = Ptr{Cvoid}(0), StackTraces.UNKNOWN

#@ base/deprecated.jl:293-293
firstcaller(bt::Vector, funcsym::Symbol) = firstcaller(bt, (funcsym,))

#@ base/deprecated.jl:294-318
function firstcaller(bt::Vector, funcsyms)
    # Identify the calling line
    found = false
    for ip in bt
        lkups = StackTraces.lookup(ip)
        for lkup in lkups
            if lkup == StackTraces.UNKNOWN || lkup.from_c
                continue
            end
            if found
                return ip, lkup
            end
            found = lkup.func in funcsyms
            # look for constructor type name
            if !found
                li = lkup.linfo
                if li isa Core.MethodInstance
                    def = li.def
                    found = def isa Method && def.name in funcsyms
                end
            end
        end
    end
    return C_NULL, StackTraces.UNKNOWN
end

#@ base/deprecated.jl:323-328
function depwarn_funcsym(@nospecialize(f))
    tn = argument_datatypename(Core.Typeof(f))
    # `jl_method_def` names methods `Any` if their callee has no type name (e.g. a `Union`)
    tn === nothing && (tn = Any.name)
    return tn.singletonname
end

#@ base/deprecated.jl:330-330 signature
deprecate(m::Module, s::Symbol, flag=1) = Core._unheld_body()

#@ base/deprecated.jl:421-421
isimmutable(@nospecialize(x)) = !ismutable(x)

#@ base/deprecated.jl:449-449
tuple_type_head(T::Type) = fieldtype(T, 1)

#@ base/deprecated.jl:450-450
tuple_type_cons(::Type, ::Type{Union{}}) = Union{}

#@ base/deprecated.jl:451-452
@assume_effects :foldable tuple_type_cons(::Type{S}, ::Type{T}) where T<:Tuple where S =
    Tuple{S, T.parameters...}

#@ base/deprecated.jl:453-454
@assume_effects :foldable parameter_upper_bound(t::UnionAll, idx) =
    rewrap_unionall((unwrap_unionall(t)::DataType).parameters[idx], t)

#@ base/deprecated.jl:458-458
cat_shape(dims, shape::Tuple{}) = () # make sure `cat_shape(dims, ())` do not recursively calls itself

#@ base/deprecated.jl:464-465
const Any16{N} = Tuple{Any,Any,Any,Any,Any,Any,Any,Any,
                        Any,Any,Any,Any,Any,Any,Any,Any,Vararg{Any,N}}

#@ base/deprecated.jl:466-467
const All16{T,N} = Tuple{T,T,T,T,T,T,T,T,
                         T,T,T,T,T,T,T,T,Vararg{T,N}}

#@ base/deprecated.jl:599-602
function to_power_type(x::Number)
    T = promote_type(typeof(x), typeof(x*x))
    convert(T, x)
end

#@ base/deprecated.jl:603-603
to_power_type(x) = oftype(x*x, x)

#@ base/deprecated.jl:618-625 made 619
(*%)(a) = (*)(a)

#@ base/deprecated.jl:618-625 made 623
((a::T *% b::T) where T <: Any) = a * b

#@ base/deprecated.jl:618-625 made 623
((a::T *% b::T) where T <: Number) = a * b

#@ base/deprecated.jl:618-625 made 623
((a::T *% b::T) where T <: Integer) = a * b

#@ base/deprecated.jl:618-625 made 619
(+%)(a) = +a

#@ base/deprecated.jl:618-625 made 623
((a::T +% b::T) where T <: Any) = a + b

#@ base/deprecated.jl:618-625 made 623
((a::T +% b::T) where T <: Number) = a + b

#@ base/deprecated.jl:618-625 made 623
((a::T +% b::T) where T <: Integer) = a + b

#@ base/deprecated.jl:618-625 made 619
(-%)(a) = -a

#@ base/deprecated.jl:618-625 made 623
((a::T -% b::T) where T <: Any) = a - b

#@ base/deprecated.jl:618-625 made 623
((a::T -% b::T) where T <: Number) = a - b

#@ base/deprecated.jl:618-625 made 623
((a::T -% b::T) where T <: Integer) = a - b

#@ base/deprecated.jl:628-632 made 629
(*%)(a::Union{AbstractFloat, AbstractIrrational}) = throw(MethodError(*%, (a,)))

#@ base/deprecated.jl:628-632 made 630
((a::T *% b::T) where T <: Union{AbstractFloat, AbstractIrrational}) = throw(MethodError(*%, (a, b)))

#@ base/deprecated.jl:628-632 made 629
(+%)(a::Union{AbstractFloat, AbstractIrrational}) = throw(MethodError(+%, (a,)))

#@ base/deprecated.jl:628-632 made 630
((a::T +% b::T) where T <: Union{AbstractFloat, AbstractIrrational}) = throw(MethodError(+%, (a, b)))

#@ base/deprecated.jl:628-632 made 629
(-%)(a::Union{AbstractFloat, AbstractIrrational}) = throw(MethodError(-%, (a,)))

#@ base/deprecated.jl:628-632 made 630
((a::T -% b::T) where T <: Union{AbstractFloat, AbstractIrrational}) = throw(MethodError(-%, (a, b)))

#@ base/deprecated.jl:635-639
function explicit_manifest_entry_path(args...)
    spec = explicit_manifest_entry_load_spec(args...)
    spec === nothing && return nothing
    return spec.path
end

#@ base/deprecated.jl:649-653 signature
function depwarn_if_not_pure(args...)
    Core._unheld_body()
end

#@ base/deprecated.jl:655-667
@noinline function getproperty(x::TypeEq, s::Symbol)
    if s === :parameters
        depwarn_if_not_pure("accessing `Type.parameters` is deprecated; use `Base.type_parameter(x)` instead", :getproperty)
        return Core.svec(type_parameter(x))
    elseif s === :name
        depwarn_if_not_pure("accessing `Type.name` is deprecated without replacement. If for detection, use `Base.isType(x)`.", :getproperty)
        return Core.AnyType.name
    elseif s === :hash
        depwarn_if_not_pure("accessing `Type.hash` is deprecated; use `Base._jl_type_hash(x)` instead", :getproperty)
        return reinterpret(Int32, UInt32(_jl_type_hash(x)))
    end
    return getfield(x, s)
end

#@ base/deprecated.jl:669-672
@noinline function typename(x::TypeEq)
    depwarn_if_not_pure("calling `typename` on `Type` is deprecated. If for detection, use `Base.isType(x)`.", :typename)
    return Core.AnyType.name
end

#@ base/deprecated.jl:674-677
@noinline function nameof(x::TypeEq)
    depwarn_if_not_pure("calling `nameof` on `Type` is deprecated. If for detection, use `Base.isType(x)`.", :nameof)
    return :Type
end

#@ base/deprecated.jl:679-682
@noinline function parentmodule(x::TypeEq)
    depwarn_if_not_pure("calling `parentmodule` on `Type` is deprecated. If for detection, use `Base.isType(x)`.", :parentmodule)
    return Core
end

#@ base/deprecated.jl:684-687
@noinline function isabstracttype(x::TypeEq)
    depwarn_if_not_pure("calling `isabstracttype` on a `Type{...}` is deprecated; `Type{}` is now a kind. If for detection, use `Base.isType(x)`.", :isabstracttype)
    return true
end
