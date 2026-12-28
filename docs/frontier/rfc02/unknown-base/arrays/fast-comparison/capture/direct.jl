# The ordered kernel: the plain loop of 240 bytes that ../../native-sum/README.md warns of. In a process that has the
# packed kernel for sum(a) already, fallback gets this one with a function of its own in place of identity.
module Direct
using ..Capture

# It has a type of its own, so Julia compiles Base.mapreduce_impl for it once more.
fidentity(x::Float64) = x
function fallback(a::Vector{Float64})
    isempty(a) && return 0.0
    Base.mapreduce_impl(fidentity, Base.add_sum, a, 1, length(a), 1024)
end

# Every byte has to be the same, and the three addresses have to be that of this kernel.
function verify(cpu, name, body, kernel)
    pc, calls = 0, 0
    for line in eachline(joinpath(@__DIR__, "../captured", cpu, "ordered", name * ".txt"))
        fields = split(line, '\t')
        @assert parse(Int,fields[1]) == pc
        if fields[2] == "48b8@kernel"
            calls += 1
            bytes = [0x48, 0xb8, reinterpret(UInt8,[kernel])...]
        else
            bytes = hex2bytes(fields[2])
        end
        @assert bytes == body.bytes[pc+1:pc+length(bytes)]
        pc += length(bytes)
    end
    @assert pc == length(body.bytes)
    @assert calls == (name == "sum" ? 1 : 2)
end

function audit(cpu, f, g, a)
    @assert VERSION == v"1.14.0-rc1" && Sys.ARCH == :x86_64 && Sys.islinux()
    @assert cpu in ("native", "x86-64") && Base.JLOptions().opt_level == 2
    @assert rounding(Float64) == RoundNearest && !get_zero_subnormals()
    args = (g, Base.add_sum, a, 1, length(a), 1024)
    k = Capture.installed(Base.mapreduce_impl, args, (240,))
    verify(cpu, "kernel", k, k.origin)
    if f === fallback
        w = Capture.installed(f, (a,), (64,))
        verify(cpu, "sum", w, k.origin)
    else
        # Julia's own sum(a), in a process that has only this kernel. Then sum is the one from native-sum, with another address.
        @assert f === sum && g === identity
        w = Capture.installed(sum, (a,), cpu == "native" ? (224,) : (192,))
        listing = Capture.rows(w, k.origin, cpu == "native", true)
        @assert listing == read(joinpath(@__DIR__, "../../native-sum/captured", cpu, "sum.txt"),String)
    end
    nothing
end

function sample()
    a = zeros(66)
    a[3], a[4], a[35] = 0x1p54, 1.0, -0x1p54
    a
end
# The same check again, without an addition.
recheck(cpu) = audit(cpu, fallback, fidentity, sample())

function install(cpu)
    a = sample()
    @assert fallback(a) == 0.0
    @assert Base.mapreduce_impl(fidentity, Base.add_sum, a, 1, length(a), 1024) == 0.0
    audit(cpu, fallback, fidentity, a)
    fallback
end
function ordinary(cpu)
    a = sample()
    @assert sum(a) == 0.0
    @assert Base.mapreduce_impl(identity, Base.add_sum, a, 1, length(a), 1024) == 0.0
    audit(cpu, sum, identity, a)
    println(cpu, " direct sum wrapper and 240-byte scalar kernel matched")
end
end
