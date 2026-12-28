typegroup
    struct Branch
        neighbours::Vector{Node}
    end
    struct Node
        branch::Branch
    end
end
println(fieldtype(Node, :branch) === Branch)
