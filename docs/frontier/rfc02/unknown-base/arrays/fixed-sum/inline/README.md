# One-block entry

The installed `fixed_sum` is named `short` in the listings.
[The decoder](decode.ts) checks the exact common header and the
fallback call sequence. The latter is MOVABS, CALL, POP and RET.
It takes the displacement of JA and the offset of that call sequence
from separate parts of the live listing. [ShortHead](ShortHead.antt)
checks the 64-bit wrapping range test, its destination and the
low-bit mask. At PC 47 the length, base and complete-row cut remain
in RAX, RDX and RCX. They also supply the [tail](../tail/) interface.

The two native loops use the original [column lemmas](../rows/NativeLanes.antt)
under a change of register assignment. [FastNative](FastNative.antt)
rechecks the actual transfers. In particular the second JB tests
the quotient minus two against seven only on a path that already
has at least two full rows. Each residual trip consumes one row.
The final packed instruction hands the low result and the load
count to [FastSum](../FastSum.antt).

Baseline has [a separate simulation](../fastsse/). The vector region
ends just before CMP RCX,RAX at PCs 248 and 274 on baseline, 515
and 357 on native, with Float64 first in each pair. The continuation
in [ShortTail](../tail/ShortTail.antt) starts there.

The [main replay](../README.md) regenerates both tables from the
pinned images and from live processes.
