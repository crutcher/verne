# Check code before entering it, then check code and world again.
include("live.jl")
include("kernel.jl")
include("layout.jl")
using Random
# Read the SIMD floating-point environment used by these instructions.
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

function environment()
    @assert mxcsr() & 0xffc0 == 0x1f80
    @assert rounding(Float64) == RoundNearest && !get_zero_subnormals()
    @assert Threads.nthreads() == 1
    (Base.tls_world_age(),Base.get_world_counter())
end

# An independent one-based implementation of the written tree.
@noinline function leftfirst(a,i,j)
    if j-i < 1024
        x = a[i]
        for k=i+1:j
            x += a[k]
        end
        return x
    end
    m = i + fld(j-i,2)
    leftfirst(a,i,m) + leftfirst(a,m+1,j)
end
function reference(a::Vector{Float64})
    isempty(a) && return UInt64(0)
    x = leftfirst(a,1,length(a))
    length(a) >= 2 && isnan(x) ? 0x7ff8000000000000 : reinterpret(UInt64,x)
end
function trial(a)
    words = reinterpret(UInt64,a)
    saved = copy(words)
    ref = reference(a)
    got = reinterpret(UInt64,sum8(a))
    got == ref || error("at length $(length(a)), got $(string(got,base=16)) expected $(string(ref,base=16))")
    if cpu == "native"
        @assert reinterpret(UInt64,packed16(a)) == ref
    end
    @assert words == saved
    1
end

function test()
    rng = Xoshiro(0x982bd14)
    special = UInt64[0,0x8000000000000000,1,0x8000000000000001,
        0x0010000000000000,0x7fefffffffffffff,0xffefffffffffffff,
        0x7ff0000000000000,0xfff0000000000000,0x7ff0000000000001,
        0xfff0000000000003,0x7ff8000000000001,0xfff8000000000002]
    ntest = trial(Compare8.witness(Float64))
    for w in special
        ntest += trial([reinterpret(Float64,w)])
    end
    for n in 0:16400
        a = randn(rng,n)
        ntest += trial(a)
        n == 0 && continue
        i = n%2 == 0 ? n : rand(rng,1:n)
        reinterpret(UInt64,a)[i] = rand(rng,special)
        ntest += trial(a)
    end
    for n in (1,2,15,16,1024,1025,2049,2050,2051,4096,4097,4098,4099,
              4100,4101,4102,4103,4104,8191,8192,8193,16384,65539,1048577)
        a = fill(-0.0,n)
        ntest += trial(a)
        for w in special
            reinterpret(UInt64,a)[end] = w
            ntest += trial(a)
        end
        fill!(a,Inf)
        a[end] = -Inf
        ntest += trial(a)
        rand!(rng,reinterpret(UInt64,a))
        ntest += trial(a)
        fill!(a,floatmax(Float64))
        ntest += trial(a)
    end
    if cpu == "native"
        for j=1:256
            a = randn(rng,16384)
            if j>128
                reinterpret(UInt64,a)[rand(rng,eachindex(a))] = rand(rng,special)
            end
            ntest += trial(a)
        end
    end
    println(ntest," raw-bit checks and input comparisons")
end

# Compare installing Base in isolation with compiling its direct caller.
# Verify the same exact entry points in both processes.
@noinline direct(a) = sum8(a)
# Two direct calls in the same compilation unit can cause Julia to
# install a different Base specialization from the isolated one.
function ordinary(a)
    println("Direct Base sum = ",sum(a))
    args = (identity, Base.add_sum, a, 1, length(a), 1024)
    println("Direct Base kernel result = ",Base.mapreduce_impl(args...))
    b = Capture.installed(Base.mapreduce_impl,args,(240,368,464,480))
    println("Direct Base kernel bytes = ",length(b.bytes),", packed = ",occursin("addpd",b.listing))
end

@noinline direct_packed(a) = packed16(a)
# Check the relocation itself, including the direct caller's whole
# instruction stream or the complete hot loop of the timing harness.
immediate(address) = bytes2hex(reinterpret(UInt8,[address]))
function check_direct(f,origin)
    b = Capture.installed(f,(Float64[],),(32,))
    @assert bytes2hex(b.bytes) == "554889e5498b4510488b4010488b0048b8" *
        immediate(origin) * "ffd05dc30f1f00"
    b.origin
end

function check_times(target,origins)
    a = ones(1025)
    helpers = Compare8
    cases = target == "native" ? (helpers.plain,helpers.packed,sum8,packed16) : (helpers.plain,helpers.packed,sum8)
    for f in cases
        @assert precompile(helpers.sample,(typeof(f),Vector{Float64},Int))
    end
    p = Capture.installed(helpers.plain,(a,),(112,))
    s = Capture.installed(sum,(a,),(192,224))
    k = Capture.installed(Base.mapreduce_impl,(identity,Base.add_sum,a,1,1025,1024),(368,464))
    @assert count(r"\bv?addpd\b",k.listing)>0
    @assert occursin("48b8"*immediate(k.origin)*"be01000000b900040000ffd0", bytes2hex(s.bytes))
    for f in cases
        addr = f === helpers.plain ? p.origin : f === helpers.packed ? s.origin : origins[f === sum8 ? "sum8" : "packed16"]
        b = Capture.installed(helpers.sample,(f,a,1),(320,))
        # movabs r14, callee ... mov rdi,r15 / call r14 / movq rax,xmm0 /
        # add r12,rax / dec rbx / jne -19
        loop = target == "native" ?
            "49be"*immediate(addr)*"4531e40f1f40004c89ff41ffd6c4e1f97ec04901c448ffcb75ed" :
            "49be"*immediate(addr)*"0f1f40004c89ff41ffd666480f7ec04901c448ffcb75ed"
        @assert occursin(loop,bytes2hex(b.bytes))
    end
    (p.origin,s.origin,k.origin)
end
const cpu,dir,order = ARGS[1:3]
@assert cpu in ("native","x86-64")
if order == "base"
    for T in (Float64,Float32)
        Base.invokelatest(sum,Compare8.witness(T))
    end
elseif order == "direct"
    Base.invokelatest(ordinary,Compare8.witness(Float64))
    @assert precompile(direct,(Vector{Float64},))
    if cpu == "native"
        @assert precompile(direct_packed,(Vector{Float64},))
    end
else
    error("invalid order")
end
let expected = joinpath(@__DIR__,"../captured",cpu)
    println("Compilation context = ",order)
    origins = capture(dir,expected,cpu == "native")
    function check()
        order == "base" && return check_times(cpu,origins)
        d = check_direct(direct,origins["sum8"])
        cpu == "native" ? (d,check_direct(direct_packed,origins["packed16"])) : d
    end
    sites = check()
    world = environment()
    if order == "base"
        test()
        length(ARGS)==4 && Compare8.report()
        length(ARGS)==4 && cpu == "native" && Layout.report()
    else
        a = Compare8.witness(Float64)
        @assert reinterpret(UInt64,direct(a)) == reference(a)
        println("Direct call on 66 words = ",direct(a))
        if cpu == "native"
            full = zeros(16384)
            for i in eachindex(full)
                full[i] = 1.0
                @assert direct_packed(full) == 1.0
                full[i] = 0.0
            end
            @assert all(iszero,full)
            println("Direct packed call passed 16384 one-hot checks")
        end
    end
    @assert world == environment()
    @assert origins == capture(dir,expected,cpu == "native")
    @assert sites == check()
    println("Caller targets stable")
end
