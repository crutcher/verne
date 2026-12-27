import { test } from "./driver";

// Keep the operation and argument order from each original assertion.
// With both test characters present as raw bytes, does a character
// search distinguish the one that starts inside another character?
const search = (n: number) => test("strings/search", n).split(" == ")[0];
const occurs = (needle: string) => search(398).replace("'o'",needle).replace('"foo"',"pair");
export const searches = `
function survey()
    misses = zeros(Int,8)
    n = 0
    for a in 0xc0:0xf7, b in 0x80:0xbf
        n += 1
        A,B = only(String(UInt8[a])),only(String(UInt8[b]))
        pair = String(UInt8[a,b])
        @assert A != only(pair) != B
        left = String(UInt8[a,b,a])
        right = String(UInt8[b,a,b])
        rev = String(UInt8[b,a])
        gap = String(UInt8[a,0x78,b])
        results = (
           () -> ${search(50).replace("'H', str","A, left")} == 3,
           () -> ${search(86).replace("'H', str","B, right")} == 1,
           () -> !${occurs("A")},
           () -> !${occurs("B")},
           () -> !${test("strings/basic",82).replace(`"abcd", 'a'`,"pair, A")},
           () -> !${test("strings/basic",92).replace(`"abcd", 'd'`,"pair, B")},
           () -> collect(Iterators.reverse(rev)) == reverse(collect(rev)),
           () -> collect(Iterators.filter(!isvalid,gap)) == filter(!isvalid,collect(gap))
        )
        for (i,observe) in enumerate(results)
            d = try
                observe() ? nothing : false
            catch e
                e isa InterruptException && rethrow()
                typeof(e)
            end
            if d !== nothing
                misses[i] == 0 && println("first difference ", (i,a,b,d))
                misses[i] += 1
            end
        end
    end
    println("search and iterators, each of ",n,": ",misses)
end
survey()
`;
