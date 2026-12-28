# A read of a name one of Base's submodules binds in rc1 that Verne holds no value for (#3152): the import
# binds it, as rc1's does, and the read is refused, never undefined.
# Lifted by: #3152
import Base.Libc.Libdl: RTLD_LAZY
println(1)
println(RTLD_LAZY)
