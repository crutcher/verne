# Checking a graph

[verdict](src/lib.rt) takes Core code, the quiet value, blocks, tickets and
one plan per block. It returns exactly the Boolean of the [AnTT checker](../src/Checker.antt).
If true, the program is `Checked` for that code and quiet value. This says
nothing about how many moves the program can make. An incomplete certificate
can fail even for a correct program.

For each ticket and each move, `reduce` replays Core on shared trees.
It consumes the answers and records what they owe, newest first. A hint
for each debt must recover the same fact. A ticket becomes available only
after its own replay succeeds. Tree equality skips identical addresses
and compares distinct nodes by their contents, including code in closures.

The eight symbolic shortcuts follow [Natural](../src/Natural.antt). For
closed inputs the library reuses the Core evaluator. Three steps finish
a successful attempt and leave too little fuel to finish the fallback.

Build from the repository root with
`nice -n 19 bazel build //docs/frontier/rfc02/melt-proof/checker`.
The contracts concern in-memory inputs. Use enough stack for recursion
on the code, trees, fuel and lists, including their destruction.

[bench](bench/src/main.rt) is a measuring tool. [input.ts](input.ts)
writes the subset used by the specialiser. Each block starts with its
state and the count and operands of lookup premises, newest last on
the wire. Each edge ends with a count and as many fact indices, one
per premise of its destination. Use the matching writer and reader.
The reader knows the shortcut tags for data operations. It refuses
the six operations that search the table of definitions.
Body tag 7 checks that a scan returns a particular tree. A failed guard
stops before the move. This format has no budget branches. The reader bounds body
and plan nesting at 256. Use it only with the generator. There is no
proof connecting a file to a Julia method. See the [commands](../COMMANDS.md).
