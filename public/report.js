import {nudgeTitles} from './address.js'
import {quoted} from './discussion.js'
import {html,time,roles,states,labels,version,status} from './ui.js'
import {reportStyle} from './layout.js'

const levels={normal:'一般',high:'重要',urgent:'紧急'}
const palette={passed:'#09866f',retest:'#365ed6',ready:'#8060b7',doing:'#c58618',issue:'#cf5738',blocked:'#7b8699',pending:'#a2b3cf'}
const events=t=>t.events.filter(e=>!e.moderatedAt)
const pictures=e=>e.deletedAt?[]:e.pics||[]
const reference=(t,e)=>e?.replyTo!==undefined&&!e.deletedAt?quoted(t.events[e.replyTo]):''
const decision=e=>e?.resolvedAt?'已解决 · '+e.resolvedBy+' · '+time(e.resolvedAt):''
const content=e=>e?.deletedAt?'':[e?.mentions?.map(m=>'@'+m.name).join(' '),e?.note].filter(Boolean).join('\n')
const titleOf=e=>e?.nudge?nudgeTitles[e.nudge]:e?.action==='comment'?(e.replyTo!==undefined?'引用回复':'发起讨论'):labels[e?.action]||''
const change=e=>e?.deletedAt?(e.withdrawn?'已撤回':'内容已删除')+' '+time(e.deletedAt):e?.editedAt?'已编辑 '+time(e.editedAt):''
const release=(board,e)=>e?.release?board.releases.find(r=>r.id===e.release):null
const file=(board,e)=>e?.deletedAt?'':release(board,e)?.file?.name||''
const stateBadge=t=>`<span class="state ${status(t)}">${states[status(t)]}</span>`
const write=s=>s?`<p class="copy">${html(s)}</p>`:''
const url=s=>s&&/^https:\/\//i.test(s)?`<a href="${html(s)}" rel="noreferrer" target="_blank">${html(s)}</a>`:html(s)
const pad=n=>String(n).padStart(2,'0')
export function summarize(items){
  const total=items.length,counts=Object.fromEntries(Object.keys(palette).map(k=>[k,0]))
  let photos=0,records=0,late=0
  for(const t of items){
    const s=status(t)
    counts[s]++
    if(t.pic)photos++
    if(['pending','issue','doing','blocked'].includes(s)&&t.assignment?.due&&Date.parse(t.assignment.due+'T23:59:59.999+08:00')<Date.now())late++
    for(const e of events(t)){records++;photos+=pictures(e).length}
  }
  const passed=counts.passed
  const segments=Object.entries(counts).filter(([,n])=>n).map(([key,n])=>({key,n,label:states[key],color:palette[key]}))
  return {total,passed,late,photos,records,segments,percentage:total?Math.round(100*passed/total):0}
}
export function ribbon(){
  return `<svg viewBox="0 0 360 124" preserveAspectRatio="none" class="ribbon" aria-hidden="true">${Array.from({length:22},(_,i)=>`<path d="M-3 ${28+i*3} C 92 ${165-i*4} 153 ${-100+i*6} 251 ${70-i} C 299 ${155-i*5} 333 ${94-i*4} 369 ${24+i*3}" />`).join('')}</svg>`
}
function csvLine(row){
  const cell=x=>{
    const s=String(x??'')
    return '"'+(/^\s*[=+\-@]/.test(s)?"'":'')+s.replaceAll('"','""')+'"'
  }
  return row.map(cell).join(',')+'\r\n'
}
const columns=['编号','验收项','操作或要求','预期','当前状态','版本','提交人','角色','提交时间','操作','意见','版本地址','截图数','优先级','来源页','甲方原文','整体验收','负责人','截止日期','记录变更','修改说明文件','引用记录','讨论结论','所属项目','导出范围','导出时间']
function csvRows(t,ctx){
  const list=events(t)
  return (list.length?list:[null]).map(e=>csvLine([t.id,t.title,t.steps,t.expected,states[status(t)],'V'+(e?.version||1),e?.by,roles[e?.role],e?time(e.time):'',titleOf(e),content(e),e?.deletedAt?'':e?.url,e?pictures(e).length:0,levels[e?.priority],t.page,t.original,ctx.board.confirmed?'已确认':'未确认',t.assignment?.name,t.assignment?.due,change(e),file(ctx.board,e),reference(t,e),decision(e),ctx.project.title,ctx.title,ctx.stamp]))
}
function signatures(ctx){
  return (ctx.board.signoffs||[]).map((sign,i,list)=>{
    const current=ctx.board.confirmed&&i===list.length-1
    if(ctx.csv){
      const row=['项目确认',sign.project,'','',sign.count+' 项','',sign.by,'甲方验收',time(sign.time),'确认整体验收',sign.note,sign.url,0,'','','',current?'当前确认':'历史记录']
      row.length=columns.length-3
      return csvLine([...row,ctx.project.title,ctx.title,ctx.stamp])
    }
    return `<section class="signature"><h3>${current?'当前确认':'历史确认'} · ${html(sign.by)}</h3>
      <small>${time(sign.time)}　共 ${sign.count} 项</small>${write(sign.note)}
      <p>${html(sign.project)}　${url(sign.url)}</p>
      <small>${sign.versions.map(([id,v])=>html(id)+' V'+v).join('，')}</small></section>`
  }).join('')
}
function cover(ctx){
  const {project,items,title,board,stamp,stats:s}=ctx
  const bar=s.segments.map(a=>`<i style="width:${100*a.n/s.total}%;background:${a.color}"></i>`).join('')
  const legend=s.segments.map(a=>`<span><i style="background:${a.color}"></i>${a.label} <b>${a.n}</b></span>`).join('')
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
  <title>${html(project.title)} · 项目验收报告 · ${html(title)}</title><style>${reportStyle}</style></head>
  <body><main id="overview"><section class="sheet home">
  <header><div class="logo"><span>✓</span>合见 ACCORD</div><small>designed by 笃问</small></header>
  <div class="cover">${ribbon()}<div class="kicker">项目验收报告</div>
    <h1>${html(project.title)}</h1>
    <div class="meta"><strong>${html(title)}</strong><span>导出于 ${stamp}</span></div>
    ${project.url?`<div class="site">${url(project.url)}</div>`:''}
  </div>
  <div class="metrics">
    <div><small>验收通过率</small><strong class="percent">${s.percentage}%</strong></div>
    <div><small>已通过 / 共计</small><strong>${s.passed} <em>/ ${s.total}</em></strong></div>
    <div><small>尚未通过</small><strong>${s.total-s.passed}</strong></div>
    <div><small>协作记录</small><strong>${s.records}</strong></div>
    <div><small>已逾期</small><strong>${s.late}</strong></div>
  </div>
  <div class="track">${bar}</div><div class="legend">${legend}</div>
  <div class="conclusion"><b>项目整体验收</b><span>${board.confirmed?'甲方已确认':'尚未确认'}</span><span>${ctx.photos?'内含 '+s.photos+' 张图片':'文字版 · 未嵌入图片'}</span></div>
  <section id="index"><div class="between"><h2>验收目录</h2><small class="screen">点击条目查看详情</small></div>
    <table><thead><tr><th>编号</th><th>验收项</th><th>负责人</th><th>截止日期</th><th>状态</th></tr></thead><tbody>
    ${items.map((t,i)=>`<tr><td><a href="#item-${i+1}">${html(t.id)}</a></td><td><a href="#item-${i+1}">${html(t.title)}</a></td><td>${html(t.assignment?.name||'—')}</td><td>${html(t.assignment?.due||'—')}</td><td>${stateBadge(t)}</td></tr>`).join('')}
    </tbody></table>
  </section>
  ${board.signoffs?.length?`<section class="signs"><h2>项目确认记录</h2>${signatures(ctx)}</section>`:''}
  </section>`
}
function itemHeader(ctx,t,i){
  const assigned=t.assignment
  return `<article class="sheet ${ctx.photos&&t.pic?'illustrated':''}" id="item-${i+1}">
    <div class="between folio"><small>${html(ctx.project.title)}　 /　 ${html(t.section||ctx.title)}</small><a href="#index">返回目录 ↑</a></div>
    <div class="entry-title"><span class="code">${html(t.id)}</span><h2>${html(t.title)}</h2><small>V${version(t)}</small>${stateBadge(t)}</div>
    ${assigned?`<p class="task">负责人　${html(assigned.name)}　${assigned.due?'截止 '+html(assigned.due):''}</p>`:''}
    ${t.steps?`<h3>操作与要求</h3>${write(t.steps)}`:''}
    ${t.checks?.length||t.expected?`<section class="criteria"><h3>验收标准</h3>${t.checks?.length?`<ol>${t.checks.map(c=>`<li>${html(c)}</li>`).join('')}</ol>`:write(t.expected)}</section>`:''}
    ${t.original?`<h3>甲方原文 <small>${html(t.source)} · 第 ${html(t.page)} 页</small></h3>${write(t.original)}`:''}`
}
function journal(t,e,board){
  const parent=reference(t,e),doc=file(board,e)
  const note=content(e)
  const label=titleOf(e),edited=change(e),solved=decision(e)
  return `<div class="event"><div class="event-head"><b>${html(label)} · V${e.version}</b>
    ${levels[e.priority]?`<strong>${levels[e.priority]}</strong>`:''}
    <span>${html(e.by)} · ${html(roles[e.role])}</span><small>${time(e.time)}</small></div>
    ${edited?`<small>${edited}</small>`:''}${parent?`<blockquote>引用　${html(parent)}</blockquote>`:''}
    ${!e.deletedAt&&e.title?`<h4>${html(e.title)}</h4>`:''}${write(note)}
    ${!e.deletedAt&&e.url?`<p>${url(e.url)}</p>`:''}
    ${doc?`<p>修改说明文件　${html(doc)}（登录项目下载）</p>`:''}
    ${solved?`<small>${html(solved)}</small>`:''}</div>`
}
function finish(ctx){
  return `<footer>合见 ACCORD　 /　 ${html(ctx.title)}　 /　 ${ctx.stamp}<br>本报告含项目协作信息，请仅向获授权人员提供。</footer></main>
    <a class="jump screen" href="#index">↑ 目录</a></body></html>`
}
async function readImage(url,signal){
  const response=await fetch(url,{signal,cache:'no-store'})
  if(!response.ok)throw Error('图片读取失败')
  const blob=await response.blob()
  if(!blob.size||!/^image\/(jpeg|png|webp)$/i.test(blob.type))throw Error('图片格式无效')
  return new Promise((resolve,reject)=>{
    const reader=new FileReader()
    const abort=()=>reader.abort()
    signal.throwIfAborted()
    signal.addEventListener('abort',abort,{once:true})
    reader.onload=()=>resolve(reader.result)
    reader.onerror=reader.onabort=()=>reject(reader.error||new Error('已取消'))
    reader.onloadend=()=>signal.removeEventListener('abort',abort)
    reader.readAsDataURL(blob)
  })
}
// Keep the file in chunks so the browser need not construct one enormous HTML string.
export async function makeReport(options,signal,progress){
  const now=new Date(),date=now.getFullYear()+'-'+pad(now.getMonth()+1)+'-'+pad(now.getDate())
  const ctx={...options,stamp:time(+now)}
  const {project,items,title,board,csv,photos,stats,src}=ctx
  const name=('合见-'+project.title+'-'+title+'-'+date+(csv?'':photos?'':'-文字版')).replace(/[\\/:*?"<>|\x00-\x1f]/g,'-')+(csv?'.csv':'.html')
  const parts=csv?['\ufeff',csvLine(columns)]:[cover(ctx)]
  const queue=[]
  const figure=(id,t,caption)=>{
    if(!id||!photos||csv)return
    parts.push(`<figure><img alt="${html(caption)}" src="`)
    queue.push({url:src(id),code:t.id,slot:parts.length})
    parts.push('',`"><figcaption>${html(t.id)}　 /　 ${html(caption)}</figcaption></figure>`)
  }
  const work=items.length+(csv||!photos?0:stats.photos)+1
  let done=0,lastYield=performance.now()
  for(const [i,t] of items.entries()){
    signal.throwIfAborted()
    if(csv)parts.push(...csvRows(t,ctx))
    else{
      parts.push(itemHeader(ctx,t,i))
      figure(t.pic,t,'甲方原始反馈'+(t.page?' · 第 '+t.page+' 页':''))
      const list=events(t)
      if(list.length)parts.push(`<h3 class="history">协作记录　<small>${list.length} 条</small></h3>`)
      for(const e of list){
        parts.push(journal(t,e,board))
        pictures(e).forEach((id,j)=>figure(id,t,titleOf(e)+' · '+e.by+' · 截图 '+(j+1)))
      }
      parts.push('</article>')
    }
    done++
    if(performance.now()-lastYield>15||done===items.length){
      progress(done/work,'整理验收记录',done+' / '+items.length+' 项')
      await new Promise(r=>setTimeout(r,0))
      lastYield=performance.now()
    }
  }
  parts.push(csv?signatures(ctx):finish(ctx))
  let next=0,received=0
  async function worker(){
    while(next<queue.length){
      signal.throwIfAborted()
      const job=queue[next++]
      try{parts[job.slot]=await readImage(job.url,signal)}
      catch{throw Error(job.code+' 的图片未能读取。请检查网络或登录状态，重试后仍有问题可导出文字版。')}
      progress(++done/work,'嵌入项目图片',++received+' / '+queue.length+' 张')
    }
  }
  if(queue.length)await Promise.all(Array.from({length:Math.min(3,queue.length)},worker))
  signal.throwIfAborted()
  progress(done/work,'生成'+(csv?'表格':'离线报告'),'正在打包')
  await new Promise(r=>setTimeout(r,0))
  signal.throwIfAborted()
  const blob=new Blob(parts,{type:(csv?'text/csv':'text/html')+';charset=utf-8'})
  return {blob,name}
}
