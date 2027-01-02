// The laws' statements as a Julia program: each law's function is called on the edge values of every type, and its
// answer compared with the law's result, computed in `BigInt`. So a law can't say something that Julia doesn't do.
import { type Kind, type Law, type Only, operator, params, symbol } from "./evaluate";
import { type V, vJ } from "./terms";

const kindJ: Record<Kind, string> = { T: ":T", type: ":Type", int64: ":Int64", bool: ":Bool", chr: ":Char", missing: "missing", core: "Core", ifelse: "QuoteNode(:ifelse)", sizeof: "QuoteNode(:sizeof)" };
const row = (name: string, f: string, args: Kind[], only: Only | undefined, result: V, fits: string[] = []) =>
  `law(${JSON.stringify(name)}, ${f}, (${args.map(k => kindJ[k]).join(", ")},), ${only ? ":" + only : ":all"}, (T, ${args.map((_, i) => params[i]).join(", ")}) -> ${vJ(result)}${fits.filter(n => n.endsWith("'")).map(n => `, ${params.indexOf(n[0]!) + 1}`).join("")})`;

/** The built-in functions that have a law for every process (Operators.antt, Builtins.antt), by the shapes of arguments that the generator knows. */
function builtinRows(): string[] {
  const shapes: Kind[][] = [["T"], ["int64"], ["bool"], ["T", "T"], ["T", "int64"], ["int64", "T"], ["bool", "bool"], ["chr", "chr"], ["bool", "T", "T"], ["bool", "bool", "bool"], ["bool", "chr", "chr"]];
  const out: string[] = [];
  for (const f of ["<", "<=", "==", "!", "+", "-", "*", "&", "~", "add_int", "sub_int", "mul_int", "neg_int", "ctpop_int", "ctlz_int", "cttz_int", "flipsign_int", "core.tuple", "Core.ifelse"])
    for (const args of shapes) {
      const said = operator(f, args.map((k, i) => symbol(k, params[i]!)), "p", () => "a");
      const own = /_int$/.test(f) ? `Core.Intrinsics.${f}` : f.toLowerCase().startsWith("core.") ? `Core.${f.slice(5)}` : `getglobal(Base, Symbol("${f}"))`;
      if (said && !said.need) out.push(row(`built-in ${f}(${args.join(", ")})`, own, args, f === "flipsign_int" ? "signed" : undefined, said.res));
    }
  return out;
}

export const juliaText = (laws: Law[]): string => `# Written by families.ts: the laws of prelude_laws' families, asked of Julia.
const types = (Int8, Int16, Int32, Int64, Int128, UInt8, UInt16, UInt32, UInt64, UInt128)
bitwidth(T) = 8 * sizeof(T)
# The value of \`T\` that holds \`z\` modulo 2^width; no \`%\` of Julia's own.
function wrap(T, z)
    m = mod(big(z), big(2)^bitwidth(T))
    T(T <: Signed && m >= big(2)^(bitwidth(T) - 1) ? m - big(2)^bitwidth(T) : m)
end
word(c) = reinterpret(UInt32, c)
bits(z, n) = digits(mod(big(z), big(2)^n); base = 2, pad = n)
word_ones(z, n) = big(sum(bits(z, n)))
word_trailing(z, n) = big(something(findfirst(==(1), bits(z, n)), n + 1) - 1)
word_leading(z, n) = big(n - something(findlast(==(1), bits(z, n)), 0))
function edges(T)
    lo, hi = big(typemin(T)), big(typemax(T))
    mid = div(hi, 3) # 0101...
    sort!(unique!(T.(filter(z -> lo <= z <= hi, [lo, lo + 1, lo + 2, -mid, big(-128), big(-3), big(-2), big(-1), big(0), big(1), big(2), big(3), big(7), big(64), big(127), big(128), mid, hi >> 1, (hi >> 1) + 1, hi - 1, hi]))))
end
const chars = ['\\0', 'a', 'b', '\\x7f', '\\u80', 'é', '\\u7ff', '\\u800', '\\uffff', '\\U10000', '\\U10ffff', "\\xff"[1], "\\xc3"[1]]
samples(k, T) = k === :T ? edges(T) : k === :Type ? [T] : k === :Int64 ? edges(Int64) : k === :Bool ? [false, true] : k === :Char ? chars : [k isa QuoteNode ? k.value : k]
math(v) = v isa Integer && !(v isa Bool) ? big(v) : v
const asked, wrong = Ref(0), Ref(0)
function ask(name, f, vs, want)
    got = try f(vs...) catch e; e end
    asked[] += 1
    (got === want)::Bool || ((wrong[] += 1) <= 40 && println("WRONG ", name, " at ", repr(vs), ": Julia ", repr(got), ", the law ", repr(want)))
end
# \`within\`: the places of the arguments that have to be in \`T\`'s range too.
function law(name, f, kinds, only, result, within...)
    family = any(k -> k === :T || k === :Type, kinds)
    for T in (family ? types : (Int64,))
        only === :signed && !(T <: Signed) && continue
        only === :unsigned && !(T <: Unsigned) && continue
        (only === :int64 && T !== Int64 || only === :sized && T === Int64) && continue
        for vs in Iterators.product((samples(k, T) for k in kinds)...)
            all(i -> typemin(T) <= vs[i] <= typemax(T), within) || continue
            ask(name, f, vs, result(T, map(math, vs)...))
        end
    end
end
${laws.map(l => row(`${l.m.f}(${l.m.args.join(", ")})`, `getglobal(Base, Symbol("${l.m.f}"))`, l.m.args, l.m.only, l.result, l.fits)).join("\n")}
const base = ${laws.length}
${builtinRows().join("\n")}
for F in types, T in types, x in edges(F)
    ask("%(::$F, $T)", %, (x, T), wrap(T, x))
end
# The laws of FamilyTypes: what a type and a conversion between two types give.
for F in types, x in edges(F)
    ask("typeof(::$F)", typeof, (x,), F)
    ask("typeassert(::$F)", Core.typeassert, (x, F), x)
    ask("Integer(::$F)", Integer, (x,), x)
    ask("Core.sizeof(::$F)", Core.sizeof, (x,), bitwidth(F) ÷ 8)
    with_int = bitwidth(F) >= 64 ? F : F <: Signed ? Int64 : UInt64
    ask("rem(::$F, 2)", rem, (x, 2), wrap(with_int, x < 0 ? -mod(-big(x), 2) : mod(big(x), 2)))
    for T in types
        ask("isa(::$F, $T)", isa, (x, T), F === T)
        typemin(T) <= x <= typemax(T) || continue
        ask("convert($T, ::$F)", convert, (T, x), wrap(T, x))
        ask("$T(::$F)", T, (x,), wrap(T, x))
    end
end
println(base, " laws of Base's methods, ", ${builtinRows().length}, " of built-in functions, one of \`%\` and eight of types and conversions: ", asked[], " calls, ", wrong[], " wrong")
exit(wrong[] == 0 ? 0 : 1)
`;
