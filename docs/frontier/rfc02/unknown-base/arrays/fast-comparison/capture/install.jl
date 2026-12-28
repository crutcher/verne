# install(dir, cpu) gives a function f with f(a, t) == (sum(a) > t). Before that it reads the machine code of all six functions out of
# this process and compares every byte with ../captured. Use a fresh process of 1.14.0-rc1 at -O2 for it.
const Neighbour = joinpath(@__DIR__, "../../native-sum")
include(joinpath(Neighbour, "capture/capture.jl"))
include("direct.jl")
include("core.jl")

# Give an address in the code a name, after a look at what stands there: a function that was read too, or the right constants.
function reference(name, i, pointer, entries)
    if name == "gate"
        target = ("bounded", "sum", "decide", "fallback")[i]
        @assert entries[target].origin == pointer
        return target
    end
    if name == "bounded"
        word = (0x7fffffffffffffff,0x3fd0000000000000)[i]
        Capture.literal(pointer,fill(word,length(entries[name].bytes) == 240 ? 2 : 1))
        return ("abs","bias")[i]
    end
    @assert name == "decide"
    Capture.literal(pointer, ([0x1p-25], [0x1p-17,0x1p-5], [-0.0,-0.0])[i])
    ("tiny","pair","sign")[i]
end

# The listing of one function. Its bytes are those in memory, and only the addresses are replaced by names.
function listing(name, entries)
    body = entries[name]
    io = IOBuffer()
    pc, i = 0, 0
    for m in eachmatch(r"(?m)^; ([0-9a-f]+): ([0-9a-f ]+)(?:#.*)?\n\t([^\n]+)", body.listing)
        @assert (body.origin + pc) % 65536 == parse(Int, m[1]; base=16)
        b = hex2bytes(replace(m[2], " " => ""))
        next = pc + length(b)
        @assert b == body.bytes[pc+1:next]
        fields = split(strip(first(split(m[3], '#'))); limit=2)
        op = first(fields)
        args = length(fields) == 1 ? "" : fields[2]
        hex = bytes2hex(b)
        fixed = hex in ("48b80000000001000000", "49b8f0ffffffffffff7f", "48b9fcffffffffffff7f",
                        "48bf000000000000d03f", "49b8000000000000d03f")
        if op == "movabs" && !fixed
            @assert length(b) == 10
            i += 1
            ref = reference(name, i, only(reinterpret(Int, b[3:10])), entries)
            hex = hex[1:4] * "@" * ref
            args = first(split(args, ", ")) * ", @" * ref
        elseif startswith(op, "j")
            @assert length(b) in (2,5,6)
            delta = length(b) == 2 ? reinterpret(Int8, last(b)) : only(reinterpret(Int32,b[end-3:end]))
            @assert args == "L" * string(next + delta)
        end
        print(io, pc, '\t', hex, '\t', op)
        isempty(args) || print(io, '\t', args)
        println(io)
        pc = next
    end
    @assert i == (name == "gate" ? 4 : name == "decide" ? 3 : 2)
    @assert pc == length(body.bytes)
    String(take!(io))
end

function collect_bodies()
    a = zeros(4)
    Dict("bounded" => Capture.installed(bounded, (a,), (240,400)),
         "decide" => Capture.installed(decide, (4,0.0,0.0), (176,)),
         "sum" => Capture.installed(sum, (a,), (192,224)),
         "fallback" => Capture.installed(Direct.fallback, (a,), (64,)),
         "gate" => Capture.installed(gate, (a,0.0), (160,)))
end

# The processor's setting for Float64: rounding, subnormals, traps.
@inline function mxcsr()
    Base.llvmcall(("""
        declare void @llvm.x86.sse.stmxcsr(ptr)
        define i32 @readmode() alwaysinline {
            %p = alloca i32, align 4
            call void @llvm.x86.sse.stmxcsr(ptr %p)
            %mode = load i32, ptr %p, align 4
            ret i32 %mode
        }
        ""","readmode"),UInt32,Tuple{})
end

function audit(dir, cpu)
    @assert cpu in ("x86-64", "native")
    Capture.capture(dir, joinpath(Neighbour, "captured", cpu))
    Direct.recheck(cpu)
    bodies = collect_bodies()
    for name in ("bounded", "decide", "gate")
        text = listing(name,bodies)
        text == read(joinpath(@__DIR__,"../captured",cpu,name * ".txt"),String) ||
            error("different $name body")
        write(joinpath(dir,name * ".txt"),text)
        println(name, " ", length(bodies[name].bytes), " live bytes, ", count(==('\n'),text), " instructions")
    end
    bodies["gate"].origin
end

# Only this constructor creates the handle. The packed, direct, and
# audit steps must compile separately, in this order.
struct Checked
    world::UInt
    entry::Int
    function Checked(dir::AbstractString, cpu::AbstractString)
        @assert VERSION == v"1.14.0-rc1" && Sys.islinux() && Sys.ARCH == :x86_64
        @assert cpu in ("native","x86-64") && Base.JLOptions().opt_level == 2
        mxcsr() & 0xffc0 == 0x1f80 || error("unexpected SIMD environment")
        @assert Base.invokelatest(sum,Direct.sample()) == 1.0
        Base.invokelatest(Direct.install,cpu)
        @assert precompile(gate,(Vector{Float64},Float64))
        entry = Base.invokelatest(audit,dir,cpu)
        f = new(Base.get_world_counter(),entry)
        Base.invokelatest(site,f,cpu)
        @assert f.world == Base.get_world_counter()
        f
    end
end

install(dir, cpu) = Checked(dir, cpu)

@noinline function (f::Checked)(a::Vector{Float64}, t::Float64)
    f.world == Base.get_world_counter() == Base.tls_world_age() || error("Julia world changed")
    mxcsr() & 0xffc0 == 0x1f80 || error("floating mode changed")
    Base.@noinline gate(a,t)
end

# Pin the success call site in the Julia adapter too. Its world and mode
# checks and error paths remain host code. The application enters here
# by ordinary specialized Julia dispatch, with no boxing of the threshold.
function site(f::Checked,cpu)
    @assert precompile(Tuple{Checked,Vector{Float64},Float64})
    outer = Capture.installed(f,(Float64[],0.0),(160,))
    literal = reinterpret(UInt8,[f.entry])
    # STMXCSR, mask the control bits, require nearest-even with exceptions
    # masked and gradual underflow. The six sticky flags are unobservable.
    pc, save = cpu == "native" ? (67,"c5f8ae5dfc") : (65,"0fae5dfc")
    expected = [hex2bytes(save * "b8c0ff00002345fc3d801f0000752e48b8");
                literal; hex2bytes("4889f7ffd04883c4105dc3")]
    @assert outer.bytes[pc+1:pc+length(expected)] == expected
    @assert count("offset gate\n",outer.listing) == 1
    outer.origin
end
