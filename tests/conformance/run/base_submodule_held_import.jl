# Imports of names Base's submodules bind in rc1 that Verne holds no value for (#3152): each binds, as rc1's
# import does, so the statements after it run. The Libdl stdlib's line, Mmap's and Artifacts' are like these.
import Base.Libc.Libdl: dlopen, dlsym, RTLD_LAZY, RTLD_NOW
import Base.Filesystem: JL_O_CREAT, StatStruct
using Base.BinaryPlatforms: AbstractPlatform, Platform
using Base.Iterators: take
println("imported")
