// List all attempts, including timeouts. Compare the complete observation
// to the unproved driver and to both untouched Julia runs. The wrapped
// Julia reference supplies the name of the exception in a failed run.
import {existsSync,readFileSync,writeFileSync} from "node:fs"
import {wanted} from "../../docs/frontier/rfc02/evaluator/answer"
const W=process.env.EVAL_WORK!
const read=(file:string)=>readFileSync(W+"/"+file,"utf8")
const json=(file:string)=>JSON.parse(read(file+".json"))
const have=(file:string)=>existsSync(W+"/"+file)
const [file,...attempts]=process.argv.slice(2)
const ids=Object.keys(json("names")).sort()
const historic=new Set(read("right").trim().split(/\s+/))
const history=new Map(readFileSync("docs/frontier/rfc02/yardstick/table-repaired.tsv","utf8")
  .trimEnd().split("\n").map(line=>{const a=line.split("\t");return [a[0],a[2]] as const}))
const rows=[["id","previous","judge","moves","stage","limit_s","elapsed_s","outcome","ending","unproved","wrapped","rc1_1","rc1_2","fuel","completed_moves"]]
const runs=[["id","batch","stage","limit_s","elapsed_s","fuel","completed_moves","outcome","requests","detail"]]
function why(r:any){
  if(r.end==="no view")return "no view"
  if(r.reason==="over")return "over"
  if(!r.reason.startsWith("Error:"))return r.reason
  const killed=/SIG(KILL|TERM)\b/.test(r.reason)||r.reason.includes("playback limit")
  return killed&&r.wall>=r.limit-0.1?"timeout":"driver error"
}
function detail(r:any){
  if(r.reason.includes("Unexpected token"))return "wide literal"
  if(r.reason.includes("playback limit"))return "playback limit"
  return r.reason.match(/SIG(KILL|TERM)\b/)?.[0]??"-"
}
const details=(r:any)=>[String(r.fuel??2000000000),String(r.moves??"-")]
const queue:{id:string,moves:number}[]=[]
const totals=new Map<string,number>()
function issue(reason:string){
  totals.set(reason,(totals.get(reason)??0)+1)
  return reason
}
type Answer={out:string,err:string,end:string}
const equal=(a:Answer,b:Answer)=>["end","out","err"].filter(k=>a[k as keyof Answer]!==b[k as keyof Answer]).join("+")||"ok"
type Raw={out:number[],status:number,err:string}
function direct(expected:Answer,raw:Raw) {
  let end="came_back",err=raw.err,kind="-"
  if(expected.end.startsWith("fell ")&&raw.status===1){
    const marker="ERROR: LoadError: "
    const k=err.indexOf(marker)
    if(k>=0){
      const name=err.slice(k+marker.length).match(/^(?:[\w.]+\.)?(\w+(?:Error|Exception))(?=:| with )/)
      if(name)kind=name[1]
      err=err.slice(0,k)
    }
    // Some exceptions print only their message. Report when the image
    // supplied the name rather than the diagnostic.
    end=kind==="-"?expected.end:"fell "+kind
    if(kind==="-")kind="image"
  }else if(expected.end.startsWith("left "))end="left "+raw.status
  else if(raw.status!==0)end="status "+raw.status
  return {status:raw.status,kind,end,err:Buffer.from(err).toString("hex"),out:Buffer.from(raw.out).toString("hex")}
}
const refs=[["id","unproved_end","moves","out_bytes","err_bytes","wrapped","rc1_1","rc1_2","status_1","kind_1","status_2","kind_2"]]
function wrapped(id:string){
  const runner=read("project/src/Run"+id+".antt"),image=read("project/src/"+id+"Image.antt")
  const {out,err}=wanted(runner,image,"answer")
  const [,list,index]=runner.match(/^answer = report \w+ \(nth (\w+) (\d+)\)/m)!
  const row=image.slice(image.indexOf("\n"+list+" = [")).split(/\n(?=  \()/)[Number(index)+1]
  let end="came_back"
  if(list==="throws"){
    const m=row.match(/^\s*\([^,]*,\s*(sym\b|(?:struct|bits|ref) (?:\(named )?([^\s()]+))/)
    end=m?"fell "+(m[2]?.replace(/′$/,"").replace(/^'(.*)'$/,"$1")??"Symbol"):"unknown"
  }
  if(list==="leavers")end="left "+row.match(/^\s*\([^,]*,\s*(\d+)/)?.[1]
  return {end,out:out.toString("hex"),err:err.toString("hex")}
}
for(const id of ids){
  const old=historic.has(id)
  const a=have("answers/"+id+".json")?json("answers/"+id):null
  const judge=a?.verdict??(!have("logs/"+id+".export")?"not exported":read("logs/"+id+".export").startsWith("OK ")?"no answer":"export failed")
  if(old!==(history.get(id)==="right"))throw Error(id+" inconsistent historical set")
  const row=[id,history.get(id)??"-",judge,String(a?.moves??"-")]
  let raw:ReturnType<typeof direct>[]=[]
  let w:Answer|undefined
  if(a&&(old||judge==="right")){
    w=wrapped(id)
    raw=json("rc1/"+id).map((t:Raw)=>direct(w!,t))
    if(raw.length!==2)throw Error(id+" reference runs")
    refs.push([id,a.end,String(a.moves),String(a.out.length/2),String(a.err.length/2),equal(a,w),
      ...raw.map(t=>equal(a,t)),...raw.flatMap(t=>[String(t.status),t.kind])])
  }
  const results=attempts.filter(k=>have(k+"/"+id+".json")).map(k=>{
    const r=json(k+"/"+id)
    runs.push([id,k,r.stage,String(r.limit),r.wall.toFixed(3),...details(r),why(r),String(r.requests??"-"),detail(r)])
    return r
  })
  const result=results.find(r=>why(r)==="over")??results.at(-1)
  for(const r of results){
    if(why(r)!=="over")continue
    if(r.moves!==result.moves||r.requests!==result.requests||equal(r,result)!=="ok")throw Error(id+" different replays")
  }
  if(!result){
    let why="outside"
    if(!a||old||judge==="right"){
      if(!a)why=judge
      else if(!have("shared/"+id))why="no state"
      else {
        why="pending"
        queue.push({id,moves:a.moves})
      }
    }
    rows.push([...row,"-","-","-",issue(why)])
    continue
  }
  const r=result
  row.push(r.stage,String(r.limit),r.wall.toFixed(3))
  if(why(r)!=="over"){
    rows.push([...row,issue(why(r)),"-","-","-","-","-",...details(r)])
    if(why(r)==="driver error")console.error(id,r.reason)
    continue
  }
  if(!w)throw Error(id+" outside both right sets")
  const u=equal(r,a),v=equal(r,w)
  if(raw.length!==2||r.moves!==a.moves)throw Error(id+" reference runs or move count")
  const d=raw.map(t=>equal(r,t))
  const good=[u,v,...d].every(x=>x==="ok")
  const end=r.end.startsWith("stopped ")?"stopped":r.end
  rows.push([...row,issue(good?"match":"check"),end,u,v,...d,...details(r)])
  if(!good)console.log(id,end,a.end,w.end,u,v,...d)
}
writeFileSync(W+"/"+file+"-answers.tsv",refs.map(row=>row.join("\t")+"\n").join(""))
writeFileSync(W+"/"+file+"-runs.tsv",runs.map(row=>row.join("\t")+"\n").join(""))
writeFileSync(W+"/"+file+".tsv",rows.map(row=>row.concat(Array(rows[0].length-row.length).fill("-")).join("\t")+"\n").join(""))
writeFileSync(W+"/"+file+".queue",queue.sort((a,b)=>a.moves-b.moves).map(x=>x.id+"\n").join(""))
console.log(Object.fromEntries(totals))
