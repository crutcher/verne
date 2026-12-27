# Julia test/worlds.jl:653–664 calls _import through invoke_in_world.
# Also exercise the warning arm by giving the destination its own x.
const world = Base.get_world_counter()
const src = Module(:Src64555)
Core.eval(src, :(global x = 1))
const dst = Module(:Dst64555)
Core.eval(dst, :(global x = 2))

function t001()
    before = (src.x, dst.x)
    Core._import(dst, src, :x, :x, false)
    return dst.x
end
function t002()
    before = (src.x, dst.x)
    Base.invoke_in_world(world, Core._import, dst, src, :x, :x, false)
    return dst.x
end
function t003()
    before = (src.x, dst.x)
    Core.invokelatest(Core._import, dst, src, :x, :x, false)
    return dst.x
end
function t004()
    args = (dst, src, :x, :x, false)
    Core._import(args...)
    return dst.x
end

# Ask the exporter to record the absence of this source binding.
t005() = isdefined(src, :late)

# Run once in a fresh process per flag. Bind the function after import.
function observe(b)
    @assert Core._import(dst, src, :late, :late, b) === nothing
    part = Base.lookup_binding_partition(Base.get_world_counter(), GlobalRef(dst, :late))
    @assert Base.binding_kind(part) == (b ? Base.PARTITION_KIND_IMPORTED : Base.PARTITION_KIND_EXPLICIT)
    Core.eval(src, :(function late end))
    try
        Core.eval(dst, :(late() = 42))
    catch e
        @assert e isa ErrorException && occursin("must be explicitly imported", e.msg)
        return :refused
    end
    Core.eval(src, :(late()))
end
