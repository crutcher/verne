# A Regex fits the current state

Keep Julia's mutable object and all four fields in order. They are a reference
to the pattern String, the two UInt32 option words, and a Ptr{Cvoid}.
Two Regex objects may hold the same text and still have distinct identities.
The normal heap and the exporter's identity table already express this.

A non-null code pointer names a separate private heap object via
`ptr t (inside r) 0`. Store the pattern bytes and the compile word at
compilation. Recover the parsed tree from that snapshot when needed. No
process address or PCRE bytecode belongs in the image. A literal gets the
same representation when exported. Clearing its pointer would send Base
down a compilation path that the trace of the literal need never have taken.
Keeping a snapshot also means a later field assignment cannot change a
compiled pattern behind an existing pointer.

Use an ordinary memory object for the output vector. Give Base the raw
zero-based byte spans and the unset sentinel. Its own code constructs the
one-based offsets, substrings and exception. All reads and writes go through
the existing verbs. This adds no constructors or fields to State.antt.

See definition/src/State.antt lines 40–58 and 184–189, and Julia rc2
base/regex.jl lines 23–45, 70–87 and 430–452.
