# The oracle of tools/typescript/src/difftest.ts: reads `op a b ...` lines with operands in hex, and writes each
# result as Julia gives it, in the drivers' format. The operations come from the crate's file:
#
#   julia oracle.jl nat.jl < cases
#
# A crate's file defines `OPS`, a Dict from each operation's name to a function of its operands, as
# `BigInt`s. A function may return `:error` where the driver reports an error.

# A case's text, or its bytes, from the integer difftest.ts encodes them in (big-endian, as each table
# reads its operands). Every table may use these: they come before its `include`.
bytes_of(t) = iszero(t) ? UInt8[] : UInt8.(reverse(digits(t, base = 256)))
text_of(t) = String(bytes_of(t))
# A word's bits as a `Float64` (#1773: base's and eval's tables both read floats so).
f64(w) = reinterpret(Float64, UInt64(w))

include(ARGS[1])

const RAW = isdefined(Main, :RAW_OPERANDS) && RAW_OPERANDS

show_result(x::Bool) = x ? "1" : "0"
show_result(x::Integer) = string(x, base = 16)
show_result(x::Symbol) = string(x)
show_result(x::AbstractString) = x

# A line `end` ends a batch: it is answered with `end`, so that one process serves a whole run. Each
# answer is flushed, so that difftest's watchdog can tell which case Julia is still on.
for line in eachline(stdin)
    words = split(line)
    isempty(words) && continue
    if words[1] == "end"
        println("end")
        flush(stdout)
        continue
    end
    f = get(OPS, words[1], nothing)
    if f === nothing
        println("unknown")
        continue
    end
    # A table that sets `RAW_OPERANDS` reads its operands' hex itself (types.jl, #1657).
    args = RAW ? String.(words[2:end]) : [parse(BigInt, w, base = 16) for w in words[2:end]]
    println(show_result(f(args...)))
    flush(stdout)
end
