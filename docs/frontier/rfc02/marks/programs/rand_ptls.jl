# The next state of the scheduler's random numbers is written, and compiled code leaves that out
# when the number isn't used.
state() = Base.Partr.get_ptls_rng()
f() = (Base.Partr.rand_ptls(0x00000005); nothing)
before = state()
f()
println(before == state() ? "not written" : "written")
