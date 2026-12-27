# Internal: the table has 129 entries, for F from 1 to 2, and the next one is read without a check.
# No caller in Base passes such an F. Both ways of running show it, since the body says `@inbounds`.
near(F) = abs(Base.Math.log_proc1(1.0, 0.0, F, 0.0) - log(F)) < 1e-6
println("F = 2: ", near(2.0), ", F = 2 + 1/128: ", try near(2.0 + 1 / 128) catch e; nameof(typeof(e)) end)
