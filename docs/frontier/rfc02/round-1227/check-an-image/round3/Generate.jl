# Bind each proof to fresh bytes and to the same image that supplied its
# terms. Ticket numbers refer only to this replay. All names are controlled.
function proof(dir,r)
    id=r.id
    bytes=read(joinpath(dir,"raw",id,"reference"))
    root=only(first(r.rows).ts)
    open(joinpath(dir,"proof","Proof$id.antt"),"w") do io
        println(io,"""
        from std.List use List, [], ◌∷◌
        from std.Option use some
        from std.Path use refl, ◌≡◌
        use julia.State as S
        use julia.Known as K
        from own.World use Ticket
        from own.Replay use replay$(isempty(r.omit) ? "" : ", omit_body")
        from own.$(id)Image use image, calls, throws, leavers

        abbrev root : S.Val
        root = S.struct $(emit(root)) S.empty
        abbrev output : S.Text
        output = $(emit(bytes))

        pub label : calls ≡ [ (root, S.struct K.Nothing S.empty, output, []) ]
        label = refl
        pub no_throw : throws ≡ []
        no_throw = refl
        pub no_exit : leavers ≡ []
        no_exit = refl
        """)
        for (name,items) in (("rows",r.rows),("fits",r.fits))
            println(io,"abbrev $name : List Ticket")
            lines=["  ($(x.w), $(emit(x.ts)), $(x.event), $(emit(x.ss)))" for x in items]
            println(io,isempty(items) ? "$name = []" : "$name = [\n"*join(lines,",\n")*" ]")
        end
        println(io,"""
        pub result : replay image root rows fits ≡ some output
        result = refl
        """)
        if !isempty(r.omit)
            index=only(r.omit)
            println(io,"""
            abbrev pub checked : S.Image
            checked = omit_body image $index
            pub without_stale_code : replay checked root rows fits ≡ some output
            without_stale_code = refl
            """)
        end
    end
end

# Human-readable indexes, never input to the verifier. Methods and type
# descriptors in the live certificate retain their Julia identities.
function record(dir,r,stats,links)
    println(stats,join((r.id,r.visits,length(r.rows),length(r.fits),length(r.bodies),r.total,
                        r.n,r.nb,r.hidden,r.count,length(r.extra),length(r.omit)), '\t'))
    for (kind,rows) in (("choose",r.rows),("fit",r.fits))
        for t in rows
            println(links,join((r.id,kind,t.w,t.event,t.a.id,t.a.body.id), '\t'))
        end
    end
    proof(dir,r)
end
function category(m)
    m.module===Proxy && return "adapter"
    m.module===Main.Prelude && return "prelude"
    m.module===Main && return startswith(string(m.name),"t001_") ? "entry" : "display"
    "library"
end
function indexes(dir,c)
    open(joinpath(dir,"bodies.tsv"),"w") do io
        println(io,"id\tclass\tmodule\tname\tsignature\tnargs\tvarargs\tslots\tstatements")
        for b in sort!(collect(values(c.bodies));by=x->x.id)
            m=b.method
            println(io,join((b.id,category(m),m.module,m.name,m.sig,m.nargs,m.isva,b.code.slotnames,length(b.code.code)),'\t'))
        end
    end
    open(joinpath(dir,"answers.tsv"),"w") do io
        println(io,"id\tclass\tbody\tquery\tstatics\towner")
        for (owner,table) in [(:shared,c.queries); sort!(collect(pairs(c.owned));by=first)]
            for a in sort!(collect(values(table));by=x->x.id)
                println(io,join((a.id,category(a.body.method),a.body.id,a.query,a.statics,owner),'\t'))
            end
        end
    end
end
