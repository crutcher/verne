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
