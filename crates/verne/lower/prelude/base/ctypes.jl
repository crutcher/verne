# The small prelude (#2065): the reference Julia's own text, each block pinned to its lines by the `#@` line
# above it. Checked by tools/typescript/src/prelude.ts --check; see ../README.md.

#@ base/ctypes.jl:11-11
const Cuchar = UInt8

#@ base/ctypes.jl:19-19
const Cshort = Int16

#@ base/ctypes.jl:27-27
const Cushort = UInt16

#@ base/ctypes.jl:35-35
const Cint = Int32

#@ base/ctypes.jl:43-43
const Cuint = UInt32

#@ base/ctypes.jl:51-51
const Cptrdiff_t = Int

#@ base/ctypes.jl:59-59
const Csize_t = UInt

#@ base/ctypes.jl:67-67
const Cssize_t = Int

#@ base/ctypes.jl:75-75
const Cintmax_t = Int64

#@ base/ctypes.jl:83-83
const Cuintmax_t = UInt64

#@ base/ctypes.jl:91-91
const Clonglong = Int64

#@ base/ctypes.jl:99-99
const Culonglong = UInt64

#@ base/ctypes.jl:107-107
const Cfloat = Float32

#@ base/ctypes.jl:115-115
const Cdouble = Float64
