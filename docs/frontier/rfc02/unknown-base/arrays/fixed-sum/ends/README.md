# The native paired kernel’s last words

`LeftAdd.exact` interprets the binary32 and binary64 native listings for
`leftadd`. The caller supplies a trace in XMM0 and a vector in RDI. Let
b denote the starting index, j the number of words already processed
and n the length, held in RSI, RDX and RCX respectively. Assume j ≤ n,
n ≤ 1,024, n−j < 16 and a signed 64-bit exclusive endpoint b+n.

The empty tail leaves the trace unchanged. Otherwise XMM1 accumulates
the tail in order and a final add combines XMM0 with XMM1. The machine
tests bit 3 of the 32-bit complement of j−n, then bits 2, 1 and 0 of
the 64-bit complement of j added to n. `LeftAdd.remaining` proves both
wrapped counters equal n−j−1 in the nonempty arm. This lets the decoded
walk reuse the sixteen cases in `TailFold`.

`EndIntel` tracks the data pointer and the offset of R8 from b+j.
The shared `TailIntel` load operations require consecutive offsets.
`LeftAdd.reads` and `bounds` establish that exactly the indices from
b+j up to b+n exclusive are used. Arithmetic on the base address assumes
a valid vector spanning the interval.

Set `PROJECT` to the assembled scratch AnTT project including these
modules and library entries. Run from the fixed-sum directory.

```sh
nice -n 19 bun ends/decode.ts . "$PROJECT/src"
cd "$PROJECT"
nice -n 19 "$ANTT" check -j 1 --step-limit 400000000 --memory-limit 2GiB --process-memory 2500MiB src/LeftAdd.antt
```

The decoder writes `EndImage.antt` from two 224-byte listings. Trust the
capture and decoder, live instruction meanings, calling convention,
stable vector, private frame and GC poll. The enclosing proof must
justify the caller’s arguments, the trace already in XMM0, floating
arithmetic and any normalization at return.
