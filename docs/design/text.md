# Text (M10, #29): strings, `show` and `print` as generic functions, and IO values

**Status.** This is a needs survey (#1997), for M10's four text lines (#29). It changes no code.

The page does three things:
- surveys what Julia 1.14.0-rc1 does (§1) and how far Base's own text files get through Verne
  today (§2), from the Base inventory;
- sets that against what Verne has (§3);
- answers the design question: how the built-in printers become methods of generic functions
  before the prelude exists (§4, §5).

It orders the work into layers, filed as sub-issues of #29 (§7). Julia sources are from
`~/git/julia` at the 1.14.0-rc1 commit `31c5bbd047`, under `base/`. Every quoted output comes
from a probe on 1.14.0-rc1 run under `tools/shell/probe.sh --mem 1G`.

Out of scope: regular expressions, `Printf`, and exceptions (`try`, `throw`, `showerror`), except
where §8 notes how printing meets an uncaught exception. `Vector` and `Memory` belong to the M8
arrays survey (#1996). `Pair` and `Dict` belong to the collections survey (#1999).

## 1. What Julia 1.14 does

### 1.1 The call graph: `print`, `show`, `string`, `repr`

Everything that turns a value into text goes through two generic functions, `print(io, x)` and
`show(io, x)`. Each has a fallback that calls the other one's family, and a type customizes its
text by adding a method to one of them.

| Entry | Its definition in 1.14 | Where |
|---|---|---|
| `print(x)`, `println(xs...)` | `print(stdout, x)`; `println(io, xs...) = print(io, xs..., "\n")` | `coreio.jl:6-11`, SI:77 |
| `print(io, x)` | `lock(io)`; `show(io, x)`; `unlock(io)`; returns `nothing` | SI:32 |
| `print(io, xs...)` | `print(io, xs[i])` for each, under one lock | SI:42 |
| `print(io, ::String)`, `::SubString{String}` | `write(io, s)`: the bytes, unquoted | SI:248 |
| `print(io, ::AbstractChar)`, `::Symbol` | the UTF-8 bytes; the name | `char.jl:306`, `show.jl:303` |
| `print(io, ::Unsigned)` | `print(io, string(n))`: decimal, where `show` gives hex (`0x0f`) | `show.jl:1428` |
| `print(io, ::Float16/32)` | `show(io, x, true, true)`: no `f0`, no `Float16(…)` | R:145 |
| `show(io, x)` | `show_default(io, x)`: `T(f1, f2, …)`, each field by `show` under `:typeinfo => Any` | `show.jl:501-540` |
| `show(io, ::Signed)` | `write(io, string(n))` | `show.jl:1416` |
| `show(io, ::IEEEFloat)` | Ryu's `writeshortest`; `:compact` gives 6 significant digits; the type suffix is dropped when `:typeinfo` already says it | R:128 |
| `show(io, ::AbstractString)` | `print_quoted`: quotes and `escape_string` | SI:194, SI:495 |
| `show(io, ::AbstractChar)` | quoted, escaped | `char.jl:336` |
| `show(io, ::Tuple)` | `show_delim_array(io, t, '(', ',', ')', true)` | `show.jl:1616` |
| `show(io, ::Nothing)`, `::Symbol` | `nothing`; `show_quoted_sym` (`:a`, `:(==)`) | `show.jl:1415`, `show.jl:1619` |
| `show(io, ::MIME"text/plain", x)` | `show(io, x)`, unless the type has its own (arrays, `Dict`, `Char`, functions, ranges) | `multimedia.jl:78` |
| `string(xs...)` | `print_to_string`: an `IOBuffer`, `print` of each, `takestring!` | SI:134, SI:186 |
| `string(n::Integer; base, pad)` | digits by `dec`/`hex`/…; no `IO` | `intfuncs.jl:1101` |
| `string(::IEEEFloat)` | Ryu directly, never typed | R:137 |
| `repr(x; context)` | `sprint(show, x; context)` | SI:286 |
| `sprint(f, args...; context, sizehint)` | `f(IOBuffer or IOContext(buffer, context), args...)`, then `takestring!` | SI:104 |
| `"a$(x)b"` | lowered to `Base.string("a", x, "b")` | probe below |

SI is `base/strings/io.jl`, R is `base/ryu/Ryu.jl`.

So **`print` falls back to `show`, `string` is `print` into a buffer, and `repr` is `show` into a
buffer**. Containers always print their elements with `show`, never with `print`, whatever the
outer call was. The probe shows each customization point's reach, with `P` defining
`show(io, ::P)`, `Q` only `print(io, ::Q)`, and `R` only `show(io, ::MIME"text/plain", ::R)`:

```
julia> struct P; x; end; Base.show(io::IO, p::P) = print(io, "P<", p.x, ">")
julia> println(P(1)); string(P(1)); "a$(P(1))b"; repr(P(1)); println([P(1)]); println((P(1), 2))
P<1>        "P<1>"      "aP<1>b"     "P<1>"      P[P<1>]       (P<1>, 2)
julia> struct Q; x; end; Base.print(io::IO, q::Q) = print(io, "Q-print")
julia> println(Q(1)); string(Q(1)); repr(Q(1)); println([Q(1)])
Q-print     "Q-print"   "Q(1)"       Q[Q(1)]
julia> struct R; x; end; Base.show(io::IO, ::MIME"text/plain", r::R) = print(io, "R-plain")
julia> println(R(1)); repr(R(1)); show(stdout, MIME"text/plain"(), R(1)); println([R(1)])
R(1)        "R(1)"      R-plain      R[R(1)]
```

(Outputs are set side by side here; each was printed on its own line.) A user `show(io, ::T)`
therefore changes `println`, `string`, interpolation, `repr`, and every container that holds a `T`.
A user `print` changes only the first three. The three-argument `show` changes only `display` and
the REPL.

The lowering of interpolation, from `Meta.lower` on 1.14.0-rc1:

```
%1 = Main.x
%2 = Main.y
%3 = Base.string("a", %1, "b", %2)
```

### 1.2 `IOContext` and its keys

`IOContext{IO_t} <: AbstractPipe` (`show.jl:313`) pairs a stream with an `ImmutableDict{Symbol,
Any}`. `get(io, key, default)` reads a key, and any `IO` answers the default. Printing code reads
three keys:

| Key | Who sets it | What it changes | Probe (1.14.0-rc1) |
|---|---|---|---|
| `:compact` | `repr(x; context = :compact => true)`, matrix display, `Dict` display | Floats to 6 significant digits | `repr(1/3, context=:compact=>true)` is `"0.333333"`; `[1/3 2/3]` displays ` 0.333333  0.666667` |
| `:typeinfo` | containers, for their elements; `show_default`, for fields (`Any`) | Drops a type prefix that the container already says | `println(Int8[1, 2])` is `Int8[1, 2]`; `println((Int8(1),))` is `(1,)`; `Float32` elements lose `f0` |
| `:limit` | `display`, the REPL | Arrays elide their middle with `…` | 300 elements show 10, `  …  `, then the last 10 |

`:SHOWN_SET` (cycles), `:displaysize`, `:color` and `:module` exist too. A Verne without `IOContext`
can still answer every program that never sets a key itself, if its built-in container printing
passes `:typeinfo` internally. That is how the builtin printers work today (§3).

### 1.3 IO values

- `stdout` is a typed global, `stdout::IO = Core.stdout` (`coreio.jl:44`), replaced at startup
  by `init_stdio` (`libuv.jl:150`). Its type depends on where the output goes: `Base.PipeEndpoint`
  under a pipe (the probe), `IOStream` for a file, `Base.TTY` for a terminal. A program can see the
  type, so `typeof(stdout)` is a Profile output at best.
- `IOBuffer` is `GenericIOBuffer{Memory{UInt8}}` (`iobuffer.jl:33`, `:133`), a mutable struct
  with `data`, `size`, `ptr`, `mark` and the readable/writable/seekable/append flags.
- `take!(io)` returns the bytes and empties the buffer (`iobuffer.jl:760`). 1.14's
  `takestring!(io)` returns them as a `String` (`iobuffer.jl:838`); `print_to_string` and `sprint`
  use it.
- `write(io, s)` returns the byte count (3 for `"wx\n"`); `print` returns `nothing`.
- Every `print(io, …)` takes `lock(io)`. Verne has no tasks, so the lock is a no-op that must not
  change output.

### 1.4 String functions

`String` is a byte string, indexed by code unit. An index inside a character is an error, and
invalid UTF-8 is a valid `String`. From the probe, with `s = "héllo"`:

```
length(s) = 5     ncodeunits(s) = 6     codeunit(s, 2) = 0xc3
s[2] = 'é'        s[4] = 'l'            s[1:2] = "hé"
s[3]   StringIndexError: invalid index [3], valid nearby indices [2]=>'é', [4]=>'l'
s[9]   BoundsError: attempt to access 6-codeunit String at index [9]
isvalid(s, 3) = false   nextind(s, 2) = 4   prevind(s, 4) = 2   thisind(s, 3) = 2
iterate(s, 2) = ('é', 4)       collect(s) = ['h', 'é', 'l', 'l', 'o']
"a" * 'b' * "c" = "abc"   "ab"^3 = "ababab"   cmp("a", "b") = -1   isless("Z", "a") = true
SubString(s, 1, 4) = "hél" :: SubString{String}     typeof(s[1:2]) = String
split("a,b,,c", ",") = SubString{String}["a", "b", "", "c"]
join(["a", "b"], ", ", " and ") = "a and b"     strip("  x  ") = "x"
replace("abcab", "ab" => "X") = "XcX"   uppercase("héllo") = "HÉLLO"
findfirst("l", s) = 4:4   occursin("ll", s) = true
parse(Int, "4x")  ArgumentError: invalid base 10 digit 'x' in "4x"
parse(Int, "")    ArgumentError: input string is empty or only contains whitespace
tryparse(Int, "x") = nothing     string(255, base = 16) = "ff"   string(5, pad = 3) = "005"
String([0xff, 0x61]) = "\xffa", of length 2
```

Note the `SubString{String}[…]` prefix: `split`'s result has an element type that isn't the
default for its literal, so `show` writes it (`:typeinfo`, §1.2).

### 1.5 Number printing, by type

From the probe, as `repr | string | print`:

```
1.0 | 1.0 | 1.0              1.0e16 | 1.0e16 | 1.0e16      1.23456789e8 | 1.23456789e8 | 1.23456789e8
-0.0 | -0.0 | -0.0           1.0f0 | 1.0 | 1.0             Float16(1.5) | 1.5 | 1.5
0x0f | 15 | 15               0x0001 | 1 | 1                -3 | -3 | -3
1//3 | 1//3 | 1//3           3 + 4im | 3 + 4im | 3 + 4im
```

Floats print by Ryu's shortest round trip. Unsigned integers `show` in hex padded to their width,
and `print` in decimal.

## 2. How far Base's text files get today

The Base inventory (#1992; `docs/design/base-inventory.md`, PR #2095) measured every file of 1.14's
`base/`. These 25 files hold the text machinery: `strings/` (13 files), `show.jl`, `io.jl`,
`iobuffer.jl`, `char.jl`, `intfuncs.jl`, `coreio.jl`, `multimedia.jl` and `ryu/` (5 files).
Together they have 1,672 top-level statements, of which 428 (26%) lower today. None of the files
lowers in full.

| File | Statements | Lower | First stop (line) | Its gap |
|---|---:|---:|---:|---|
| `char.jl` | 77 | 25 | 3 | `using`, `import`, `export`, `public` |
| `coreio.jl` | 23 | 10 | 11 | splatting in calls (`f(xs...)`) |
| `intfuncs.jl` | 116 | 30 | 5 | docstrings |
| `io.jl` | 155 | 33 | 5 | docstrings |
| `iobuffer.jl` | 78 | 34 | 33 | parametric types (`struct S{T}`, `abstract type A{T}`) |
| `multimedia.jl` | 51 | 12 | 3 | modules |
| `ryu/Ryu.jl` | 19 | 4 | 1 | modules |
| `ryu/exp.jl` | 1 | 0 | 1 | methods with `where` (static parameters) |
| `ryu/fixed.jl` | 1 | 0 | 1 | methods with `where` (static parameters) |
| `ryu/shortest.jl` | 2 | 0 | 1 | docstrings |
| `ryu/utils.jl` | 47 | 6 | 1 | `const` globals |
| `show.jl` | 299 | 110 | 3 | `using`, `import`, `export`, `public` |
| `strings/annotated.jl` | 81 | 20 | 3 | `const` globals |
| `strings/annotated_io.jl` | 58 | 13 | 5 | parametric types in a signature (`x::Vector{T}`) |
| `strings/basic.jl` | 92 | 21 | 3 | `using`, `import`, `export`, `public` |
| `strings/cstring.jl` | 46 | 8 | 3 | `using`, `import`, `export`, `public` |
| `strings/io.jl` | 43 | 14 | 5 | docstrings |
| `strings/lazy.jl` | 14 | 11 | 1 | docstrings |
| `strings/search.jl` | 62 | 11 | 3 | docstrings |
| `strings/string.jl` | 71 | 9 | 3 | docstrings |
| `strings/strings.jl` | 8 | 6 | 7 | `using`, `import`, `export`, `public` |
| `strings/stringview.jl` | 47 | 12 | 1 | `const` globals |
| `strings/substring.jl` | 54 | 6 | 3 | docstrings |
| `strings/unicode.jl` | 122 | 14 | 4 | modules |
| `strings/util.jl` | 105 | 19 | 3 | docstrings |


The gaps that stop them are Base's usual ones, in nearly the same order:

| Gap | Text files it stops | Statements it stops | Statements it stops first | Issue |
|---|---:|---:|---:|---|
| docstrings | 21 | 270 | 266 | #2076 |
| methods with `where` (static parameters) | 21 | 175 | 121 | #1519 |
| parametric types in a signature (`x::Vector{T}`) | 20 | 308 | 118 | #2088 |
| type assertions and typed declarations (`x::T`) | 20 | 294 | 71 | #2080 |
| annotation macros (`@inline`, `@inbounds`, `@_*_meta`, …) | 19 | 271 | 185 | #2077 |
| unnamed parameters (`::Type{T}`) | 19 | 249 | 153 | #2078 |
| calls of a parametric type (`Vector{T}(…)`) | 17 | 79 | 14 | #2089 |
| `const` globals | 16 | 112 | 104 | #1867 |
| other macro calls | 16 | 70 | 18 | #1448 |
| calls through a module path (`Base.f(x)`) | 14 | 58 | 11 | #2081 |
| splatting in calls (`f(xs...)`) | 13 | 72 | 17 | #2084 |
| indexed assignment (`a[i] = x`) | 13 | 30 | 1 | #2090 |

Lifting gaps greedily over these files only, eight gaps take them from 428 statements to 1,204
(72%): docstrings, `const`, annotation macros, `x::T`, parametric signature types, unnamed
parameters, `where`, and keyword methods. Even then the files also need `IO` subtypes, `Memory{UInt8}` and parametric structs to *run*.

**The consequence for this page:** Verne can't load Julia's text code before M11, and much of it
not before M9. So printing stays built in for now. As for collections (#1999's survey, `docs/design/collections.md`
§4, PR #2056), the rule is that **a built-in printer transcribes the Julia
method it stands for, closely enough that loading the Julia source later changes no output.** The
layers below are ordered so that each built-in becomes a method of the right generic function
first, and Julia's own source replaces its body later.

## 3. What Verne has

Verne is at origin/main `40a7b86f`.

**Values** (`crates/verne/base/src/values.rt`):
- `Str(Box<Vec<u8>>)` holds any bytes, invalid UTF-8 included (`values.rt:39-42`, `specs.str`).
  Outside `base` a string is made only by `string(bytes)` and read only by `str_bytes`
  (`values.rt:547-563`), so that M8 can move the bytes to its heap (RFC 09, #924).
- `Char(u32)` is Julia's layout: the UTF-8 bytes left-aligned, invalid and overlong forms kept
  (`values.rt:43-45`).
- `StringIndexError`, `InvalidCharError` and `CodePointError` are exception values
  (`values.rt:247-254`).
- `AbstractString`, `String`, `AbstractChar`, `Char` and `Symbol` are builtin types
  (`types/src/builtins.rt:245-255`). There is no `SubString`, no `IO` and no `IOBuffer`.

**String and `Char` operations** (eval's `op_of`, `builtins.rt:557-921`, specs in
`eval/specs/Builtins.antt`). The byte-level ones are proved against `eval/specs/Text.antt`, a
test-for-test transcription of 1.14's `strings/string.jl`, and the `Char` ones against
`Chars.antt` (`char.jl`). Any other operation that receives a string or a character is refused
(`text_refusing`, `builtins.rt:1577`).

| Julia | Verne | Proved against | Lacks against Julia |
|---|---|---|---|
| `length`, `ncodeunits`, `lastindex`, `firstindex` | ops 32, 52, 40, 41 | `Text.antt` | — |
| `codeunit(s, i)`, `codepoint(c)` | ops 58, 59 | `Builtins.antt:1564`, `Chars.antt` | — |
| `s[i]` | op 33, `StringIndexError` inside a character | `Text.antt` (`getindex_in`) | `s[r]` for a range |
| `iterate(s[, i])`, `thisind`, `nextind` | ops 39, 53, 54 | `Text.antt` | `prevind` |
| `isvalid(s, i)` | `text.rt:163`, used only by the CLI's message | `Text.antt` | not callable |
| `*` of strings and characters | op 3, `concat_call` | `Builtins.antt:1368` | — |
| `==`, `isequal`, `<`, `isless` | by bytes; characters by word | `Builtins.antt:1420` | `cmp` |
| `Char(x)`, `c ± n`, `c - d`, `Int(c)`, `UInt8(c)` … | ops 57, 1, 2, 28-29, 60-68 | `Chars.antt` | — |
| `string(xs...)` | op 50, `print_all` into a `Str` | `Builtins.antt:1373` | mutable values refused; `base`, `pad` |
| `repr(x)` | op 51, `show_value` | `Builtins.antt:1378` | `repr(mime, x)`, `context` |
| `^`, `startswith`, `endswith`, `occursin`, `findfirst`, `split`, `join`, `strip`, `replace`, `uppercase`, `lowercase`, `parse`, `tryparse`, `Symbol(s)`, `SubString` | — | — | all missing |

A missing Base name is refused (`Unsupported`), not an `UndefVarError`, because Base exports it
(`eval/specs/Eval.antt:133`).

**Printing** is one pair of host functions over a byte vector, with no dispatch and no `IO`:
- `print_value(out, v)` (`builtins.rt:2575`, `b.print_value`) and `show_value(out, v)`
  (`builtins.rt:2653`, `b.show_elem`). `show_value` differs from `print_value` only for symbols
  (`:x`), strings and characters (quoted and escaped), unsigned integers (hex) and intrinsics. A
  tuple shows its elements. A struct prints as its name and the tuple of its fields.
- `print_all` (`builtins.rt:2565`) serves `print`, `println`, `string` and `*`.
- Leaves in `base` (`base/src/print.rt`, `base/specs/Print.antt`): `print_int`, `print_word` at
  any width, `show_hex`, `print_char` (Julia's `write(io, ::Char)`), and `print_float` over
  `shortest.rt`. That is an exact `Nat` search for the shortest round-trip digits, proved
  (`shortest-in-interval`, `reads-back`), Float64 only. `layout` is Julia's `writeshortest` layout.
- The quoting and escaping of `show(::String)` and `show(::Char)` are `repr_invalid` and
  `repr_char`, in `syntax/src/messages.rt:137,272`. They came from the lexer's error messages.
  #1770 gives Julia's `Char` word, UTF-8 encoding and these escapes one home, and #1901 moves their
  users.
- Types print through `types::show` and `gshow` (#561, #1227). `GShow.antt` models
  `IOContext(io, :unionall_env => var)` as a Reader environment. That is the only `IOContext` in
  the repository.
- Mutable instances are read from the heap before printing (`reflect.rt:896-908`). `string` and
  `repr` of a mutable value are refused.
- Interpolation lowers as 1.14 does, to `Base.string(parts…)` (`linearize.rt:638-647`). On the
  probe `y = "a$(x)b"` the lower driver gives `Base.string(String(a), %1, String(b))`.

**Output** is a trace (`docs/design/machine.md`, RFC 02, #921). A builtin appends to an `out`
vector (`builtins.rt:3256-3265`). `process::printed` emits `Event::Write(Stream::Stdout, bytes)`
(`process.rt:316-323`), and the CLI maps each event to a write as it happens (`cli/src/session.rt`).
The maintainer's decision of 2026-12-25 on #921 says effects are delivered as they happen, through
an observer that the environment chooses. `Stream::Stderr` exists, but no builtin writes to it.
`stdout` and `stderr` aren't values: reading either name is refused.

**Errors** are not printed by a generic `showerror`. The CLI's `render_uncaught`
(`cli/src/lib.rt:905`) writes each exception's text, `StringIndexError`'s included
(`string_index_text`, `cli/src/lib.rt:891`).

**Generic functions.** A program can't write `Base.show(io::IO, x::T) = …`. A qualified name in a
signature is refused (`lower/specs/Desugar.antt:452-457`, #2082), there is no `import`, and there
is no `IO` type. A builtin's value runs its operation by name, without dispatch.
[`dispatch.md`](dispatch.md) says this is observably the same as Julia "because a program can't
extend Base's functions implicitly". **Once a program can add a method to `Base.show`, that
shortcut stops being faithful.** This page's §4 is about what replaces it.

**Tests.**
- About 25 of the 184 conformance programs in `tests/conformance/run/` are about strings and
  characters, and about 7 about printing (`printing`, `floats`, `streams_order`, …).
  `unsupported/repr_mime.jl` is the only refused text program.
- Difftests compare the syntax-level `repr` of strings and characters, `unicode`'s tables, and
  `base`'s number printing (`printi`, `printf`, `xprint`, `xshow`) with rc1. **No eval-level
  generator makes strings** (`tools/typescript/lib/difftest_gens/common.ts`, "Not yet: strings").

**Util cores** for text:
- `utf8`: decoding as Julia groups invalid bytes, and the folds over characters.
- `unicode`: categories, the character classes, `isprint`, `textwidth`, grapheme breaks, all from
  rc1's tables (Unicode 18). There is no case mapping yet (#2000).
- `numtext`: BigFloat's text only. Integer and Float64 `parse`, `tryparse` and `string(n; base,
  pad)` are #2002.
- `nat` and `bigint` have `to_text(base)`.

## 4. The design question: one generic `show`, without the prelude

### 4.1 What has to hold

A user method `Base.show(io::IO, x::T)` has to change, at once, every path that §1.1 lists:
`println(x)`, `print(io, x)`, `string(x)`, interpolation, `repr(x)`, and `show` of every tuple,
struct field and (later) array element that holds a `T`. A user `Base.print(io::IO, x::T)` changes
only the first three. So Verne needs, for `show` and `print` at least:

1. **One method table per function, holding both Verne's built-in methods and the program's.**
   Dispatch picks the most specific, by the rules M7 already has
   ([`dispatch.md`](dispatch.md)). A user method on `T` beats the built-in `show(io::IO, x)`
   fallback only for `T`. Today each builtin has one `Tuple{typeof(f), Vararg{Any}}` entry, and
   "Base's method tables aren't modelled" (`dispatch.md`, "M7's model").
2. **Built-in methods that call generic functions.** `show(io, ::Tuple)` must call `show` on each
   element *through dispatch*, so that a user method on the element's type runs. The same holds for
   `show_default`'s fields, `print`'s fallback to `show`, `print_to_string`'s calls of `print`, and
   `sprint`'s call of its function. Today a builtin is atomic: the evaluators call it and get a value
   back (`s_user_call`'s `invoke`, `eval_ir.rt:1142`). No builtin calls back into a body.
3. **Extending a Base function from Main.** `Base.show(io::IO, x::P) = …` is a method of another
   module's function (#2082), and its signature names `IO` through no path but needs the name
   (`IO` is exported from Base). Calls like `Base.show(io, x)` need module-path calls (#2081).
4. **World age.** Adding a `show` method advances the world, and printing in a later statement sees
   it. This is [`world-age.md`](world-age.md)'s rule, unchanged.

### 4.2 Three ways to give built-in methods callbacks

- **(a) Load Julia's own methods.** Lower `print`, `show`, `string` and `repr` from `base/`. The
  inventory (§2) says this can't happen before M11, so it is the end state, not the plan.
- **(b) Built-in methods whose bodies are IR that Verne writes.** A built-in method that has to call
  back, such as `show(io, ::Tuple)`, gets a `CodeInfo` body, generated once by Rattle code and
  checked by `ir::well_formed`. Its calls are ordinary calls: `show(io, getfield(t, i))` dispatches,
  and both evaluators run it as they run any method. Its leaves stay host operations that never call
  back: writing a decimal integer, a float's shortest digits, a string's quoted escapes. These bodies
  transcribe the Julia methods they stand for (`show_delim_array`, `_show_default`, `print_to_string`)
  in the subset that lowers today, so (a) later replaces them with no change in output.
- **(c) Builtins that return a call.** The machine's step already returns `Called::Call` for a call
  into a body. A builtin could return "call `show(io, x)`, then resume me with the result", as a
  continuation frame on the machine and a recursive call in the recursion. That is new machinery in
  both evaluators, and a new proof obligation for RFC 02's agreement theorem, for every builtin that
  calls back.

**Recommendation: (b).** It needs nothing new in either evaluator, it keeps one call path and one
proof of it, and it is the same shape as (a), with Verne writing the IR that lowering will later
produce from `base/`. Its cost is a generator for each body, and a test that each generated body is
well formed and prints what Julia prints.

### 4.3 The fast path, and why it is safe

Most programs define no `show` or `print` method. For them the generic route is pure overhead: every
element of a printed tuple becomes a dispatched call. So the built-in printer stays, as a fast path.
`print(io, x)` dispatches as usual, but when the method that wins is a built-in one, and *no*
program method of `show` or `print` exists in the current world, it runs today's monolithic printer.

The safety argument is a theorem, not a test: **with only built-in methods in the table, the generic
route and the monolithic printer write the same bytes.** It is provable because the generated bodies
of (b) are written from the same specification as the printer (`b.print_value` and
`b.show_elem`, §3). The first program method of `show` or `print` turns the fast path off for the rest
of the run (a flag on the process, set when the method is defined), so no per-call check is needed.

### 4.4 What dispatch needs

- **Built-in method tables** for `show`, `print`, `string`, `repr`, `write` and `sprint`: each entry
  a signature, from rc1's tables (a new generator in the style of `tools/julia/base_methods.jl`, which
  records operators' closest-candidate lists today), with either a generated `CodeInfo` body or a host leaf. Only the methods whose argument
  types Verne has are entered; a call that reaches no entry is refused, not a `MethodError`, until
  the table is complete for that type.
- **`IO` as an abstract type** under `Any`, with Verne's concrete `IO` types under it (§5.2).
- **Specificity between a user method and a built-in one:** the same `morespecific` M7 already
  implements, run over the merged table.
- **`invoke`-free:** none of Julia's printing paths that this page covers call `invoke`.
- **MethodError text.** A user's call `show(io, x, 1)` that matches nothing should print rc1's
  closest candidates from the merged table, which is #1682's model of Base's tables, narrowed to
  these functions.

### 4.5 The three-argument `show` and `display`

`show(io, ::MIME"text/plain", x)` needs `MIME{Symbol}`, a parametric type with a value parameter
(M9, #1702) and the `MIME"…"` string macro (#1448). Programs reach it only through `display`, the
REPL, and explicit calls. A script's output never goes through it unless the program calls it. So
it comes last (layer X7, #2119), and until then such a call is refused.

## 5. Shared internals

### 5.1 One printer specification, two routes

`b.print_value` and `b.show_elem` are already the specification of what every built-in value
prints. The design keeps them as the single source:
- the fast path (§4.3) *is* today's host printer;
- each host leaf of the method tables (§4.4) is the same specification restricted to one type
  (`show(io, ::Signed)` is `print_int`, `show(io, ::Float64)` is `print_float`, …);
- each generated body (§4.2 (b)) is proved, case by case, to print what the specification prints
  when every call in it reaches a built-in method.

The fast-path theorem then follows by induction on the value. The specification grows a context
argument when `IOContext` arrives (X6): `:typeinfo` (a type or none), `:compact` (a flag) and
`:limit` (a flag). That is the Reader environment `GShow.antt` already uses for type printing,
with one more field each, and facts' Reader laws apply (ADR 0007).

### 5.2 Streams

- **One sink interface** for the three places text goes: a standard stream (an output effect), an
  `IOBuffer` (a heap mutation), and an `IOContext` (its stream, plus keys). Every `write` of bytes
  goes through it. Printing code never knows which one it writes to, as in Julia, where everything
  ends in `unsafe_write`.
- **The standard streams** are values of one builtin concrete type, a subtype of `IO`. Its name
  should be what the reference harness sees. Conformance pipes output, so that is
  `Base.PipeEndpoint` (§1.3), a Profile output. Writes are `Event::Write` on their own `Stream`,
  as `printed` emits them now, so output stays a trace and the observer delivers it as it happens
  (RFC 02).
- **`IOBuffer`** is a mutable value whose state is a byte sequence, a size and a read pointer.
  Writing to it is a heap write, not an effect, so `sprint` and `string` print nothing to the trace,
  as in Julia.

### 5.3 Built-in method tables for Base functions

The tables of §4.4 are a general mechanism: `showerror` (M10's exception lines), `+`, `length` and
the other operators (#1682, which needs Base's method tables for `MethodError`'s closest
candidates) all want it. So it should be built once, in `eval`, as "a Base function's methods: the
built-in entries from a checked-in table, then the program's". `show` and `print` are its first
users, not its only ones.

### 5.4 Generated bodies

The IR bodies of §4.2 (b) are written by Rattle functions that return a `CodeInfo`. They are
checked by `ir::well_formed`, and they are named for the Julia method each transcribes, with its
line in 1.14.0-rc1. The same generator style serves any later built-in that must call back
(`sprint`'s function, `map`, `foreach`). It also serves #1996's iteration protocol, if that
survey finds the same need.

### 5.5 Text cores

The proved cores stay in util, one home each:
- UTF-8 and `Char` words in `utf8` (#1770);
- escapes in `unicode` (moved from `syntax::messages`, #1901);
- classes, width and case in `unicode` (#1757, #2000);
- integer and float text in `numtext` (#2002);
- the shortest float digits in `base::shortest` (Float32 is #1523).

Eval's string functions (§6) are thin wrappers over them, as `text.rt` is over `Text.antt` today.

## 6. String functions, by use

For each: whether it is built in now, built in by a layer here (X3 is #2108, X8 is #2120; "after
X8" is a later layer, filed when its blockers are in), or left for Julia's source (M11).
Also given: the proved core it rests on, and what it waits for. The rule of §2 holds throughout: a
built-in transcribes the 1.14 method, so its outputs and error texts are rc1's.

| Function | Now | Plan | Core | Waits for |
|---|---|---|---|---|
| `s[i]`, `StringIndexError`, `BoundsError` | built in | — | `Text.antt` | — |
| `length`, `ncodeunits`, `codeunit`, `iterate` | built in | — | `Text.antt`, `utf8` | — |
| `thisind`, `nextind` | built in | — | `Text.antt` | — |
| `prevind`, `isvalid(s, i)` | `isvalid` spec only | built in, X8 | `Text.antt` (`thisind_back`) | — |
| `s[r]` for a range | — | built in, X8 | `Text.antt` | ranges of `Int` (have) |
| `*`, `string(xs...)` | built in | through `print`, X3 | `Print.antt` | — |
| `^` | — | built in, X8 | — | — |
| `==`, `isless`, `cmp` | `cmp` missing | `cmp` in X8 | bytes order | — |
| `startswith`, `endswith`, `occursin`, `findfirst`, `findnext` | — | built in, X8 | byte search | `findfirst`'s `UnitRange` (have) |
| `SubString` | — | a view value, `SubString{String}` a declaration of its own, #2199 | — | #1702 for `SubString{T}` |
| `split`, `join` | — | built in, after X8 | — | #1996's `Vector`; #1851 (keywords) |
| `strip`, `lstrip`, `rstrip`, `chop`, `chomp` | — | built in, #2199, each a `SubString{String}` | `unicode::classes` (`isspace`) | the `SubString` value; #1851 for `chars` |
| `replace` | — | built in, after X8 | byte search | #2043 (`=>`) |
| `uppercase`, `lowercase`, `titlecase` | — | built in | `unicode`, case tables | #2000 |
| `lpad`, `rpad`, `reverse` | — | built in, X8 | `unicode::width` for `lpad` | — |
| `escape_string`, `unescape_string` | — | built in, X8 | `unicode` escapes (#1770) | — |
| `parse`, `tryparse` (`Int`, `Float64`) | — | built in | `numtext` | #2002 |
| `string(n; base, pad)` | — | built in | `numtext` | #2002, #1851 |
| `Symbol(s)`, `String(s::Symbol)` | — | built in, X8 | — | — |
| `hash(::String)` | — | built in | `base::hashing` | #2040 (#1999's C1) |
| `textwidth`, `isletter`, `isspace`, … | partly | built in | `unicode` | #1757 |
| regex, `Printf`, `@sprintf` | — | out of scope | — | RFC 09 (#924) for a regex subset |

Two notes:
- **`SubString`** is the first view type. Julia's `split` returns `Vector{SubString{String}}`, and
  rc1 prints that element type (§1.4). A layer that makes `split` return `Vector{String}` would print
  the wrong type. So `split` waits for `SubString` and `Vector`, and only the scalar functions come
  first. `strip`, `lstrip`, `rstrip`, `chop` and `chomp` are views too: `typeof(strip(" a "))` is
  `SubString{String}`, and `strip("a") === "a"` is `false`. A `String` result would answer `===` and
  `typeof` wrongly, so they come with the value (#2199), not in X8.
- **Case mapping** has no table in any crate. #2000 makes one from rc1's `utf8proc` data, by
  `unicode`'s generated run tables.

## 7. The layers

Each layer is one stack, filed as the issue in parentheses, a sub-issue of #29 with its blocked-by
links. Exceptions are not this page's (§8).

1. **X1 (#2106). eval: `IO` values: `stdout` and `stderr`, and `print`, `println`, `show` and
   `write` with an `IO` first argument.**
   - `IO` as an abstract builtin type; one concrete type for the standard streams, named as the
     profile says (`Base.PipeEndpoint` under the reference harness, §5.2); `stdout` and `stderr` as
     values; `print(io, xs...)`, `println(io, xs...)`, `show(io, x)`, `write(io, x)` returning its
     byte count, all through today's printers, with each write an output effect on its stream.
   - Crates: `types`, `eval`, `cli`.
   - Checks: conformance programs that print to `stdout` and `stderr` through the value; the order of
     the two streams as RFC 08 (#923) fixes it.
   - *Blocked by* none.
2. **X2 (#2107). eval and base: `IOBuffer`, `take!`, `takestring!`, `write` and `print` into it,
   and `String(take!(io))`.**
   - The buffer as a mutable host value on the heap; the fields Julia has, read by no program until
     `Memory{UInt8}` exists (M8, #1996), so `fieldnames(IOBuffer)` is refused, as `Dict`'s are
     (#2052).
   - Crates: `base` (the buffer's spec: a byte sequence with `size` and `ptr`), `eval`.
   - Checks: a spec-level proof that `takestring!` after `print`s gives the concatenation; eval
     difftest; conformance.
   - *Blocked by* X1.
3. **X3 (#2108). eval: `string`, `repr` and interpolation as `print` and `show` into a buffer.**
   - `string(xs...)` as `print_to_string`, `repr(x)` as `sprint(show, x)`, and `sprint(f, args...)`
     for `f` among the built-in printers; the outputs rc1 gives for every value kind Verne has,
     including the cases where `print` and `show` differ (unsigned integers, `Float32`, characters,
     strings, symbols, `nothing`).
   - The interpolation wrapper `(string …)` kept (#1508) and lowered to `Base.string`, as rc1 does.
   - Crates: `eval`, `lower` if the call isn't already `Base.string`.
   - Checks: eval difftest of `string`, `repr` and `print` over generated values against rc1.
   - *Blocked by* X2.
4. **X4 (#2109). eval and dispatch: built-in method tables for `show` and `print` (§4.4).**
   - Each function a generic function with its built-in methods: signatures from rc1's tables, each
     with a host leaf; dispatch over the merged table; `MethodError` from it.
   - A generator for rc1's method lists of these functions, in the style of
     `tools/julia/base_methods.jl`.
   - Crates: `eval`, `types` (the `IO` hierarchy in signatures), `tools/julia`.
   - Checks: dispatch difftest of `which(show, (IO, T))` for each value kind; no output changes
     (the full conformance corpus is the check).
   - *Blocked by* X1.
5. **X5 (#2110). eval: user methods of `show` and `print`.**
   - `Base.show(io::IO, x::T) = …` and `Base.print(io::IO, x::T) = …` from Main; the generated IR
     bodies of §4.2 (b) for the methods that call back: `print`'s fallback to `show`, `show` of a
     tuple and `show_default` of a struct, `print_to_string` and `sprint`; the fast path and its
     theorem (§4.3).
   - Crates: `eval`, `lower` (via #2081 and #2082).
   - Checks: the §1.1 probe as conformance programs (`P`, `Q` and `R`); the fast-path theorem;
     eval difftest with a user method on a struct inside a tuple.
   - *Blocked by* X3, X4, #2081, #2082.
6. **X6 (#2114). eval: `IOContext` with `:compact`, `:typeinfo` and `:limit`, and `repr(x;
   context)`.**
   - The value, `get(io, key, default)`, `haskey`, `IOContext(io, k => v, …)`; the built-in printers
     read the three keys as §1.2 says; `sprint(f, x; context)`.
   - Crates: `eval`.
   - Checks: conformance programs for each key; eval difftest of `repr(x; context = :compact =>
     true)` for floats.
   - *Blocked by* X5, #2043 (`Pair`), #1851 (keyword methods, for `repr`'s and `sprint`'s
     `context`).
7. **X7 (#2119). eval: three-argument `show`, `MIME"text/plain"`, and `display`.**
   - `show(io, ::MIME"text/plain", x)` falling back to `show(io, x)`; the built-in `text/plain`
     methods for `Char`, tuples, and the containers Verne has; `display(x)` as `TextDisplay`'s.
   - Crates: `eval`, `lower` (the `MIME"…"` literal).
   - *Blocked by* X5, #1702 (a type with a value parameter), #1448 (or a lowering special case for
     `MIME"…"`), #1853.
8. **X8 (#2120). eval: the string functions of §6 that are missing, as built-ins over util's
   proved cores.**
   - Per §6's table, the scalar ones: `prevind`, `isvalid(s, i)`, `s[r]`, `^`, `cmp`,
     `startswith`, `endswith`, `occursin`, `findfirst`/`findnext`, `lpad`/`rpad`, `reverse`,
     `escape_string`/`unescape_string`, `Symbol(s)`. (This list first had `strip`/`lstrip`/`rstrip`
     and `chop`/`chomp` too, but rc1 returns a `SubString{String}` from each, so they moved to
     #2199, after that value.)
   - The first eval-level difftest generator of strings (`common.ts` has none), invalid UTF-8
     included.
   - Crates: `eval`, `utf8`, `unicode`, `tools/typescript/lib/difftest_gens`.
   - Checks: each function difftested against rc1 over generated strings.
   - *Blocked by* none for the scalar functions. `SubString`, `split`, `join` and `replace` are a
     later layer, filed when #1702, #1996's `Vector`, #2043 and #1851 are in (§6).
9. **X9 (#2121). conformance: the text corpus.**
   - Programs for each of §1's paths: printing every value kind with `print`, `show`, `string`,
     `repr` and interpolation; user methods; buffers; contexts. Move the `unsupported/` programs
     these layers make pass.
   - Crates: `tests/conformance`.
   - *Blocked by* X5, X6, X8.

**Startable first:** X1 and X8. Neither waits on another layer, but both change `eval`, which is
exclusive to #1766 until it lands. **The critical path is X1 → X2 → X3 → X5.** X5 also needs the
two lowering gaps #2081 and #2082, which the Base inventory ranks high for their own sake.

## 8. Where printing meets exceptions, and open questions

- **Uncaught exceptions.** Julia prints an uncaught exception with `showerror(io, e)` and a
  backtrace on `stderr`, after `ERROR: ` (and `LoadError` for a script). `showerror` is another
  generic function that a program can extend, built exactly as `show` (§4). It belongs to M10's
  exception lines (#29's first three), not to this page. X4's method tables should be built so that
  `showerror` can join them with no new mechanism. Until then Verne's error text stays built in, as
  today.
- **`print` inside a user `show` that throws.** Julia's `print(io, x)` unlocks `io` in a `finally`.
  Verne has no tasks, so the lock is a no-op and the `finally` changes nothing that can be seen. X5
  doesn't need `try`.
- **The stream's type is observable.** `typeof(stdout)` depends on where output goes (§1.3). The
  conformance harness pipes output, so the reference answer is `Base.PipeEndpoint`. That makes it a
  Profile output under `fidelity.md`'s classes, and X1 records it there.
- **Strings on the heap.** RFC 09 (#924), adopted as [ADR 0009](../../adr/0009-foreign-surface/README.md), settles `Char`'s layout and one Unicode crate. A `String`
  value in Verne is immutable and compared by bytes (§3). `IOBuffer` (X2) is the first mutable byte
  container. Its heap cell and `Dict`'s (#1999's C8) face the same choice, a new cell kind or a
  `Value` variant, and the two should agree.
- **The fast path's flag.** §4.3 turns the fast path off for good at the first program method of
  `show` or `print`. A finer rule (off only for the types that have one) would keep programs fast
  that define `show` for one type. That is an optimization for later, once it is measured.
- **`show` of a type.** Printing a type value goes through `types`' printer (`gshow`), which is
  outside this page. #1225, #1619 and #1856 track its gaps. X4 enters it as the built-in
  `show(io, ::Type)` method's leaf.
