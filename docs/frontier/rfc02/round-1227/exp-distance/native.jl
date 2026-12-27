# Get the installed method's disassembly. The default code_native can
# compile fresh code. A fresh listing has no origin and is rejected here.
using InteractiveUtils
@assert VERSION == v"1.14.0-rc2" && Sys.ARCH == :x86_64 && Sys.islinux()
@assert rounding(Float64) == RoundNearest && !get_zero_subnormals()
@assert exp(reinterpret(Float64, 0xc086232bdd7e3708)) === reinterpret(Float64, 0x000ffffff90b947e)
io = IOBuffer()
code_native(io, Base.exp, (Float64,); dump_module=false, binary=true, debuginfo=:none, syntax=:intel)
listing = String(take!(io))
header = match(r"^; code origin: ([a-f0-9]+), code size: (\d+)", listing)
@assert header !== nothing
origin = parse(Int, header[1]; base=16)
size_bytes = parse(Int, header[2])
@assert size_bytes == 352

# Only read code and constants in this Julia process's read-only system
# image mappings. The table base is formed by a lea and a signed offset.
function regions()
    image = unsafe_string(Base.JLOptions().image_file)
    result = Tuple{Int,Int,String}[]
    for line in eachline("/proc/self/maps")
        endswith(line, " " * image) || continue
        span, perm = split(line)
        lo, hi = parse.(Int, split(span, "-"); base=16)
        push!(result, (lo, hi, perm))
    end
    result
end
const ranges = regions()
function check_span(address, n, perm)
    @assert any(low <= address <= high - n && p == perm for (low, high, p) in ranges)
end
function literal(address)
    check_span(address, 8, "r--p")
    @assert address % 8 == 0
    unsafe_load(Ptr{UInt64}(address))
end
function inspect()
    check_span(origin, size_bytes, "r-xp")
    code = unsafe_wrap(Vector{UInt8}, Ptr{UInt8}(origin), size_bytes)
    pc = 0
    base = 0
    loaded = false
    for m in eachmatch(r"(?m)^; ([0-9a-f]+): ([0-9a-f ]+)(?:#.*)?\n\t([^\n]+)", listing)
        @assert (origin + pc) % 65536 == parse(Int, m[1]; base=16)
        bytes = hex2bytes(replace(m[2], " " => ""))
        next = pc + length(bytes)
        @assert bytes == code[pc+1:next]
        op = replace(m[3], '\t' => ' ')
        ref = match(r"\[rip ([-+]) (\d+)\]", op)
        if ref !== nothing
            off = parse(Int, ref[2]) * (ref[1] == "+" ? 1 : -1)
            @assert only(reinterpret(Int32, bytes[end-3:end])) == off
            address = origin + next + off
            if startswith(op, "lea ")
                @assert pc == 35 && op == "lea rcx, " * ref.match
                base = address
                op = "lea rcx, base"
            else
                if startswith(op, "movapd ")
                    check_span(address, 16, "r--p")
                    @assert address % 16 == 0
                end
                value = literal(address)
                op = replace(op, ref.match => "0x" * string(value; base=16, pad=16))
            end
        elseif pc == 89
            @assert startswith(op, "movabs rsi, ") && base != 0
            offset = parse(Int, split(op)[end])
            @assert only(reinterpret(Int64, bytes[end-7:end])) == offset
            table = base + offset
            words = ntuple(i -> literal(table + 8*(i-1)), 256)
            @assert words == Base.Math.J_TABLE
            data = read("src/Words.antt", String)
            @assert collect(words) == [parse(UInt64, m.match) for m in eachmatch(r"0x[0-9a-f]{16}", data)]
            loaded = true
        elseif startswith(op, "j")
            @assert length(bytes) == 2
            @assert split(op)[2] == "L" * string(next + reinterpret(Int8, last(bytes)))
        end
        println(pc, " ", op)
        pc = next
    end
    @assert loaded && pc == size_bytes
end
inspect()
