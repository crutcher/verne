# Base methods 8–14

These are the next seven methods in the draw. Words denote unsigned bit
patterns. A vector needs a [valid window](../src/LotWindow.antt) with
separate header and storage objects. [Capacity](../src/Capacity.antt)
includes the prefix, the elements and all spare cells. Nine times that
total must be below 2⁶³. Read-only calls must preserve the input.
For empty vectors the proofs reach the [throw and its next step](../src/Paths.antt).
The caller may catch the exception. The proofs leave further unwinding open.

## Predictions before running

8. `lcm(b::Bool, n::Int64)` returns zero for false, including at the least
   Int64. For true it returns the magnitude of n, except that the least
   Int64 raises OverflowError.
9. `evalpoly(x::Int64, p::Vector{Int64})` starts at the last coefficient.
   Visit the others in reverse order, multiplying the accumulator by x
   and adding the coefficient modulo 2^64. Empty raises BoundsError.
10. `minimum(a::Vector{Int64})` returns the least element in signed order.
    Empty raises ArgumentError.
11. `x - y` on Char returns the signed difference of decoded values. Decode
    left first. For a first byte below 128 take that byte even with stray
    low bits. Otherwise reject malformed input with InvalidCharError.
    Strip the leading ones and trailing zero bytes, then pack the payloads
    at six-bit intervals. Overlong and surrogate values are allowed.
12. `argmax(a::Vector{Int64})` returns the one-based index of the first
    largest signed element. Empty raises ArgumentError.
13. `n +% c` on Int64 and Char uses the same decoder. With an ASCII first
    byte, add n modulo 2^64. Otherwise first convert n exactly to Int32
    and add in 32 bits. Convert the signed sum exactly to UInt32. Failed
    conversions raise InexactError. Encode below 2^21 in one to four
    bytes, otherwise raise CodePointError. InvalidCharError takes priority.
14. `ismalformed(c::Char)` counts the leading one bits and the trailing
    zero bytes of all 32 bits. Reject exactly one leading one, a sum of
    counts over four, or a non-padding byte after the first whose top
    two bits differ from 10. Never throw.

## Reproduce

Use the [parent setup](../README.md#run-it). Run from `unknown-inputs`.
Use the rc1 Julia and the generic x86-64 target. Run each command with
`nice -n 19` on a shared machine. Check all images and proofs together
with `./antt.sh check --no-cache -j 2 --process-memory 4GiB src`.
The [sample comparison](compare.ts) checks 1,000 cases per method against
rc1, including repeats. It counts distinct argument expressions separately.
AnTT compares returned values or failure tags. Julia checks exception
classes and selected storage effects separately. These tests leave
exception payloads in general unchecked. Theorems start in exported images.
They assume faithful export, method selection and primitive definitions.

Run all seven comparisons together and time cold checks separately with
the following commands. A cold check includes that row's imports. The
commands in each method section use an existing image after the export.
Each reported time comes from one run and may vary with machine load.

```sh
nice -n 19 bun lot/compare.ts lcm evalpoly minimum chardiff argmax charadd malformed
for name in LcmProof Horner MinimumProof Difference ArgmaxProof Wide Flags
do
  nice -n 19 ./antt.sh check --no-cache -j 1 --process-memory 4GiB "src/Lot$name.antt"
done
```

### Boolean lcm

```sh
bun lot/image.ts lcm
bun flatten.ts _gcd LotLcmInner --image LotLcmImage --source intfuncs.jl --line 80 --replay BaseInner
bun lot/compare.ts lcm
```

[LotLcmProof](../src/LotLcmProof.antt) calls the public method. The proof
uses [LotLcmInner](../src/LotLcmInner.antt) only for the binary gcd loop.
`--replay` imports the original word equations and checks the replay
with the new function and method numbers. It fails if the equations or
moves no longer fit. [BaseLoop](../src/BaseLoop.antt) proves the arithmetic.
The one overflow input runs to an uncaught OverflowError by reduction.
The direct command below hit AnTT's default limit of 50 million steps.
The trace did not identify the lazy error message as the stopping point.

```sh
TRACE=1 bun flatten.ts lcm LotLcmPath --image LotLcmImage --source intfuncs.jl --line 160 --types Bool,Int
```

### Vector evalpoly

```sh
bun lot/image.ts evalpoly
bun flatten.ts evalpoly LotEvalpolyPath --image LotEvalpolyImage --source math.jl --line 88 --loop _evalpoly:90 --window --loop-only
bun lot/compare.ts evalpoly
```

[LotHorner](../src/LotHorner.antt) covers the public call, the bounds error
at index zero and both short lengths separately. With at least three
coefficients the start exceeds one. The signed difference fits and the
remainder by one is zero. Without `--loop-only` the generator follows an
unreachable throw in range construction. With that flag it discovers a
loop head on one path and proves the loop for arbitrary matching states.
The caller has to prove entry. Both iterator slots equal the remaining
step count. The induction consumes exactly that much fuel.

### Vector minimum

```sh
bun lot/image.ts minimum
bun flatten.ts getindex LotMinimumRead --image LotMinimumImage --source essentials.jl --line 1073 --window --types 'Vector{Int},Int'
bun lot/compare.ts minimum
```

[LotMinimumProof](../src/LotMinimumProof.antt) ties the public method to
a left fold, including the empty ArgumentError and the singleton.
The direct command below stops on the exception path. The generated
reader handles the bounds and window arithmetic at each load. [LotShort](../src/LotShort.antt)
keeps the prefix minimum. [LotBlock](../src/LotBlock.antt) also has to
carry the two live SSA values of the SIMD loop. [LotSplit](../src/LotSplit.antt)
splits larger intervals. [LotLeast](../src/LotLeast.antt) joins their
answers without assuming any particular split in the claim.

```sh
bun flatten.ts minimum LotMinimumPath --image LotMinimumImage --source reducedim.jl --line 997 --types 'Vector{Int}' --window
```

### Character difference

```sh
bun lot/image.ts chardiff
bun lot/compare.ts chardiff
```

[LotDifference](../src/LotDifference.antt) calls the decoder twice,
left first. [LotChar](../src/LotChar.antt) specifies the bits and
[LotDecode](../src/LotDecode.antt) handles the shifts and the three
combined Boolean flags. The first byte shortcut belongs to the
decoder. The malformed predicate has no shortcut. For example, the
last byte of `reinterpret(Char, 0x41000001)` fails the continuation test,
but the first byte gives 65. This is a raw pattern. The claim does
not require that a string iterator can produce it.

The direct command stops on the typed invalid-character exception.

```sh
bun flatten.ts --image LotChardiffImage --source char.jl --line 275 --types Char,Char -- - LotChardiffPath
```

### First maximum

```sh
bun lot/image.ts argmax
bun flatten.ts getindex LotArgmaxRead --image LotArgmaxImage --source essentials.jl --line 1073 --window --types 'Vector{Int},Int'
bun lot/compare.ts argmax
```

[LotArgmaxProof](../src/LotArgmaxProof.antt) starts at the method with
keyword defaults. The caller's maker must supply fresh names.
[LotKeyword](../src/LotKeyword.antt) preserves every existing heap entry.
Its witness creates two objects in the model, the storage and header of
a temporary vector of unused keyword names. The theorem says nothing
about allocation counts in compiled Julia. [LotBest](../src/LotBest.antt) carries
the value and index through the unrolled Pairs iterator and the loop.
The next index replaces the incumbent only on strict increase.
[LotAccess](../src/LotAccess.antt) also serves the minimum reduction.
The direct command stops on allocation beside an input vector.

```sh
bun flatten.ts argmax LotArgmaxPath --image LotArgmaxImage --source reducedim.jl --line 1289 --types 'Vector{Int}' --window
```

### Adding an integer to a character

```sh
bun lot/image.ts charadd
bun lot/compare.ts charadd
```

[LotWide](../src/LotWide.antt) starts at `+%` and handles the signed
first-byte test, the Int64 sum and the shortcut below 128.
[LotNarrow](../src/LotNarrow.antt) uses the same decoder as character
subtraction. On that path a signed offset must survive narrowing and
sign extension. A negative Int32 sum fails the unsigned conversion.
[LotEncode](../src/LotEncode.antt) handles all four byte widths and
the CodePointError. The direct command stops on that exception.

```sh
bun flatten.ts --image LotCharaddImage --source char.jl --line 296 --types Int,Char -- '+%' LotCharaddPath
```

### Malformed characters

```sh
bun lot/image.ts malformed
bun flatten.ts ismalformed LotMalformedPath --image LotMalformedImage --source char.jl --line 111 --types Char
bun lot/compare.ts malformed
```

[LotFlags](../src/LotFlags.antt) identifies the same predicate in the
separate image. Here the first comparison is in bits. Counting eight
times the leading ones fits the word, so the test agrees with comparing
the unscaled count to one. The answer is for the entire stored pattern.

The generator asks AnTT for the forms of `low_zeros 32` and
`high_zeros 32` before exploring Char inputs. Recognizing them in
later answers keeps the equations small. The proof uses the generated
`tracks` theorem at fuel zero because this call has no loop.

## Locating the proofs

Module names in the table omit the common `src/Lot` prefix and `.antt`
suffix. Count source lines with `wc -l`, including comments and blanks.
The invariant column names just the recurrence statements and the
prefix expressions they constrain. Frame layouts and the induction
proofs themselves are part of the other hand work.

| Call | Generated modules used | Hand modules | Invariant lines within those modules |
|---|---|---|---|
| lcm | LcmInner | Lcm, LcmProof | |
| evalpoly | EvalpolyPath | Evalpoly, Horner | Horner 39–40 |
| minimum | MinimumRead | Minimum, Least, Reduce, Short, Block, Split, MinimumProof | Short 51 and 53, Block 54 and 62, Split 36–37 |
| Char subtraction | | Chardiff, Difference | |
| argmax | ArgmaxRead | Argmax, Keyword, Best, ArgmaxProof | Best 95–96 |
| Char addition | | Charadd, Encode, Narrow, Wide | |
| ismalformed | MalformedPath | Malformed, Flags | |

Count [Access](../src/LotAccess.antt), [Char](../src/LotChar.antt) and
[Decode](../src/LotDecode.antt) once across the rows. The first supplies
array calls to both reductions. The last two supply bit operations,
shift bounds and the decoder to the character clients. Image data,
generator changes and sample code are separate.

To check the generator on a Boolean branch directly on a slot, with
a nonempty Vararg and a read from the initial heap, use this tiny file
as `lot/fields.jl` in a scratch copy.

```jl
const known = Ref(17)
takefield(b::Bool, ns::Int...) = b ? known[] + ns[1] : ns[1]
t001() = takefield(false, 3)
t002() = takefield(true, 4)
```

```sh
bun lot/image.ts fields
bun flatten.ts takefield TrialPath --image LotFieldsImage --source fields.jl --types Bool,Int
```

The generated theorem needs the recorded object only at its actual
address. The Boolean by itself is enough to choose the path. It need
not be computed by an earlier instruction.
