# Isolate the failure that interrupted the first range table.
try
    println(repr((Union{},true,true,true)))
catch e
    e isa TypeError || rethrow()
    println("TypeError printing a tuple containing bottom")
end
