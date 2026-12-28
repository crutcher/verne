# One expansion writes to both streams. Two files can't tell in which order.
macro both()
    print("a")
    print(stderr, "b")
end
@both
