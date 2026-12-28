macro ping()
    print(1)
    nothing
end
print("A")
@ping
print("B")
