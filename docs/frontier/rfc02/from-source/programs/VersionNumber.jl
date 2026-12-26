# Julia 1.14.0-rc1 · MIT · https://julialang.org/license
# D0789 is one program asking for VersionNumber.
# which on the original calls selected version.jl:96.

# base/version.jl:5
const VerTuple = Tuple{Vararg{Union{UInt64,String}}}

# base/version.jl:7
const VInt = UInt32

# base/tuple.jl:363
map(f, t::Tuple{})              = ()

# base/version.jl:59-99
struct VersionNumber
    major::VInt
    minor::VInt
    patch::VInt
    prerelease::VerTuple
    build::VerTuple

    function VersionNumber(major::VInt, minor::VInt, patch::VInt,
                           @nospecialize(pre::VerTuple), @nospecialize(bld::VerTuple))
        major >= 0 || throw(ArgumentError("invalid negative major version: $major"))
        minor >= 0 || throw(ArgumentError("invalid negative minor version: $minor"))
        patch >= 0 || throw(ArgumentError("invalid negative patch version: $patch"))
        for ident in pre
            if ident isa Integer
                ident >= 0 || throw(ArgumentError("invalid negative pre-release identifier: $ident"))
            else
                if !is_version_string_ident(ident) ||
                    isempty(ident) && !(length(pre)==1 && isempty(bld))
                    throw(ArgumentError("invalid pre-release identifier: $(repr(ident))"))
                end
            end
        end
        for ident in bld
            if ident isa Integer
                ident >= 0 || throw(ArgumentError("invalid negative build identifier: $ident"))
            else
                if !is_version_string_ident(ident) ||
                    isempty(ident) && length(bld)!=1
                    throw(ArgumentError("invalid build identifier: $(repr(ident))"))
                end
            end
        end
        new(major, minor, patch, pre, bld)
    end
end
VersionNumber(major::Integer, minor::Integer = 0, patch::Integer = 0,
        pre::Tuple{Vararg{Union{Integer,AbstractString}}} = (),
        bld::Tuple{Vararg{Union{Integer,AbstractString}}} = ()) =
    VersionNumber(VInt(major), VInt(minor), VInt(patch),
        map(x->x isa Integer ? UInt64(x) : String(x), pre),
        map(x->x isa Integer ? UInt64(x) : String(x), bld))

# Calls
v0 = VersionNumber(0, 0, 0)
println((v0.major, v0.minor, v0.patch))
v1 = VersionNumber(1, 0, 0)
println((v1.major, v1.minor, v1.patch))
v2 = VersionNumber(1, 2, 3)
println((v2.major, v2.minor, v2.patch))
v3 = VersionNumber(2, 1, 0)
println((v3.major, v3.minor, v3.patch))
v4 = VersionNumber(3, 4, 5)
println((v4.major, v4.minor, v4.patch))
