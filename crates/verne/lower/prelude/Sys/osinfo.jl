# The small prelude: the reference Julia's own base/osinfo.jl, run in Base.Sys as its Base.jl:149 runs it
# (`Core.eval(Sys, :(include("osinfo.jl")))`; lower's README, "Base's own source"). `KERNEL`'s `ccall` is
# answered by the reference platform's foreign binding (`platform::Reference`, ADR 0010): `:Linux`.
#
# Its lines 170-172 define each predicate's method of no arguments by `@eval`, its value computed at build
# time from `KERNEL`. Verne has no `@eval` yet (M12, #1447, #1448), so each is given as the reference
# expands it on the reference platform, under an `expanded` pin: `prelude.ts --check` asks the reference Julia that
# `Base.Sys.NAME()` is that value and that its method is at that line (#3152).

#@ base/osinfo.jl:4-15
export KERNEL,
       isapple,
       isbsd,
       isdragonfly,
       isfreebsd,
       islinux,
       isnetbsd,
       isopenbsd,
       isunix,
       iswindows,
       isjsvm,
       detectwsl

#@ base/osinfo.jl:22-22
const KERNEL = ccall(:jl_get_UNAME, Any, ())::Symbol

#@ base/osinfo.jl:29-43
function isunix(os::Symbol)
    if iswindows(os)
        return false
    elseif islinux(os) || isbsd(os)
        return true
    elseif os === :Emscripten
        # Emscripten implements the POSIX ABI and provides traditional
        # Unix-style operating system functions such as file system support.
        # Therefore, we consider it a unix, even though this need not be
        # generally true for a jsvm embedding.
        return true
    else
        throw(ArgumentError("unknown operating system \"$os\""))
    end
end

#@ base/osinfo.jl:51-51
islinux(os::Symbol) = (os === :Linux)

#@ base/osinfo.jl:64-64
isbsd(os::Symbol) = (isfreebsd(os) || isopenbsd(os) || isnetbsd(os) || isdragonfly(os) || isapple(os))

#@ base/osinfo.jl:78-78
isfreebsd(os::Symbol) = (os === :FreeBSD)

#@ base/osinfo.jl:92-92
isopenbsd(os::Symbol) = (os === :OpenBSD)

#@ base/osinfo.jl:106-106
isnetbsd(os::Symbol) = (os === :NetBSD)

#@ base/osinfo.jl:120-120
isdragonfly(os::Symbol) = (os === :DragonFly)

#@ base/osinfo.jl:128-128
iswindows(os::Symbol) = (os === :Windows || os === :NT)

#@ base/osinfo.jl:136-136
isapple(os::Symbol) = (os === :Apple || os === :Darwin)

#@ base/osinfo.jl:147-147
isjsvm(os::Symbol) = (os === :Emscripten)

#@ base/osinfo.jl:171-171 expanded
isunix() = true
#@ base/osinfo.jl:171-171 expanded
islinux() = true
#@ base/osinfo.jl:171-171 expanded
isbsd() = false
#@ base/osinfo.jl:171-171 expanded
isapple() = false
#@ base/osinfo.jl:171-171 expanded
iswindows() = false
#@ base/osinfo.jl:171-171 expanded
isfreebsd() = false
#@ base/osinfo.jl:171-171 expanded
isopenbsd() = false
#@ base/osinfo.jl:171-171 expanded
isnetbsd() = false
#@ base/osinfo.jl:171-171 expanded
isdragonfly() = false
#@ base/osinfo.jl:171-171 expanded
isjsvm() = false
