# Parsing and strings

<!-- Printed by tools/typescript/src/rules.ts from tools/typescript/lib/rules_table.ts: change the table, not this page. -->

Part of [the rulebook of Julia](README.md), which says what the verdicts mean.

**The line that closes a triple-quoted string counts towards its indentation.**
*promised* · Exact · Verne agrees

```julia
s = """
    a
    b
  """
println(s == "  a\n  b\n")
# true
```

The letters start after four spaces, the closing quotes after two. Only two spaces come off each line.
Other lines of just spaces or tabs don't get a vote
([triple quotes](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/strings.md#L625)).

**The imaginary unit must end the number, even when there's no real part.**
*a bug* · [#2855](https://github.com/crutcher/verne/issues/2855) · Exact · Verne refuses it so far ([#2612](https://github.com/crutcher/verne/issues/2612))

```julia
println(tryparse(Complex{Int}, "3ixyz"))
# nothing; 1.14.0-rc1 and rc2: 0 + 3im
```

The [grammar](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/base/parse.jl#L8) allows `3i`, `3j` and `3im`. None of those spellings
takes another letter after the unit. Julia accepts just the prefix and discards `xyz`.

**A string search can't end halfway through a character.**
*a bug* · [#2854](https://github.com/crutcher/verne/issues/2854) · Exact · Verne is right ([case 0013](../../variants/0013-string-search.md))

```julia
println(findnext("a\xce", "aα", 1))
# nothing; 1.14.0-rc1 and rc2: 1:2
```

The [slice at the match](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/base/strings/search.jl#L492) must equal the pattern.
The byte `0xce` begins the two-byte letter α. A slice ending at index 2 includes the whole
letter. The pattern has only its first byte.

**A view of a string can serve as the filename of code read from memory.**
*a bug* · [#3406](https://github.com/crutcher/verne/issues/3406) · Exact · Verne refuses it so far ([#2355](https://github.com/crutcher/verne/issues/2355))

```julia
name = SubString("abc", 2)
try
    println(include_string(Main, "1", name))
catch e
    println(typeof(e))
end
# 1; 1.14.0-rc1 and rc2: TypeError
```

[`include_string`](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/base/loading.jl#L3662) takes an `AbstractString` for both the source and
the filename. A [view](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/base/strings/substring.jl#L50) meets that contract. Copying it to
a `String` should make no difference. 1.10 and 1.13 print 1.

**An array inside a command word makes one word per element, each with the same prefix.**
*promised* · Exact · Verne refuses it so far ([#2060](https://github.com/crutcher/verne/issues/2060))

```julia
xs = ["one", "two"]
println(`echo pre$xs`[3])
# pretwo
```

The [interpolation](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/running-external-programs.md#L154) makes three words,
`echo`, `preone` and `pretwo`. The program reads the third one without running the command.
Even a space inside an element stays in its word.

**A line of only spaces doesn't change the indentation of a triple-quoted string.**
*a bug* · [#3040](https://github.com/crutcher/verne/issues/3040) · Exact · Verne is right ([case 0014](../../variants/0014-blank-indentation.md))

```julia
s = """
    x
 
    y"""
println(repr(s))
# "x\n \ny"; 1.14.0-rc1 and rc2: "   x\n\n   y"
```

The line between has one space. The manual leaves such lines out when it takes the common indentation
([strings](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/strings.md#L626)), so four spaces go, and that line, which doesn't start with
them, stays. Every version since 1.10 takes one.

**A string is indexed by bytes, and not every byte starts a character.**
*promised* · Exact · Verne agrees

```julia
s = "αx"
println(codeunit(s, 2))
try
    println(s[2])
catch
    println("s[2] throws")
end
# 177, then s[2] throws
```

`α` takes two bytes. `codeunit` reads any byte. `s[2]` asks for the character that starts at byte 2, and
none does, so it throws a `StringIndexError` rather than give a part of `α`
([strings](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/strings.md#L18)).

**A `Char` converts to a number exactly when it has a code point.**
*promised* · Exact · Verne agrees

```julia
println(Int('\ud800'))
try
    println(Int('\xff'))
catch
    println("Int('\\xff') throws")
end
# 55296, then Int('\xff') throws
```

`'\ud800'` is a surrogate, which stands for no character, but it has a code point. `'\xff'` holds a byte
that no UTF-8 text has. It's still a `Char`, and it has no number
([characters](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/strings.md#L48)).

**Interpolation calls `Base.string`, whatever `string` means around it.**
*promised* · Exact · Verne agrees

```julia
let string = x -> "local", x = 2
    println(("$x", string(x)))
end
# ("2", "local")
```

The manual says that a literal with `$` is rewritten to a call of `string`
([interpolation](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/strings.md#L548)). It's `Base`'s function: only the call that is written
out reaches the local one.

**`string(x)` has the text of `x`, but needn't be `x`.**
*promised* · Exact · Verne agrees

```julia
s = SubString("abc", 2)
println((string('α') === 'α', string(s) == s, string(s) === s))
# (false, true, false)
```

The manual calls `string` the identity for strings and characters
([interpolation](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/strings.md#L589)). It means the text. A `Char` or a `SubString` comes
back as a new `String`.

**`firstindex` of an empty string is 1, an index that the string doesn't have.**
*promised* · Exact · Verne agrees

```julia
println((firstindex(""), isvalid("", 1), lastindex("")))
# (1, false, 0)
```

The manual says that `firstindex` is always 1 for strings
([functions](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/strings.md#L767)). An empty string has nothing there, and `lastindex` gives
0.

**`iterate` from a byte inside a character may give a piece of it.**
*free* · Profile · Verne agrees

```julia
println(iterate("αβ", 2))
# ('\xb1', 3)
```

Byte 2 is the second byte of `α`. Indexing there throws, but `iterate` returns a `Char` made of that byte.
Its docstring lets it assume that the index starts a character
([`iterate`](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/base/strings/basic.jl#L152)).

**A keyword can be a variable's name when it's written `var"else"`.**
*promised* · Exact · Verne agrees

```julia
var"else" = 1
println(var"else" + 1)
# 2
```

The manual says that the keywords are the only names that are disallowed
([variable names](https://github.com/JuliaLang/julia/blob/ca0c5c992f978e223b91217c95ee1c758f5b1eba/doc/src/manual/variables.md#L139)). `var"…"` makes a name of any text, a keyword
too.
