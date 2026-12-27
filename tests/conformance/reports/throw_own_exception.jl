# A program's own subtype of `Exception` (#2732): rc1's `showerror` for it is its `show`.
struct MyError <: Exception
    code::Int
end
throw(MyError(7))
