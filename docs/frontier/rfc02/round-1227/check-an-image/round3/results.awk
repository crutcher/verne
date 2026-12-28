# Read the generated indexes. Names here are just labels for the reader.
# Use live certificate IDs when counting distinct questions and methods.
BEGIN {
    FS=OFS="\t"
    split(replacements,ids," ")
    for(k in ids) regenerated[ids[k]]=1
}
FILENAME==ARGV[1] {
    order[FNR]=$1
    rank[$1]=FNR
    name[$1]=$3
    next
}
FNR==1 { next }
FILENAME==ARGV[2] {
    counts[$1]=$0
    next
}
FILENAME==ARGV[3] {
    if ($2=="library") library[$1]=1
    next
}
FILENAME==ARGV[4] {
    first[$1]=$3
    next
}
$2=="choose" && ($5 in library) {
    n[$1]++
    if(rank[$1]%2) training[$5]=1
    else {
        client[FNR]=$1
        question[FNR]=$5
    }
}
END {
    print "rank","program","image","id","entries","choose","fit","entered_methods","method_events","thunks","bindings","opaque_fields","inferences","other_bodies","omitted","library_choices","reused_on_holdout","first_missing_on_holdout"
    for(k in client) if(question[k] in training) hits[client[k]]++
    for(i=1;i<=length(order);i++) {
        id=order[i]
        if(!(id in counts) || !(id in n) || (i%2==0 && !(id in first))) exit 1
        image=(id in regenerated ? "new" : "archived")
        print i,name[id],image,counts[id],n[id],(i%2 ? "-" : hits[id]+0),(i%2 ? "-" : first[id])
    }
}
