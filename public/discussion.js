import {contactButton} from './mentions.js'
import {html,btn,time,labels,roles,icon} from './ui.js'

// References use the append-only event position. Quoted content is read at display time.
export function quoted(parent,guest=false){
  if(!parent||parent.deletedAt)return '原记录已删除'
  const source=guest?roles[parent.role]:parent.by
  const body=parent.note||parent.title||(parent.pics?.length?'[截图]':labels[parent.action])
  const text=Array.from(body.replace(/\s+/g,' '))
  return source+' · '+text.slice(0,86).join('')+(text.length>86?'…':'')
}
export const toMe=(entries,e,id)=>!e.deletedAt&&e.actor!==id&&e.replyTo!==undefined&&entries[e.replyTo]?.actor===id&&!entries[e.replyTo]?.deletedAt
export function quoteLink(parent,index,guest=false){
  const title=html(quoted(parent,guest))
  if(!parent||parent.deletedAt)return `<div class="quote missing">${title}</div>`
  return btn('jumpReply',title,'','quote',index,'title="定位到原记录"')
}
export function groups(events){
  const linked=[],roots=[]
  for(const [index,e] of events.entries()){
    const root=linked[e.replyTo]||{index,replies:[],last:index}
    linked[index]=root
    if(root.index===index)roots.push(root)
    if(e.moderatedAt)continue
    if(index!==root.index)root.replies.push(index)
    root.last=index
  }
  return roots.filter(g=>!events[g.index].moderatedAt||g.replies.length).sort((a,b)=>b.last-a.last)
}
export function discussionView(t,{admin,actor,canWrite,mode,entry,client}){
  const events=t.events
  const threads=groups(events)
  const count=events.filter(e=>!e.moderatedAt).length
  const selected=threads.filter(g=>{
    const root=events[g.index]
    if(mode==='open')return !root.resolvedAt&&(['comment','block'].includes(root.action)||g.replies.length)
    if(mode==='done')return root.resolvedAt
    if(mode==='mine')return g.replies.some(i=>toMe(events,events[i],actor))
    return true
  })
  const list=selected.map(({index,replies})=>{
    const root=events[index],resolved=!!root.resolvedAt
    const canResolve=canWrite&&!root.deletedAt&&(admin||actor===root.actor)&&(replies.length||['comment','block'].includes(root.action))
    return `<section class="thread ${resolved?'resolved':''}" data-thread="${index}">
      ${root.moderatedAt?'':entry(index,resolved)}
      ${replies.length||resolved||canResolve?`<div class="thread-nav actions">
        ${replies.length?btn('foldThread','收起 '+replies.length+' 条回复','','bare tiny',replies.length,'aria-expanded=true'):''}
        ${resolved?`<span class=solved title="${html(root.resolvedBy)} · ${time(root.resolvedAt)}">已解决</span>`:''}
        ${canResolve?btn('resolveThread',resolved?'重新打开':'标为已解决','','tiny bare right',index):''}
      </div>`:''}
      ${replies.length?`<div class=responses>${replies.map(i=>entry(i,resolved)).join('')}</div>`:''}
    </section>`
  }).join('')
  return `<div class="panel history">
    <div class="spread discussion-head"><h3>协作记录　<small>${count}</small></h3>
    ${canWrite&&!client?btn('reply','发起讨论','plus','tiny soft','-1'):''}</div>
    ${canWrite?contactButton(t):''}
    ${count?`<div class=discussion-tabs>${[['all','全部'],['open','讨论中'],['done','已解决'],['mine','回复我的']].map(([key,text])=>btn('threadMode',text,'','tiny bare',key,'aria-pressed="'+(mode===key)+'"')).join('')}</div>`:''}
    <div id=topicSlot></div>
    ${list||`<div class=empty>${icon('comment')}<p>${count?'暂无符合条件的讨论':'暂无记录'}</p><small>${count?'可切换到全部查看其他记录':'双方的意见与修改记录会显示在这里'}</small></div>`}
  </div>`
}
