# Outside a `catch` block both forms of `rethrow` raise an `ErrorException`.
# Lifted by: #2091
e = try rethrow() catch err; err end
println(typeof(e), " ", e.msg)
f = try rethrow(:other) catch err; err end
println(typeof(f), " ", f.msg)
