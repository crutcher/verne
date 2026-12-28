# Join by certificate numbers in this process. Printed type names cannot
# distinguish bindings. Count each distinct entry ticket once per image.
BEGIN { FS="\t" }
FILENAME==ARGV[1] {
    rank[$1]=FNR
    next
}
FNR==1 { next }
FILENAME==ARGV[2] {
    programs++
    for(i=2;i<=NF;i++) total[i]+=$i
    next
}
FILENAME==ARGV[3] {
    class[$1]=$2
    owner[$1]=$6
    if($6=="shared") common++
    else local_count++
    next
}
FILENAME==ARGV[4] {
    first[$2]++
    next
}
$2=="choose" {
    a=$5
    b=$6
    if(!(a in class) || !($1 in rank)) error=1
    x=class[a]
    rows[x]++
    if(!seen[a]++) answers[x]++
    if(!pair[$1,a]++) owners[a]++
    if(!method[$1,b]++) occurrences[x]++
    if(!position[b,$4]++) {
        numbers[b]++
        categories[b]=x
    }
    if(x=="library") {
        if(rank[$1]%2) {
            trained[a]=1
            bodies[b]=1
        } else {
            test[a]=b
            uses[a]++
            clients[$1,a]=$1
            questions[$1,a]=a
        }
    }
}
END {
    if(error || programs!=100 || length(rank)!=100) exit 1
    print "programs",programs,"entries",total[2],"choose",total[3],"fit",total[4],"thunks",total[7]
    print "method_events",total[6],"entered",total[5],"other_bodies",total[11],"omitted",total[12],"stubs",total[6]-total[5]-total[11]-total[12]
    print "bindings",total[8],"opaque_fields",total[9],"inferences",total[10],"shared_queries",common,"local_queries",local_count
    for(a in owners) {
        if(owners[a]==1) once[class[a]]++
        if(owners[a]==programs) all[class[a]]++
    }
    for(b in numbers) {
        x=categories[b]
        unique[x]++
        if(numbers[b]>1) several[x]++
        if(numbers[b]>most[x]) most[x]=numbers[b]
    }
    for(x in rows) {
        print x,"choices",rows[x],"answers",answers[x],"method_occurrences",occurrences[x],"methods",unique[x],
            "one_client",once[x]+0,"all_clients",all[x]+0,"renumbered",several[x]+0,"max_numbers",most[x]
    }
    for(k in clients) {
        a=questions[k]
        if(!(a in trained)) {
            missing[clients[k]]=1
            if(!(test[a] in bodies)) newbody[clients[k]]=1
        }
    }
    for(a in test) {
        n+=uses[a]
        if(a in trained) old+=uses[a]
        else {
            fresh++
            if(owner[a]=="shared") shared_extra++
            if(owner[a]=="shared" && test[a] in bodies) shared_known++
            if(test[a] in bodies) known++
            else extra[test[a]]=1
        }
    }
    print "first_miss","dispatch",first["dispatch"]+0,"signature",first["signature"]+0,"body",first["body"]+0,"none",first["none"]+0
    print "held_library","choices",n,"reused",old,"new_questions",fresh,"known_method",known,"new_methods",length(extra)
    print "held_library_shared_only","new_questions",shared_extra,"known_method",shared_known
    print "held_programs","new_library_question",length(missing),"new_library_method",length(newbody)
}
