# The macro prints while it is expanded, between two statements.
macro ping()
    print(1)
    nothing
end
print("A")
@ping
print("B")
