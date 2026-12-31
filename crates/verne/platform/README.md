# platform: the reference platform's foreign-call binding

Base calls C (`ccall`, `@ccall`, `cglobal`; 914 calls to 708 entries in Base 1.14). ADR 0010 makes each
such call a request to eval's environment binding (`eval::foreign`'s trait `Foreign`), so that the
evaluator names no entry. This crate is the binding for ADR 0008's reference profile, Linux on x86-64,
answering as Julia 1.14.0-rc2 does there. `Reference` binds a table of entries. Each entry is a name, a
signature check and a reply under a spec in `specs/Lib.antt`. A name it doesn't bind, a call with another
signature, and a call through a computed pointer are refused, and eval then ends the run naming the
entry: ``foreign call `NAME` is not supported by verne``. That name is the climb signal.

Entries are added **one at a time, on demand** (the maintainer, 2026-12-26: "Once the machinery is in
place, this is just another climb surface"). An entry is added when a ranked test or a Base statement
reaches it, by the recipe below. No table is generated up front.

**Use it when** a run should answer foreign calls as the reference platform does: the `verne` binary,
conformance, the difftests and the Base inventory, which pick the binding by profile (#2481).

**Not for** what eval does with a reply, or how a request is built: those are `eval::foreign`'s. Not for
entries that need a model eval doesn't have yet: a raw pointer (survey #2486), a callback into Julia
(`Reenter`, #2484), or the outside world (files, clock; ADR 0010's host part).

## What it offers

| Item | Contract |
|---|---|
| `Reference` | `Foreign` with the model `specs.answer`: each request's reply is `specs.reply`'s, over the binding's own state `specs.Kept` (empty so far), which a reply keeps. It keeps the trait's laws (`lemmas/Laws.antt`, cited by `proofs/Impls.antt` and by cli's `hosted`). |
| `reply(req)` | `specs.reply`: the entry's reply by its name; `Refused(Unbound)` for a name it doesn't bind, `Refused(Pointer)` for a computed pointer, `Refused(Signature)` for a bound name called with another signature. |
| `dsfmt::init_gen_rand(seed)` | `specs.Dsfmt.init_gen_rand`: the state libdSFMT's `dsfmt_init_gen_rand` makes from a 32-bit seed, as 384 64-bit lanes (`status`'s 191 128-bit words, then the `lung`, each word's low lane first; its `idx` is then 382). dSFMT-19937 as libdSFMT 2.2.x computes it, the far side of Random's libdSFMT calls (#3289). Not bound yet: the calls pass the state's buffer as a raw pointer (#2486), and Verne has no array values (#2059, #2060). |
| `dsfmt::fill_close1_open2(state, size)` | `specs.Dsfmt.fill_close1_open2`: `dsfmt_fill_array_close1_open2`'s `2 size` lanes, each the bits of a double in [1, 2), and the state after; `size` from 191 (`DSFMT_N64 / 2`, which Random asserts) and below 2^32. |

The entries bound:

| Entry | Signature | Reply | Why |
|---|---|---|---|
| `jl_get_UNAME` | `ccall(:jl_get_UNAME, Any, ())` | `:Linux` | Base's first foreign call (`Base.jl:24`, `Sys.KERNEL`); the entry that proves the path end to end |
| `jl_get_ARCH` | `ccall(:jl_get_ARCH, Any, ())` | `:x86_64` | `Sys.ARCH` (`sysinfo.jl:92`) |
| `jl_getpagesize` | `ccall(:jl_getpagesize, Clong, ())` | `4096` | `Sys.PAGESIZE` (`sysinfo.jl:176`); `Clong` is `Int64` on the reference platform |
| `jl_SC_CLK_TCK` | `ccall(:jl_SC_CLK_TCK, Clong, ())` | `100` | `Sys.SC_CLK_TCK` (`sysinfo.jl:173`) |
| `jl_is_char_signed` | `ccall(:jl_is_char_signed, Ref{Bool}, ())` | `true` | Base's `Cchar` (`c.jl:67`): `Int8` on the reference platform |
| `dsfmt_get_min_array_size` | `ccall((:dsfmt_get_min_array_size, :libdSFMT), Int32, ())` | `Int32(382)` | Random's first foreign call (`DSFMT.jl:59`); `DSFMT_N64` for the Mersenne exponent 19937. dSFMT's other entries take the state's buffer, a raw pointer, and stay refused until the pointer model (#2486) |

## Adding an entry

1. **Find its signature** in Base (`~/git/julia/base`, `grep -rn 'jl_NAME'`), and what rc1 answers on the
   reference platform: `tools/shell/probe.sh --mem 1G tools/shell/julia_probe.sh -e 'println(repr(ccall(:jl_NAME, RT, (AT…,), …)))'`.
   An entry that takes or gives a raw pointer waits for the pointer model (#2486); one that calls back
   into Julia, for `Reenter` (#2484).
2. **Spec it** in `specs/Lib.antt`: a function `Request → Reply` for its reply, its signature checked
   (`constant t v` for a `ccall` of no arguments that returns a constant; `nullary` for other such calls;
   add a checker beside it for others), a `Refused signature` otherwise. Add a branch for its name to
   `entry`, the table (`binds` and `named` read it). The binding doesn't see the process (ADR 0010,
   case 0003): what an entry reads comes in the request. An entry that keeps state of its own (an errno, a
   flag) gives `Kept` that field and changes `answer` from `(reply q, s)` to its own; `RefusalKeeps` must
   still hold.
3. **Code it** in `src/lib.rt` with the spec as its contract, and a branch in `reply`.
4. **Prove** the laws again: `lemmas/Laws.antt`'s `reference-unbound` holds for any table, so a new entry
   needs nothing there unless it keeps state.
5. **Test it** in `src/tests.rt` against rc1's answer (the probe's output in the test's comment), and its
   refusal for a wrong signature. A constant of the reference platform is Profile class (ADR 0008).
6. **Add a row** to the table above, and, once a program reaches it, a conformance program under
   `tests/conformance/run/`.
7. **Observations:** update [eval's observer table](../eval/README.md#who-can-tell-two-runs-apart) with a
   theorem, a test, or an open gap if the entry exposes a new difference between runs.

## How it is checked

- **Proofs:** the crate is `#![total]` and `#![never_panics]`, limited to `allocations` (`specs/Allows.antt`);
  `reply` is `specs.reply`, and `Reference` keeps `Foreign`'s laws (`lemmas/Laws.antt`).
- Every reply is a valid value, and no module (`lemmas/Valid.antt`, `reference-valid`, #4391, #4386).
- **Tests** (`src/tests.rt`): each entry's reply as rc1 gives it, its refusal for another signature, and
  the refusals of an unbound name and a computed pointer. `src/dsfmt_tests.rt`: dSFMT's states and fills bit for
  bit as the reference Julia's libdSFMT gives them (rc2; rc1 the same), on 69 seeds and fills of 382 to 1264 doubles (each arm of libdSFMT's
  buffer loops).

## Pitfalls

None recorded yet.
