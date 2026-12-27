# The same code at one world can see different numeric contexts. Call the
# body behind the marked wrapper directly so folding the wrapper cannot
# hide the read. Restore the setting before printing.
function at_precision(p)
    saved = precision(BigFloat)
    try
        setprecision(BigFloat, p)
        Base._rationalize_irrational(Int, π, 0)
    finally
        setprecision(BigFloat, saved)
    end
end
age = Base.get_world_counter()
for p in (20, 256)
    println(p, " bits ", Base.invoke_in_world(age, at_precision, p))
end

# A fixed method table is also compatible with new inputs.
abstract type Row end
struct Full <: Row
    item::Int
end
item(r::Row) = getfield(r, :item)
function read_item(r)
    try
        return item(r)
    catch e
        return nameof(typeof(e))
    end
end
saved_world = Base.get_world_counter()
struct EmptyRow <: Row end
for r in (Full(1), EmptyRow())
    println(typeof(r), " ", Base.invoke_in_world(saved_world, read_item, r))
end
