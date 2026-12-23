import {$,$$,html,roles,icon,btn,openDialog,modal,status} from './ui.js'
import {canReceive,remainingDelay,nudgeTitles} from './address.js'

const kindText={review:'甲方验收',fix:'开发人员与交付方'}
const who=m=>`<span class="at-face rc-${m.role}">${html(Array.from(m.name)[0])}</span><span class="at-who"><b>${html(m.name)}</b>${m.alias?'<small>'+html(m.alias)+'</small>':''}</span>`
const shown=members=>members.map(m=>members.some(x=>x!==m&&x.name===m.name&&x.role===m.role)?{...m,alias:'成员 '+m.id.slice(-6)}:m)
export function tags(event,actor,events,index){
  if(!event.mentions?.length||event.deletedAt)return ''
  const follow=events&&event.nudge&&event.actor===actor
  const answers=follow?new Set(events.filter(x=>x.replyTo===index&&!x.deletedAt&&!x.moderatedAt).map(x=>x.actor)):null
  return `<div class="at-tags">${event.nudge?'<strong>'+nudgeTitles[event.nudge]+'</strong>':''}${event.mentions.map(m=>
    `<span class="${m.id===actor?'at-me':''}" title="${roles[m.role]}">@${html(m.name)}${m.id===actor?'（我）':''}${follow?`<small class="${answers.has(m.id)?'at-done':''}">${answers.has(m.id)?'已回复':'未回复'}</small>`:''}</span>`).join('')}</div>`
}
export function addresses(dr){
  return dr.mentions?.map(m=>m.id)||[]
}
export function contactButton(t){
  if(status(t)==='passed')return ''
  return `<div class="nudge-actions">${btn('nudge','催验收','check','tiny','review')}${btn('nudge','催修改','bell','tiny','fix')}</div>`
}
let menu,serial=0
const closeMenu=()=>{menu?.close();menu=null}
document.addEventListener('pointerdown',e=>{
  if(menu&&!menu.bar.contains(e.target)&&menu.input!==e.target)closeMenu()
},true)
document.addEventListener('focusin',e=>{
  if(menu&&!menu.bar.contains(e.target)&&menu.input!==e.target)closeMenu()
})
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&menu){
    e.preventDefault();e.stopPropagation()
    const input=menu.input
    closeMenu();input.focus({preventScroll:true})
  }
},true)
window.addEventListener('resize',()=>menu?.place())
document.addEventListener('scroll',e=>{
  if(menu&& !menu.bar.contains(e.target))menu.place()
},true)

export function bindMentions(input,dr,people){
  if(!input||!people||input.atBar)return
  const id='mentions-'+(++serial)
  const bar=document.createElement('div')
  bar.className='at-bar'
  bar.innerHTML=`<button class="at-trigger" type="button" aria-expanded="false" aria-controls="${id}" aria-label="提及项目成员"><b>@</b> 提及成员</button>
    <div class="at-chosen"></div><div class="at-menu" popover="manual">
      <input placeholder="搜索姓名或角色" type="search" aria-label="搜索项目成员" autocomplete="off">
      <div class="at-options" role="listbox" id="${id}" aria-label="项目成员"></div>
      <small>选中后显示为标签，提交时发送站内提醒</small></div>`
  const holder=input.closest('label')||input
  holder.after(bar)
  const trigger=$('.at-trigger',bar),panel=$('.at-menu',bar),search=$('input',bar),options=$('.at-options',bar)
  let candidates=[],cursor=0,range=null
  const chipList=$('.at-chosen',bar)
  function paint(){
    chipList.innerHTML=(dr.mentions||[]).map((m,i)=>`<button type="button" class="at-chip" data-remove="${i}" title="移除 ${html(m.name)}">${html('@'+m.name)}${icon('close')}</button>`).join('')
    trigger.innerHTML='<b>@</b> '+(dr.mentions?.length?'再提及':'提及成员')
  }
  input.atBar={paint}
  function place(){
    if(!bar.isConnected){closeMenu();return}
    const box=trigger.getBoundingClientRect(),w=Math.min(334,innerWidth-20)
    const below=box.bottom+6,above=box.top-6
    const up=innerHeight-below<280&&above>innerHeight-below
    panel.style.width=w+'px'
    panel.style.maxHeight=Math.max(110,Math.min(340,(up?above:innerHeight-below)-8))+'px'
    panel.style.left=Math.max(10,Math.min(box.left,innerWidth-w-10))+'px'
    panel.style.top=Math.max(6,Math.min(innerHeight-panel.offsetHeight-6,up?above-panel.offsetHeight:below))+'px'
  }
  function close(){
    if(panel.matches(':popover-open'))panel.hidePopover()
    trigger.setAttribute('aria-expanded','false')
    input.removeAttribute('aria-controls')
    for(const el of [input,search])el.removeAttribute('aria-activedescendant')
    range=null
  }
  function pick(i){
    const member=candidates[i]
    if(!member)return
    dr.mentions??=[]
    if(dr.mentions.length>=50)return
    dr.mentions.push(member)
    if(range){
      input.setRangeText('',range.start,range.end,'end')
      input.dispatchEvent(new Event('input',{bubbles:true}))
    }
    paint();closeMenu();input.focus({preventScroll:true})
  }
  function active(){
    const list=$$('button',options)
    list.forEach((el,i)=>el.setAttribute('aria-selected',i===cursor))
    const el=list[cursor],field=range?input:search
    if(el){field.setAttribute('aria-activedescendant',el.id);el.scrollIntoView({block:'nearest'})}
    else field.removeAttribute('aria-activedescendant')
  }
  function filter(query){
    cursor=0
    const q=query.toLocaleLowerCase().trim()
    candidates=shown(people()).filter(m=>!dr.mentions?.some(x=>x.id===m.id)&&(m.name+' '+roles[m.role]+' '+(m.alias||'')).toLocaleLowerCase().includes(q))
    options.innerHTML=candidates.map((m,i)=>`<button type="button" id="${id}-${i}" data-pick="${i}" role="option" tabindex="-1">${who(m)}<small>${roles[m.role]}</small></button>`).join('')||'<p>没有匹配的项目成员</p>'
    if(dr.mentions?.length>=50){options.innerHTML='<p>一次最多提及 50 位成员</p>';candidates=[]}
    place();active()
  }
  function open(textRange=null,query=''){
    if(menu?.bar!==bar)closeMenu()
    menu={bar,input,close,place}
    range=textRange
    search.hidden=!!range
    if(!panel.matches(':popover-open'))panel.showPopover()
    trigger.setAttribute('aria-expanded','true')
    input.setAttribute('aria-controls',id)
    search.value=''
    filter(query)
    if(!range)search.focus({preventScroll:true})
  }
  function match(){
    const end=input.selectionStart
    const found=input.value.slice(0,end).match(/(?:^|[^a-zA-Z0-9_.+-])[@＠]([^@\s＠]{0,40})$/u)
    if(found&&end===input.selectionEnd)open({start:end-found[1].length-1,end},found[1])
    else if(menu?.bar===bar)closeMenu()
  }
  function keys(e){
    if(menu?.bar!==bar||e.isComposing)return
    if(['ArrowDown','ArrowUp','Enter'].includes(e.key)&&!e.ctrlKey&&!e.metaKey&& !e.shiftKey){
      e.preventDefault();e.stopImmediatePropagation()
      if(e.key==='Enter')pick(cursor)
      else if(candidates.length){cursor=(cursor+(e.key==='ArrowDown'?1:-1)+candidates.length)%candidates.length;active()}
    }else if(['Tab','ArrowLeft','ArrowRight','Home','End'].includes(e.key)&&range)closeMenu()
  }
  trigger.onclick=()=>menu?.bar===bar?closeMenu():open()
  search.oninput=()=>filter(search.value)
  for(const el of [input,search])el.addEventListener('keydown',keys,true)
  input.addEventListener('input',e=>{if(!e.isComposing)match()})
  input.addEventListener('compositionend',match)
  input.addEventListener('click',()=>{if(menu?.bar===bar)closeMenu()})
  options.onpointerdown=e=>{if(e.pointerType==='mouse')e.preventDefault()}
  options.onclick=e=>{const b=e.target.closest('button');if(b)pick(+b.dataset.pick)}
  chipList.onclick=e=>{
    const b=e.target.closest('button')
    if(b){dr.mentions.splice(+b.dataset.remove,1);paint();input.focus({preventScroll:true})}
  }
  paint()
}

export function nudgeDialog(kind,t,data){
  const reviewing=kind==='review',label=nudgeTitles[kind]
  const target=t.assignment?.id
  const people=shown((data.people||[]).filter(m=>canReceive(kind,m,t)))
  const sorted=people.sort((a,b)=>Number(b.id===target)-Number(a.id===target))
  const defaults=reviewing?['请帮忙验收这一项，有问题可以直接在这里回复。','已完成调整，请抽空复验并提交结果。']:['请帮忙跟进这项修改，完成后请发起复验。','请同步当前进度和预计完成时间。']
  const selectable=sorted.filter(m=>!remainingDelay(t,data.actor,kind,m.id,Date.now()))
  const preferred=selectable.find(m=>m.id===target)||(selectable.length===1?selectable[0]:null)
  const rows=sorted.map(m=>{
    const wait=remainingDelay(t,data.actor,kind,m.id,Date.now())
    return `<label class="nudge-member">
      <input type="checkbox" name="recipient" value="${html(m.id)}" ${m===preferred?'checked':''} ${wait?'disabled':''}>
      ${who(m)}${m.id===target?'<em>负责人</em>':''}<small>${wait?'已提醒 · '+Math.ceil(wait/60000)+' 分钟后可重试':roles[m.role]}</small>
    </label>`
  }).join('')
  openDialog(label,`<form id="nudgeForm" class="stack" data-kind="${kind}">
    <div class="nudge-context"><b>${html(t.id)}</b><span>${html(t.title)}</span></div>
    <div class="spread"><strong>提醒${kindText[kind]}</strong>${selectable.length>1?'<button class="tiny bare" type=button id="nudgeAll">全选</button>':''}</div>
    ${rows?`<div class="nudge-list">${rows}</div>`:`<p class="nudge-none">本项目暂无可提醒的${kindText[kind]}。请联系管理员确认项目授权。</p>`}
    ${selectable.length?`<div class="nudge-copy">
      <div class="spread"><b>催办内容</b><div><button type="button" class="tiny bare" data-text="0">${reviewing?'请验收':'请修改'}</button>
      <button type="button" class="tiny bare" data-text="1">${reviewing?'请复验':'问进度'}</button></div></div>
      <textarea name="note" aria-label="催办内容" maxlength=3000 rows=3 required>${defaults[reviewing&&status(t)==='retest'?1:0]}</textarea></div>`:''}
    <small>内容会显示在协作记录里，仅所选成员收到站内提醒。催办不改变验收状态。</small>
    <div class="spread"><small id="nudgeTotal" aria-live="polite"></small>${selectable.length?'<button class="primary" type="submit">发送提醒</button>':btn('close','知道了','','soft')}</div>
  </form>`)
  const f=$('#nudgeForm',modal),note=$('textarea',f),send=$('[type=submit]',f),bulk=$('#nudgeAll',f)
  if(!note)return
  const picks=()=>$$('input:checked',f)
  function check(){
    const n=picks().length
    if(bulk)bulk.textContent=n===Math.min(50,selectable.length)?'取消全选':selectable.length>50?'选择前 50 人':'全选'
    $('#nudgeTotal').textContent='已选 '+n+' 人'+(n>50?'，一次最多 50 人':'')
    send.disabled=!n||n>50||!note.value.trim()
  }
  if(bulk)bulk.onclick=()=>{
    const all=picks().length===Math.min(50,selectable.length)
    $$('input:not(:disabled)',f).forEach((x,i)=>x.checked=!all&&i<50);check()
  }
  for(const b of $$('[data-text]',f))b.onclick=()=>{note.value=defaults[b.dataset.text];check();note.focus()}
  f.oninput=check;check()
}
