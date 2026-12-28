# The small prelude: the reference Julia's own base/sysinfo.jl, run in Base.Sys as its Base.jl:183 runs it
# (`Core.eval(Sys, :(include("sysinfo.jl")))`), after osinfo.jl. `ARCH`'s `ccall` is answered by the
# reference platform's foreign binding (`platform::Reference`, ADR 0010): `:x86_64`. `WORD_SIZE`
# (`Core.sizeof(Int) * 8`) waits for `Core.sizeof`.

#@ base/sysinfo.jl:92-92
const ARCH = ccall(:jl_get_ARCH, Any, ())::Symbol
