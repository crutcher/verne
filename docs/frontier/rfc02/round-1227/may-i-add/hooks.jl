# Run once per order in a fresh session. No annotations or redefinitions.
# The devices belong to different modules. Each extends the same function.
module Port
exclusive(x) = false
function connect(x, y)
    if exclusive(x) && exclusive(y)
        throw(ArgumentError("both devices require the port"))
    end
    return :ok
end
end

module Left
import ..Port
struct Device end
end

module Right
import ..Port
struct Device end
end

function outcome(f, x, y)
    try
        return f(x, y)
    catch e
        return nameof(typeof(e))
    end
end

function report(stage)
    x, y = Left.Device(), Right.Device()
    inferred = Base.infer_effects(Port.connect, (Left.Device, Right.Device); world=Base.tls_world_age()).nothrow
    println(stage, " ", Port.exclusive(x), " ", Port.exclusive(y),
            " result=", outcome(Port.connect, x, y), " inferred_nothrow=", inferred)
end

order = only(ARGS)
@assert order in ("LR", "RL")
report("start")
original = Base.get_world_counter()
for who in order
    if who == 'L'
        @eval Left Port.exclusive(::Device) = true
    else
        @eval Right Port.exclusive(::Device) = true
    end
    # Refresh the observer as well as the observed calls after the definition.
    Base.invokelatest(report, who)
end

# Replay the initial world after the two extensions.
Base.invoke_in_world(original, report, "original")

# Here both candidates return the same constant. Their overlap has no winner.
function shared end
shared(::Left.Device, y) = 1
println("one candidate ", outcome(shared, Left.Device(), Right.Device()))
shared(x, ::Right.Device) = 1
println("two candidates ", outcome(shared, Left.Device(), Right.Device()))
