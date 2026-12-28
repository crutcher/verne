# Read the machine code of sum(A) for a Vector{Float64} and of its kernel, Base.mapreduce_impl, out of this process, and write a listing.
#     julia -O2 --startup-file=no --threads=1 -C x86-64 capture.jl OUT [EXPECTED]        and again with -C native
# With EXPECTED the listing has to be the same. Eight bytes of an address are replaced by a name, after a check of what stands there.
module Capture
using InteractiveUtils

# Only code and read-only constants of this process are read.
function mapped(addr, n, permissions)
    for line in eachline("/proc/self/maps")
        span, perm = split(line)
        perm == permissions || continue
        lo, hi = parse.(Int, split(span, "-"); base=16)
        lo <= addr <= hi - n && return
    end
    error("unexpected mapping for code or constant")
end

function installed(f, args, sizes)
    io = IOBuffer()
    code_native(io, f, typeof(args); dump_module=false, binary=true, debuginfo=:none, syntax=:intel)
    listing = String(take!(io))
    # code_native may compile afresh. Then the header is missing, or the bytes at the address differ.
    header = match(r"^; code origin: ([0-9a-f]+), code size: (\d+)\n", listing)
    header === nothing && error("no live code address")
    origin = parse(Int, header[1]; base=16)
    n = parse(Int, header[2])
    @assert n in sizes
    mapped(origin, n, "r-xp")
    bytes = copy(unsafe_wrap(Vector{UInt8}, Ptr{UInt8}(origin), n))
    (; listing, origin, bytes)
end

function literal(addr, words)
    n = 8 * length(words)
    mapped(addr, n, "r--p")
    @assert addr % n == 0
    for i in eachindex(words)
        @assert unsafe_load(Ptr{UInt64}(addr), i) == reinterpret(UInt64, words[i])
    end
end

# The address in a movabs differs from process to process. Only its eight bytes are replaced, and only if the kernel, or the right
# constants, are there.
function relocate(bytes, args, kernel, avx)
    reg = first(split(args, ", "))
    addr = only(reinterpret(Int64, bytes[3:10]))
    if reg == "rax"
        @assert bytes[1:2] == [0x48,0xb8] && addr == kernel
        label = "@kernel"
    elseif reg == "r8"
        @assert bytes[1:2] == [0x49,0xb8]
        literal(addr, avx ? [0.,-0.,-0.,-0.] : [0.,-0.])
        label = "@blend"
    elseif reg == (avx ? "r10" : "r9")
        @assert bytes[1:2] == [0x49,avx ? 0xba : 0xb9]
        literal(addr, avx ? [-0.] : [-0.,-0.])
        label = "@zeros"
    else
        @assert reg == "rdi" && addr == typemax(Int)-1
        return bytes2hex(bytes), args
    end
    bytes2hex(bytes[1:2]) * label, "$reg, $label"
end

function rows(body, kernel, avx, wrapper)
    io = IOBuffer()
    pc = 0
    targets, starts, refs = Int[], Int[], String[]
    for m in eachmatch(r"(?m)^; ([0-9a-f]+): ([0-9a-f ]+)(?:#.*)?\n\t([^\n]+)", body.listing)
        @assert (body.origin + pc) % 65536 == parse(Int, m[1]; base=16)
        bytes = hex2bytes(replace(m[2], " " => ""))
        next = pc + length(bytes)
        @assert bytes == body.bytes[pc+1:next]
        push!(starts, pc)
        fields = split(strip(first(split(m[3], '#'))); limit=2)
        op = first(fields)
        args = length(fields) == 1 ? "" : fields[2]
        hex = bytes2hex(bytes)
        if op == "movabs"
            @assert length(bytes) == 10
            hex, args = relocate(bytes, args, kernel, avx)
            occursin('@', args) && push!(refs, last(split(args, ", ")))
        elseif startswith(op, "j")
            @assert length(bytes) in (2, 5, 6)
            offset = length(bytes) == 2 ? reinterpret(Int8, last(bytes)) :
                     only(reinterpret(Int32, bytes[end-3:end]))
            @assert args == "L" * string(next + offset)
            push!(targets, next + offset)
        end
        print(io, pc, '\t', hex, '\t', op)
        isempty(args) || print(io, '\t', args)
        println(io)
        pc = next
    end
    @assert pc == length(body.bytes) && all(in(starts), targets)
    @assert refs == (wrapper ? ["@kernel"] : ["@kernel", "@kernel", "@blend", "@zeros"])
    String(take!(io))
end

function capture(dir, expected=nothing)
    @assert VERSION == v"1.14.0-rc1" && Sys.ARCH == :x86_64 && Sys.islinux()
    @assert Base.JLOptions().opt_level == 2
    @assert rounding(Float64) == RoundNearest && !get_zero_subnormals()
    # A direct call from here would compile the kernel together with code_native, which is at level 1. See caller.jl.
    a = ones(1025)
    @assert Base.invokelatest(sum, a) == 1025.0
    args = (identity, Base.add_sum, a, 1, 1025, 1024)
    @assert Base.invokelatest(Base.mapreduce_impl, args...) == 1025.0
    kernel = installed(Base.mapreduce_impl, args, (368,464))
    wrapper = installed(sum, (a,), (192,224))
    avx = length(kernel.bytes) == 464
    @assert length(wrapper.bytes) == (avx ? 224 : 192)
    mkpath(dir)
    for (name, body) in (("kernel",kernel), ("sum",wrapper))
        text = rows(body, kernel.origin, avx, name == "sum")
        if expected !== nothing
            read(joinpath(expected, name * ".txt"), String) == text ||
                error("installed $name differs from expected listing")
        end
        write(joinpath(dir, name * ".txt"), text)
        write(joinpath(dir, name * ".bin"), body.bytes)
        println(name, " ", length(body.bytes), " live bytes, ", count(==('\n'), text), " instructions")
    end
    nothing
end
end

if abspath(PROGRAM_FILE) == @__FILE__
    Capture.capture(ARGS...)
end
