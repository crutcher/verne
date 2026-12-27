# Compare an Int view with views of the same bytes indexed by UInt and Int128.
# An operation outside its input domain must at least fail the same way.
module Views
using Base: StringView

function observe(f, v)
    try
        x = f(v)
        # StringView deliberately exposes the original vector through codeunits.
        f === codeunits && return collect(x)
        return x isa AbstractString ? String(x) : x
    catch e
        e isa InterruptException && rethrow()
        return typeof(e)
    end
end

function compare()
    raw = (x -> isvalid(String,x), isascii, String, bytes2hex, hex2bytes,
           x -> transcode(UInt16,x), x -> transcode(UInt32,x), Base.byte_string_classify)
    text = (sizeof, ncodeunits, isempty, length, lastindex, firstindex, isvalid,
            isascii, reverse, collect, x -> map(identity,x), chomp, chop, lstrip,
            rstrip, x -> write(IOBuffer(),x), string, String, hash, uppercase,
            lowercase, titlecase, first, last, Symbol, SubString, codeunits,
            x -> replace(x,'a'=>'b'), x -> cmp(x,x), x -> findfirst("a",x))
    total = differences = 0
    for s in ("aå\r\n", "012345", "", "abc\xc3", "a"^1600 * "λ")
        bytes = Vector{UInt8}("z" * s * "z")
        for (wrap, ops) in ((identity,raw), (StringView,text)), f in ops
            expected = observe(f, wrap(view(bytes, 2:length(bytes)-1)))
            for T in (UInt, Int128)
                total += 1
                result = observe(f, wrap(view(bytes, T(2):T(length(bytes)-1))))
                typeof(result) === typeof(expected) && isequal(result,expected) && continue
                differences += 1
                differences <= 8 && println("bytes=", sizeof(s), " ", wrap, " ", f,
                    " ", T, " ", typeof(expected), " vs ", typeof(result))
            end
        end
    end
    println("View differences: ", differences, "/", total)
    return differences
end

# Compare the chunking logic to the same transition table run one byte at a
# time. This does not test the correctness of the transition table itself.
function chunks()
    count = 0
    for n in (0,1,2,253,254,255,256,257,511,512,1023,1024,1533,1534,1535,1536,1537,2047,2048,4095,4096)
        for s in ("", "ß", "ά", "🌿", "\xf0\x80\x80", "\xff", "\xc2", "\xed\xa0\x80", "🌿å", "🌿\xe3\x80")
            for suffix in ("", "x", "x"^512, "x"^1024 * "ß", "\x80", "\x80\x80")
                bytes = Vector{UInt8}("x"^n * s * suffix)
                state = foldl(Base._utf_dfa_step, bytes; init=Base._UTF8_DFA_ASCII)
                expected = state == Base._UTF8_DFA_ASCII ? 1 : state == Base._UTF8_DFA_ACCEPT ? 2 : 0
                for T in (Int, UInt, Int128)
                    v = view(bytes, T(1):T(length(bytes)))
                    @assert expected === Base.byte_string_classify(v) (T,n,s,suffix,expected)
                    count += 1
                end
            end
        end
    end
    println("Chunk comparisons: ", count)
end
end

let differences = Views.compare()
    if "--check" in ARGS
        @assert differences == 0
        Views.chunks()
    end
end
