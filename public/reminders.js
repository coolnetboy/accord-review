import {$,$$,html,btn,time,icon,roles,labels} from './ui.js'
import {messageFor,nudgeTitles} from './address.js'
import {tags,addresses} from './mentions.js'
import {pack} from './draw.js'

const dialog=$('#replyCenter'),toast=$('#replyToast')
const phone=()=>matchMedia('(max-width:760px)').matches
const short=n=>n>99?'99+':n
const avatar=e=>`<span class="rc-avatar rc-${e.role}">${html(Array.from(e.by||'人')[0])}</span>`
const brief=e=>e.note||e.title||(e.pics?.length?'[截图]':labels[e.action])
const label=m=>m.event.nudge?nudgeTitles[m.event.nudge]:m.mentioned?'提到了你':m.direct?'回复了你':m.event.replyTo!=null?'新增回复':'发起讨论'
const visible=e=>e&&!e.deletedAt&&!e.moderatedAt
const motionOK=()=>document.documentElement.dataset.motion!=='off'&&!matchMedia('(prefers-reduced-motion: reduce)').matches
function animate(el,frames,duration=330){
  if(el&&motionOK())el.animate(frames,{duration,easing:'cubic-bezier(.22,.78,.22,1)'})
}
export function highlight(el){
  if(!el)return
  el.classList.remove('rc-highlight')
  void el.offsetHeight
  el.classList.add('rc-highlight')
  clearTimeout(el.rcTimer)
  el.rcTimer=setTimeout(()=>el.classList.remove('rc-highlight'),3600)
}

export function createReminders({request,reload,navigate,revision,emptyDraft,hasContent,connectPictures,thumbs}){
  const drafts=new Map()
  let scope='',state,board,receipts,all=[],byKey=new Map(),selected='',tab='unread',reading=false,hideTimer
  let generation=0
  const unread=()=>all.filter(m=>m.unread)
  const filtered=()=>all.filter(m=>tab==='all'||(tab==='tagged'?m.mentioned:tab==='mine'?m.direct:m.unread))
  const draft=()=>drafts.get(selected)
  const current=()=>byKey.get(selected)
  const writable=m=>state.role!=='viewer'&&!m.root.resolvedAt
  const hide=()=>{clearTimeout(hideTimer);toast.hidden=true;toast.replaceChildren()}
  const keep=()=>clearTimeout(hideTimer)
  const expire=()=>{keep();hideTimer=setTimeout(()=>{if(!toast.matches(':hover,:focus-within'))hide()},6800)}
  toast.onpointerenter=toast.onfocusin=keep
  toast.onpointerleave=toast.onfocusout=expire
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!toast.hidden)hide()})
  dialog.addEventListener('click',e=>{if(e.target===dialog){
    const r=dialog.getBoundingClientRect()
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()
  }})
  function reset(){
    ++generation
    hide();dialog.close();dialog.replaceChildren()
    scope=selected='';state=board=receipts=null;all=[];byKey.clear();drafts.clear()
  }
  function index(){
    all=[]
    for(const t of board.items){
      const roots=[]
      t.events.forEach((event,i)=>{
        const root=roots[i]=roots[event.replyTo]||event
        const msg=messageFor(t,i,state.actor)
        if(!msg)return
        const read=receipts.marks[msg.key]??!msg.notify
        all.push({...msg,t,i,event,parent:t.events[event.replyTo],root,rev:revision(t),unread:!read})
      })
    }
    all.sort((a,b)=>b.at-a.at||b.i-a.i)
    byKey=new Map(all.map(m=>[m.key,m]))
    for(const k of drafts.keys())if(!byKey.has(k))drafts.delete(k)
  }
  function sync(data,snapshot=data?.board,marks=data?.receipts,announce=false){
    if(!data?.project||!snapshot){reset();return}
    const id=[data.actor,data.project.id,data.role,data.project.tenantId].join('/')
    if(scope!==id)reset()
    const before=byKey,prior=current()
    state=data;scope=id;board=snapshot;receipts=marks||receipts||{version:'0',marks:{}}
    ++generation
    index()
    const fresh=announce&&state.profile?.notify!==false?unread().filter(m=>!before.has(m.key)):[]
    if(!toast.hidden){
      const msg=byKey.get(toast.dataset.key)
      if(!msg?.unread||msg.event.note!==before.get(msg.key)?.event.note||state.profile?.notify===false)hide()
    }
    paint()
    if(dialog.open){
      const now=current()
      const writing=now&&hasContent(draft())
      if(writing&&tab==='unread'&&!now.unread)tab='all'
      const field=document.activeElement
      const caret=field?.id==='rcText'?[field.selectionStart,field.selectionEnd,field.scrollTop]:null
      const same=prior&&now&&prior.key===now.key&&prior.unread===now.unread&&prior.rev===now.rev
      render(same)
      const input=$('#rcText')
      if(!same&&caret&&input&&prior?.key===selected){
        input.focus({preventScroll:true})
        input.setSelectionRange(caret[0],caret[1]);input.scrollTop=caret[2]
      }
    }
    if(fresh.length){
      const m=fresh.find(x=>x.mentioned)||fresh.find(x=>x.direct)||fresh[0]
      if(!document.querySelector('dialog[open]'))bubble(m,fresh.length)
      for(const x of fresh)if(stateCurrent(x))highlight($('#record-'+x.i))
    }
    return fresh.length
  }
  const stateCurrent=m=>$('.item.on')?.dataset.value===m.t.id
  function paint(){
    const waiting=unread(),counts=new Map()
    for(const m of waiting)counts.set(m.t.id,(counts.get(m.t.id)||0)+1)
    const bell=$('#replyBell')
    if(!bell)return
    bell.setAttribute('aria-label','提醒中心，'+waiting.length+' 条未读')
    const total=$('em',bell)
    total.textContent=short(waiting.length);total.hidden=!waiting.length
    for(const item of $$('#items .item')){
      const n=counts.get(item.dataset.value)
      $('.rc-count',item)?.remove()
      if(n)item.insertAdjacentHTML('beforeend',`<em class="rc-count" title="${n} 条未读">${short(n)}</em>`)
    }
    const t=$('.item.on')?.dataset.value
    const mine=$('.history [data-act=threadMode][data-value=mine]')
    if(mine){
      const n=waiting.filter(m=>m.t.id===t&&m.direct).length
      $('.rc-count',mine)?.remove()
      if(n)mine.insertAdjacentHTML('beforeend',`<em class="rc-count">${short(n)}</em>`)
    }
    const indexed=new Map(all.filter(x=>x.t.id===t).map(x=>[x.i,x]))
    for(const el of $$('.history article.event')){
      const msg=indexed.get(Number(el.id.slice(7)))
      el.classList.toggle('rc-unread',!!msg?.unread)
      const actions=$('.record-actions',el)
      if(!actions)continue
      $('[data-act=rcToggle]',actions)?.remove()
      if(msg)actions.insertAdjacentHTML('afterbegin',btn('rcToggle',msg.unread?'未读':'已读',msg.unread?'':'check','tiny bare rc-status',msg.key,'title="'+(msg.unread?'标为已读':'标为未读')+'"'))
    }
  }
  function bubble(m,n){
    toast.dataset.key=m.key
    toast.innerHTML=`<button type=button data-act="rcVisit" data-value="${m.key}" class="rc-preview">
      ${avatar(m.event)}<span><strong>${html(m.event.by)}　${label(m)}</strong>
      <small>${m.t.id} · ${html(m.t.title)}</small><span>${html(brief(m.event))}</span></span>
      <b>查看原文 ${icon('arrow')}</b></button>
      ${btn('rcHide','','close','bare icon','','aria-label="关闭提醒"')}
      ${n>1?btn('rcOpen','查看全部 '+n+' 条新消息','next','bare tiny rc-more'):''}`
    toast.hidden=false;expire()
    animate(toast,[{transform:'translateY(-12px) scale(.96)',opacity:0},{transform:'translateY(2px)',offset:.76},{transform:'none',opacity:1}],425)
    animate($('#replyBell svg'),[-6,18,-16,12,-6,0].map(a=>({transform:'rotate('+a+'deg)'})),690)
  }
  function row(m){
    const e=m.event
    return `<div class="rc-row ${m.mentioned?'rc-tagged':''} ${m.unread?'is-new':''} ${m.key===selected?'chosen':''}" data-key="${m.key}">
      <button type="button" data-act="rcPick" data-value="${m.key}" aria-current="${m.key===selected}">${avatar(e)}<span class="rc-summary">
        <span class="rc-author"><b>${html(e.by)}</b>${label(m)}</span>
        <span class="rc-excerpt">${html(brief(e))}</span>
        <small>${m.t.id} · ${html(m.t.title)}</small><time>${time(m.at)}</time></span></button>
        ${btn('rcToggle','<i></i>','','bare rc-dot',m.key,`title="${m.unread?'标为已读':'标为未读'}" aria-label="${m.unread?'标为已读':'标为未读'}"`)}
    </div>`
  }
  function message(e,cls,unread=false){
    if(!visible(e))return '<div class="rc-message rc-gone">原记录已删除</div>'
    return `<div class="rc-message ${cls} ${unread?'is-new':''}">
      <div>${avatar(e)}<b>${e.actor===state.actor?'我':html(e.by)}</b><small>${roles[e.role]}</small>
       ${unread?'<em>未读</em>':''}<time>${time(e.time)}</time></div>
      ${tags(e,state.actor)}
      <p><span class="rc-words">${html(e.note||e.title||(!e.pics?.length?labels[e.action]:''))}</span></p>
      ${e.pics?.length?thumbs(e.pics):''}${e.editedAt?'<small>已编辑</small>':''}</div>`
  }
  function reader(m){
    if(!m)return `<div class="rc-empty">${icon('seen')}<h3>${all.length?'当前没有更多消息':'还没有协作提醒'}</h3>
     <p>${all.length?'可以切换到全部查看历史讨论。':'其他成员发起讨论或回复时，会显示在这里。'}</p>${all.length?btn('rcTab','查看全部','','','all'):''}</div>`
    const {t,event:e,parent,i,key}=m
    const answers=t.events.filter(x=>x.actor===state.actor&&x.replyTo===i&&visible(x))
    return `<div class="rc-context">${btn('rcBack','','prev','bare icon','','aria-label="返回提醒列表"')}
     <div><small>${t.id}　/　${html(t.section||'验收项')}</small><h3>${html(t.title)}</h3></div>
     ${e.nudge&&state.role!=='viewer'&&t.events.at(-1)?.status!=='passed'?btn('rcAct',e.nudge==='review'?'去验收':'去处理','','tiny primary',key):''}
     ${btn('rcVisit','打开原文','arrow','tiny',key)}</div>
     <div class="rc-thread">${parent?message(parent,'rc-parent'):''}
     ${message(e,'rc-received',m.unread)}${answers.map(x=>message(x,'rc-answer')).join('')}</div>
     ${writable(m)?`<form id="rcAnswer" class="discussion-form">
      <div class="spread"><label for="rcText">回复 ${html(e.by)}</label>
        ${e.nudge&&!answers.length?btn('rcAck','收到，稍后'+(e.nudge==='review'?'验收':'跟进'),'check','tiny soft',key,'title="填入回复，确认后发送"'):''}</div>
      <textarea id="rcText" rows=2 maxlength=3000 placeholder="写下回复，或粘贴截图…">${html(draft()?.note)}</textarea>
      <div class="attachments"></div><div class="spread"><input type=file accept="image/png,image/jpeg,image/webp" multiple hidden>
        ${btn('upload','附截图','upload','tiny drop')}<button class="primary tiny" type="submit">${icon('arrow')}发送回复</button></div></form>`:
      `<small class="rc-info">${state.role==='viewer'?'你在本项目只有查看权限。':'讨论已解决，重新打开后可以继续回复。'}</small>`}
      <div class="rc-ops">${btn('rcToggle',m.unread?'标为已读':'标为未读','check','bare',key)}
       ${btn('rcNext',m.unread?(unread().length>1?'已读并下一条':'完成处理'):(unread().length?'下一条未读':'返回原文'),'next','rc-next',key)}</div>`
  }

  function render(preserve=false){
    const list=filtered(),n=unread().length
    if(!list.some(m=>m.key===selected)){selected=list[0]?.key||'';preserve=false}
    if(!selected)reading=false
    dialog.classList.toggle('rc-reading',reading)
    const title=$('.rc-head h2',dialog)
    title.innerHTML=`提醒中心 <em>${n}</em>`
    const tabs=$('.rc-tabs',dialog),rows=$('.rc-list',dialog),foot=$('.rc-foot',dialog)
    const y=rows.scrollTop,height=rows.scrollHeight
    tabs.innerHTML=[['unread','未读',n],['tagged','@我的',unread().filter(m=>m.mentioned).length],['mine','回复我的',unread().filter(m=>m.direct).length],['all','全部',0]]
      .map(([k,name,count])=>btn('rcTab',name+(count?' <em>'+short(count)+'</em>':''),'','bare',k,'aria-pressed="'+(tab===k)+'"')).join('')
    rows.innerHTML=list.map(row).join('')||`<div class="rc-empty">${icon('seen')}<b>${tab==='unread'?'未读已清空':'暂无相关消息'}</b></div>`
    foot.innerHTML=`<small>浏览时保留未读状态</small>${btn('rcAll','全部已读','seen','tiny bare','',n?'':'disabled')}`
    rows.scrollTop=preserve&&y>12?y+rows.scrollHeight-height:y
    if(preserve){
      const next=$('[data-act=rcNext]',dialog)
      if(next&&current()?.unread)next.innerHTML=icon('next')+(n>1?'已读并下一条':'完成处理')
      return
    }
    $('.rc-reader',dialog).innerHTML=reader(current())
    const f=$('#rcAnswer')
    if(f){
      if(!draft())drafts.set(selected,emptyDraft())
      const dr=draft(),text=$('textarea',f)
      connectPictures(f,dr)
      text.oninput=()=>dr.note=text.value
      text.onkeydown=e=>{
        if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&!e.isComposing){e.preventDefault();f.requestSubmit()}
      }
    }
    if(selected&&(!phone()||reading)){
      const thread=$('.rc-thread',dialog)
      const target=$('.rc-received',dialog)
      thread.scrollTop=Math.max(0,target.getBoundingClientRect().top-thread.getBoundingClientRect().top-90)
      animate(thread,[{opacity:.35,transform:'translateY(7px)'},{opacity:1,transform:'none'}])
      highlight(target)
    }
    if(!phone())$('.chosen',rows)?.scrollIntoView({block:'nearest'})
  }
  function open(){
    hide();reading=false;selected='';tab=unread().length?'unread':'all'
    dialog.innerHTML=`<div class="rc-head"><h2>提醒中心</h2><span>${html(state.project.title)}</span>
      ${btn('close','','close','bare icon','','aria-label="关闭提醒中心"')}</div>
      <div class="alert" role="alert"></div>
      <div class="rc-main"><div class="rc-left"><div class="rc-tabs"></div><div class="rc-list"></div><div class="rc-foot"></div></div>
      <div class="rc-reader"></div></div>`
    dialog.showModal();render()
    animate(dialog,[{opacity:0,transform:'translateY(18px) scale(.975)'},{opacity:1,transform:'none'}],395)
  }
  async function mark(keys,read){
    const result=await request({op:'markReplies',pid:state.project.id,keys,read})
    if(!result||!state)return false
    ++generation
    receipts=state.receipts=result
    index();paint()
    if(!byKey.get(toast.dataset.key)?.unread)hide()
    return true
  }
  async function visit(m,process=false){
    hide();dialog.close()
    if(await navigate(m,board.revision,process)&&currentScope(m)&&byKey.get(m.key).unread)await mark([m.key],true)
  }
  const currentScope=m=>byKey.get(m.key)?.event.time===m.event.time
  async function action(act,key){
    if(!state)return
    const m=byKey.get(key)
    switch(act){
      case 'rcOpen':open();break
      case 'rcHide':hide();break
      case 'rcTab':tab=key;selected='';reading=false;render();$('.rc-list',dialog).scrollTop=0;break
      case 'rcPick':if(m){selected=key;reading=true;render()}break
      case 'rcBack':reading=false;render();break
      case 'rcAck':{
        const input=$('#rcText')
        if(!input||!m||selected!==key)return
        const note=m.event.nudge==='review'?'收到，我会尽快验收。':'收到，我会跟进修改并同步进度。'
        if(!input.value.includes(note)&&input.value.length+note.length+1<=input.maxLength){
          input.value=note+(input.value?'\n'+input.value:'')
          input.dispatchEvent(new Event('input',{bubbles:true}))
        }
        input.focus();break
      }
      case 'rcAct':if(m)await visit(m,true);break
      case 'rcVisit':if(m)await visit(m);break
      case 'rcToggle':
        if(m&&await mark([key],m.unread)&&dialog.open)render()
        break
      case 'rcAll':{
        const keys=unread().map(x=>x.key)
        if(keys.length&&await mark(keys,true)&&dialog.open){tab='unread';selected='';reading=false;render()}
        break
      }
      case 'rcNext':{
        if(!m)break
        if(!m.unread&&!unread().length)return visit(m)
        if(m.unread&&!await mark([key],true))return
        if(!dialog.open)return
        const next=filtered().find(x=>x.unread)||unread()[0]
        if(!next||tab==='mine'&&!next.direct||tab==='tagged'&&!next.mentioned)tab='unread'
        selected=next?.key||'';render()
        break
      }
    }
  }
  async function send(form){
    const m=current(),d=draft()
    if(!m||!writable(m)||!d||d.busy)throw Error('暂时无法发送，请检查讨论状态或等待图片读取完成。')
    const note=d.note.trim()
    if(!note&&!d.pics.length)throw Error('请填写文字或附上截图。')
    const submit=$('[type=submit]',form)
    submit.disabled=true
    try{
      const r=await request({op:'comment',pid:state.project.id,item:m.t.id,rev:revision(m.t),replyTo:m.i,note,mentions:addresses(d),pics:await pack(d.pics)})
      if(!r)return
      drafts.delete(m.key)
      await reload()
      if(!dialog.open||!currentScope(m))return
      const thread=$('.rc-thread',dialog)
      if(!thread||selected!==m.key)return
      thread.scrollTop=thread.scrollHeight
      highlight($$('.rc-answer',thread).at(-1))
      $('.rc-answer:last-child',thread)?.insertAdjacentHTML('beforeend','<small class="rc-sent">已发送</small>')
    }finally{submit.disabled=false}
  }
  return {sync,paint,reset,action,send,draft,hide,
    unsaved:()=>[...drafts.values()].some(hasContent),
    get generation(){return generation},
    get board(){return board},
    get receipts(){return receipts}
  }
}
