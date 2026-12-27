# Use the project's independent reader only for its parser and type grammar.
# No exporter, toy interpreter, or heap reconstruction in this process.
module Read
path = joinpath(@__DIR__, "../../../definition/tools/readback.jl")
src = read(path,String)
segment(a,b) = src[first(findfirst(a,src)):prevind(src,first(findfirst(b,src)))]
Base.include_string(@__MODULE__, segment("check(ok::Bool", "const OBJECTS"), path)

# Decode scalar literals explicitly. Do not construct arbitrary runtime
# objects from the image. The only heap values admitted are strings and
# the wrapper's CodeInfo handles. Compare the latter on entry to the thunk.
const infos = Core.CodeInfo[]
const handles = Dict{Int,Core.CodeInfo}()
function val(v::Term)
    h, a = v.head, v.args
    h == "typ" && return ty(a[1])
    h == "sym" && return Symbol(text(a[1]))
    T = ty(a[1])
    h == "def" && T === Module && return module_of(a[2])
    if h == "bits"
        isprimitivetype(T) && !(T <: Ptr) || error("unreadable bits $T")
        U = only(U for U in (UInt8, UInt16, UInt32, UInt64, UInt128) if sizeof(U) == sizeof(T))
        return reinterpret(T, U(a[2]))
    elseif h == "ref"
        r = a[2]
        check(r.head == "start", "noninitial literal")
        obj = only(o for (k, o) in IMAGE[:heap] if k == r)
        check(ty(obj[:type]) === T, "object type")
        if T === String
            buf = UInt8[val(present(x))::UInt8 for x in obj[:cells]]
            pop!(buf) == 0 || error("missing terminator")
            return String(buf)
        end
        if T === Core.CodeInfo
            return get!(() -> infos[length(handles)+1], handles, Int(only(r.args)))
        end
    elseif h == "struct"
        xs = vals(a[2])
        T === Core.SimpleVector && return Core.svec(xs...)
        T <: Tuple && return tuple(xs...)::T
        T === LineNumberNode && return LineNumberNode(xs...)
        Base.issingletontype(T) && isempty(xs) && return T.instance
    elseif h == "ptr" && a[2].head=="nowhere" && a[3]==0
        return T(0)
    end
    error("unhandled literal $h $T")
end

Base.include_string(@__MODULE__, segment("# ---- Code", "# ---- The comparisons"), path)
end
