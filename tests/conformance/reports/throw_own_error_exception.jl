# A program's own type named `ErrorException` (#2732): not Base's, so rc1 reports it by its `show`.
struct ErrorException <: Exception
    msg::String
end
throw(ErrorException("x"))
