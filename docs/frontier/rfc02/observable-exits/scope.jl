# Diagnostic only. This bypasses the started-task check in setproperty!.
# A compiled caller can reuse the scope of its enter instruction. A
# separate function can instead read the mutated task field.
using Base.ScopedValues
const depth = ScopedValue(0)
matches_scope() = Core.getfield(current_task(), :scope) === Core.current_scope()
function t117()
    @with depth => 2 begin
        Core.setfield!(current_task(), :scope, nothing)
        (depth[], matches_scope())
    end
end
@noinline read_depth() = (depth[], matches_scope())
function t118()
    @with depth => 2 begin
        Core.setfield!(current_task(), :scope, nothing)
        read_depth()
    end
end

# Trace lookup without a scope too. Otherwise the exporter's private
# scope sends both probes down only the nonempty branch.
t119() = read_depth()

@assert (t117(),t118(),t119()) == ((2,false),(0,true),(0,true))
println("Direct read, separate read, baseline ", (t117(),t118(),t119()))
