import {brand,$,$$,html,time,icon,btn,openDialog,modal,zoom,notice,showError,copy,roles,states,labels,status,version,badge} from './ui.js'
import {attachments,renderPics,pack,bindPics,draw} from './draw.js'
import {guestURL,registration,submitRegistration,waiting,inbox,sharing,shareResult,copyPublic,loadGuest,guestSelect,guestImage,guestFilter,guestFile} from './access.js'
import {fileInput,bindFile,fileButton,uploadFile,getFile} from './files.js'
import {toMe,quoted,quoteLink,discussionView} from './discussion.js'
import {activation,invitation,firstLogin,setupDialog} from './activate.js'
import {openCenter,appear} from './center.js'
import {nudgeTitles} from './address.js'
import {addresses,bindMentions,tags,nudgeDialog} from './mentions.js'
import {createReminders,highlight} from './reminders.js'
import {openReport} from './export.js'

const root=$('#app'),api='/.netlify/functions/api'
const params=new URLSearchParams(location.search)
let pid=params.get('p')||'',group=['all','extra'].includes(params.get('g'))?params.get('g'):'main',round=params.get('r')||'',itemId=params.get('k')||''
let data,project,items=[],releases=[],current,team,client,developer,canWrite,filter='',search='',busy=false,newDraft,editDraft
const drafts=new Map()
const priorities={normal:'一般',high:'重要',urgent:'紧急'}
const rank=t=>['issue','doing','blocked'].includes(status(t))?[...t.events].reverse().find(e=>e.priority)?.priority:null
const priorityUI=(v='normal')=>`<label class="flex">问题优先级<select name="priority" style="width:auto" class="right">${Object.entries(priorities).map(([k,l])=>`<option value="${k}" ${v===k?'selected':''}>${l}</option>`).join('')}</select></label>`
const emptyDraft=()=>({mentions:[],layers:new Map(),pics:[],note:'',busy:false,url:'',priority:'normal',selected:[],choice:''})
const draft=()=>drafts.get(pid+'/'+itemId)
const pictureURL=(projectId,id)=>api+'?pid='+encodeURIComponent(projectId)+'&img='+encodeURIComponent(id)
const imageSrc=id=>pictureURL(pid,id)
const urlFor=(k='',r=round,g=group)=>location.origin+location.pathname+'?'+new URLSearchParams({p:pid,g,...(r?{r}:{}),...(k?{k}:{})})
const out=(url,text='打开演示站',cls='')=>url?`<a class="btn ${cls}" target="_blank" rel="noopener noreferrer" href="${html(url)}">${text} ${icon('arrow')}</a>`:''
const loginFields=`<label>邮箱或账号<input name="account" maxlength=254 required autocomplete="username" placeholder="邮箱或账号，不区分大小写" autocapitalize=none spellcheck=false></label><label>密码<input name="password" type=password maxlength=128 required autocomplete="current-password" placeholder="密码区分大小写"></label>`
const demoButtons=`<hr><small>本机体验 · 选择身份直接进入</small><div class="actions">${[['client','甲方验收'],['developer','开发人员'],['team','交付方'],['admin','管理员'],['viewer','只读']].map(([k,t])=>btn('demo',t,'','tiny soft',k)).join('')}</div>`
function login(demo,error=''){
  reminders.reset()
  document.title='合见 ACCORD · 项目验收'
  drafts.clear();data=null;project=null;items=[];releases=[];current=null;newDraft=editDraft=null
  for(const d of $$('dialog')){d.close();if(d.id!=='hub')d.innerHTML=''}
  root.innerHTML=`<div class="login-page"><div class="login-box">
    <div class="art">${brand}<button type="button" data-act="motion" class="motion" aria-label="暂停动画" title="暂停动画"><svg viewBox="0 0 24 24" aria-hidden=true><path d="M9 6v12M15 6v12"/></svg></button><h1>从第一条反馈<br>到最后一次确认</h1>
    <svg viewBox="0 -18 460 263" preserveAspectRatio="none" class=illus aria-hidden="true">
      <defs><linearGradient id="thread" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#a6c6ff" stop-opacity=".17"/><stop offset=".34" stop-color="#7fcaff"/><stop offset=".67" stop-color="#91ffe6"/><stop offset="1" stop-color="#d9e9ff" stop-opacity=".24"/></linearGradient></defs>
      <g fill="none" stroke="url(#thread)" stroke-width="1.02">
      ${Array.from({length:32},(_,j)=>j*41/31).map(i=>`<path style="--delay:${-i*.066}s" d="M-24 ${50+3.6*i} C 125 ${-78+4.5*i} 190 ${340-6.5*i} 311 ${130-2*i} S 470 ${6*i} 519 ${24+4*i}"/>`).join('')}
      </g>
    </svg><small>项目验收　/　截图标注　/　版本复验</small></div>
    <div class=auth><form id=login class=stack><h2>登录合见</h2><p class=muted>使用注册邮箱或已有项目账号登录。</p><div class=alert role=alert>${html(error)}</div>
    ${loginFields}<button class=primary>登录</button></form><div class=register-line>还没有账号？ ${btn('register','注册账户','','bare')}</div>${demo?demoButtons:''}</div></div></div>`
}
async function request(body,initial=false){
  const res=await fetch(api+(body?'':'?pid='+encodeURIComponent(pid)),body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,actor:data?.actor})}:{cache:'no-store'})
  const result=await res.json().catch(()=>null)
  if(!res.ok){
    if(res.status===401&&body?.op!=='login'){
      login(result?.demo,initial?'':'登录已过期，请重新登录')
      return null
    }
    throw Error(result?.error||(res.status===413?'截图过大，请减少数量':'请求未完成，请检查部署配置或网络'))
  }
  if(!result)throw Error('未找到验收服务，请使用完整部署包启动')
  return result
}
async function load(initial=false){
  let d
  try{d=await request(null,initial)}
  catch(e){
    if(pid&&e.message.includes('权限')){
      pid='';round='';itemId='';group='main';drafts.clear();modal.close()
      d=await request(null,initial);notice('原项目无访问权限，已返回可用项目')
    }else throw e
  }
  if(!d)return
  if(d.setupRequired){
    reminders.reset();data=d;project=current=null;drafts.clear();items=[];releases=[]
    firstLogin(d)
    return
  }
  if(data?.setupRequired)modal.close()
  if(data&&(data.actor!==d.actor||data.role!==d.role&&data.project?.id===d.project?.id)){drafts.clear();modal.close()}
  for(const key of drafts.keys())if(!d.projects.some(p=>key.startsWith(p.id+'/')))drafts.delete(key)
  data=d;project=d.project
  document.documentElement.dataset.motion=d.profile?.motion===false?'off':'on'
  pid=project?.id||''
  items=d.board?.items||[];releases=d.board?.releases||[]
  team=['team','admin'].includes(data.role);client=data.role==='client';developer=data.role==='developer';canWrite=team||client||developer
  if(!releases.some(r=>r.id===round))round=''
  if(group==='extra'&&!items.some(t=>t.group==='extra'))group='main'
  render()
  reminders.sync(d)
}
const tenant=()=>data.tenants?.find(t=>t.id===project?.tenantId)
function openHub(mode){
  return openCenter(mode,{
    labels,data:()=>data,request,reload:load,
    logout:()=>{if(unsaved()&&!confirm('退出将放弃尚未提交的意见，是否继续？'))return
      $('#hub').close();drafts.clear();run(async()=>{await request({op:'logout'});location.replace(location.pathname)})},
    password:()=>{$('#hub').close();passwordDialog()},
    inbox:()=>{$('#hub').close();run(async()=>{await checkStatus(true);if(data?.admin)inbox(data)})},
    project:(id,k='',state='')=>{
      $('#hub').close();pid=id;round=search='';filter=state;group=k||state?'all':'main';itemId=k
      run(()=>load())
    }
  })
}
function header(){
  return `<header class=top><div class=nav>${brand}<div class=divider></div>
  ${project?`<div class=project-select><select id=projects aria-label="切换项目">${data.tenants.map(t=>{
    const scope=data.projects.filter(p=>p.tenantId===t.id)
    return scope.length?`<optgroup label="${html(t.title)}">${scope.map(p=>`<option value="${p.id}" ${pid===p.id?'selected':''}>${html(p.title)}</option>`).join('')}</optgroup>`:''
  }).join('')}</select></div>`:''}
  <div class="actions">
  ${project?btn('rounds','复验批次','rounds','bare')+btn('report','验收报告','download','bare'):''}
  ${data.canManage?btn('members','用户管理'+(data.admin?' <span class="pending-count" aria-live="polite">'+data.requests.length+'</span>':''),'users','bare'):''}
  ${data.canManage||project?btn('projects',data.canManage?'项目管理':'项目看板','building','bare'):''}
  </div><div class="identity right">${data.demo?'<span class=demo>本地体验</span>':''}
  ${project?btn('rcOpen','<span>提醒中心</span><em hidden></em>','bell','bare','','id="replyBell" title="提醒中心" aria-haspopup="dialog"'):''}
  <button type=button data-act="account" aria-label="用户中心" title="用户中心" class="account-trigger bare"><span class=avatar>${html([...data.name][0])}</span>
  <span class=account-label><b>${html(data.name)}</b><small>${roles[data.role]||'用户中心'}</small></span>${icon('down')}</button></div></div></header>`
}
const activeRound=()=>releases.find(r=>r.id===round)
const baseList=()=>round?items.filter(t=>activeRound().ids.includes(t.id)):group==='all'?items:items.filter(t=>t.group===group)
const revision=t=>t.events.length+(t.changes||0)
const assignable=t=>['pending','issue','doing','blocked'].includes(status(t))
const dueTime=t=>Date.parse(t.assignment?.due+'T23:59:59.999+08:00')
const overdue=t=>assignable(t)&&Date.now()>dueTime(t)
const bulkable=t=>(team||developer&&t.assignment?.id===data.actor)&&(assignable(t)||status(t)==='ready')
const mine=t=>assignable(t)&&t.assignment?.id===data.actor
const replies=t=>t.events.filter(e=>toMe(t.events,e,data.actor)).length
const matches=(t,k)=>!k||(k==='replies'?replies(t)>0:k==='mine'?mine(t):k==='late'?overdue(t):status(t)===k)
const count=(list,k)=>list.filter(t=>status(t)===k).length
function render(){
  if(!project){document.title='合见 ACCORD · 项目验收';drafts.clear();modal.close();history.replaceState(null,'',location.pathname);root.innerHTML=header()+(data.canManage?`<main class="waiting panel stack"><h2>暂无已授权的项目</h2><p>在项目管理中创建项目，或在用户管理中恢复工作区。</p>${btn('projects','进入项目管理','building','primary')}</main>`:waiting(data));return}
  document.title=project.title+' · 合见 ACCORD'
  const r=activeRound(),base=baseList(),n=count(base,'passed'),extras=items.filter(t=>t.group==='extra').length
  const ready=count(items,'ready')
  const allPassed=items.length>0&&count(items,'passed')===items.length
  const confirmed=data.board.confirmed&&data.board.signoffs.at(-1)
  root.innerHTML=header()+`<main class=wrap><div class=hero>
    <div class=hero-left><div class=space-context>${icon('building')}${html(tenant()?.title)}</div><div class=hero-title><h1>${html(project.title)}</h1>${out(r?.url||project.url,'打开项目','tiny')}</div></div>
    <div class=actions>${btn('refresh','','refresh','icon','','title="刷新" aria-label="刷新"')}${(team||client)&&tenant()?.allowShares?btn('share',round?'分享本批次':'分享清单','link'):''}
    ${team&&ready?btn('publish','发布复验 ('+ready+')','rounds','primary'):''}
    ${items.some(bulkable)?btn('bulk','批量提交修改说明','upload',ready&&team?'':'primary'):''}
    ${(team||client)?btn('new',client?'新增反馈':'新增验收项','plus',team?'':'primary'):''}</div>
  </div>
  <div id=updates class="review-banner spread" hidden><b></b>${btn('refresh','刷新记录','refresh','tiny')}</div>
  ${data.admin?`<div class="review-banner spread" ${data.requests.length?'':'hidden'}><b id=applicationCount>有 ${data.requests.length} 条新注册申请待审核</b>${btn('inbox','去审核','next','tiny')}</div>`:''}
  ${allPassed?`<div class="confirmed spread"><b>${confirmed?'已整体验收 · '+html(confirmed.by)+' · '+time(confirmed.time):'全部验收项已通过，等待甲方确认整体验收'}</b>${client&&!confirmed?btn('sign','确认整体验收','check','success'):btn('report','导出报告','download')}</div>`:''}
  <div class=tabs>${btn('group',(pid==='sample'?'示例清单':'验收清单')+' <span class=counter>'+(items.length-extras)+'</span>','',!round&&group==='main'?'on':'','main')}
  ${extras?btn('group','补充清单 <span class=counter>'+extras+'</span>','',!round&&group==='extra'?'on':'','extra'):''}
  ${!r&&group==='all'?btn('group','跨清单','','on','all'):''}
  ${r?btn('rounds',html(r.title)+' · '+r.ids.length+' 项','rounds','on'):''}</div>
  ${r?.note||r?.file?`<div class=launch>${html(r.note)} ${fileButton(r)}</div>`:''}
  <div class=toolbar><div class=chips>${btn('filter','全部 <b>'+base.length+'</b>','',!filter?'on':'')}
    ${(base.some(replies)||filter==='replies')?btn('filter','回复我的 <b>'+base.filter(replies).length+'</b>','',filter==='replies'?'on':'','replies'):''}
    ${(team||developer)?btn('filter','我的待办 <b>'+base.filter(mine).length+'</b>','',filter==='mine'?'on':'','mine'):''}
    ${(base.some(overdue)||filter==='late')?btn('filter','已逾期 <b>'+base.filter(overdue).length+'</b>','',filter==='late'?'on':'late','late'):''}
    ${Object.entries(states).map(([k,v])=>['doing','ready','blocked'].includes(k)&&!count(base,k)?'':btn('filter',`<i class="dot ${k}"></i>${v} <b>${count(base,k)}</b>`,'',filter===k?'on':'',k)).join('')}</div>
    <div class=progress><span>已通过 <b>${n} / ${base.length}</b></span><div class=track><i style="width:${n*100/(base.length||1)}%"></i></div></div>
  </div>
  <div class=board><aside class="panel sidebar"><div class=spread><h3>${round?'本轮复验':'验收项'}</h3><small id=total></small></div>
    <label class=search>${icon('search')}<input type=search placeholder="搜索标题、编号或意见" aria-label="搜索验收项" value="${html(search)}" id=search></label>
    <nav id=items></nav></aside><div id=center class=grow></div><section class=side></section></div></main>`
  $('#projects').onchange=e=>{pid=e.target.value;group='main';round=itemId=filter=search='';run(()=>load())}
  $('#search').oninput=e=>{search=e.target.value;renderItem()}
  renderItem()
}
function assignmentBar(t){
  const a=t.assignment
  const open=assignable(t)
  const active=a&&data.handlers?.some(h=>h.id===a.id)
  const button=open&&(team||developer&&!active)
  if(!a&&!button)return ''
  return `<div class="task-line spread"><div><small>负责人</small> <b>${html(a?.name||'未分配')}</b>
    ${a&&data.handlers&&!active?'<small>（已移出）</small>':''}
    ${a?.due?`<span class="${overdue(t)?'late':''}">${a.due} 截止${overdue(t)?' · 已逾期':''}</span>`:''}</div>
    ${button?btn('assign',developer?'认领任务':a?'调整分配':'分配任务','','tiny soft'):''}</div>`
}
function assignmentForm(){
  const a=current.assignment
  openDialog(developer?'认领任务':'分配任务',`<form class=stack id=assign>
    <p class=launch>${current.id}　${html(current.title)}</p>
    <label>负责人<select name=owner>${team?'<option value="">未分配</option>':''}
      ${data.handlers.filter(h=>team||h.id===data.actor).map(h=>`<option value="${h.id}" ${a?.id===h.id?'selected':''}>${html(h.name)} · ${roles[h.role]}</option>`).join('')}
    </select></label>
    <label>截止日期 <small>选填，按北京时间计算</small><input type=date name=due value="${html(a?.due)}"></label>
    ${saveBtn(developer?'确认认领':'保存分配')}</form>`)
  $('#assign select').onchange=e=>{if(!e.target.value)$('#assign input').value=''}
}
function mayChange(e){
  return canWrite&&e.actor===data.actor&&!e.deletedAt&&e.action!=='assign'&&(e.action!=='release'||(team||developer)&&(!!e.note||!!releases.find(r=>r.id===e.release)?.file))
}
function timeline(t){
  const mode=draft().discussionMode||(filter==='replies'?'mine':'all')
  function entry(i,resolved){
    const e=t.events[i]
    const parent=t.events[e.replyTo]
    const owner=mayChange(e)
    const mine=toMe(t.events,e,data.actor)
    const kind=e.action==='comment'?(parent?'引用回复':'发起讨论'):labels[e.action]
    return `<article class="event ${e.status} ${mine?'to-me':''}" id="record-${i}">
      <div class=spread><strong>${kind} · V${e.version}</strong>${mine?'<small class=reply-badge>回复我</small>':''}</div>
      <div class=byline>${e.priority?`<small class=priority>${priorities[e.priority]}</small>`:''}
      <small>${html(e.by)} · ${roles[e.role]}</small> <time>${time(e.time)}</time></div>
      ${tags(e,data.actor,t.events,i)}
      ${e.title?`<p>${html(e.title)}</p>`:''}
      ${parent&&!e.deletedAt?quoteLink(parent,e.replyTo):''}
      ${e.deletedAt?`<p class=muted>${e.withdrawn?'已撤回':'内容已删除'} · ${time(e.deletedAt)}</p>`:`<p><span class=rc-words>${html(e.note)}</span></p>${thumbs(e.pics)}${e.editedAt?`<small>已编辑 · ${time(e.editedAt)}</small>`:''}`}
      ${!e.deletedAt?fileButton(releases.find(r=>r.id===e.release))+out(e.url,'查看该版本','tiny'):''}
      <div class=record-actions>
        ${canWrite&&!e.deletedAt&&!resolved?btn('reply','引用回复','comment','bare tiny',i):''}
        ${owner?btn('editRecord','编辑','','bare tiny right',i):''}
        ${owner||data.admin?btn('removeRecord','删除','','bare tiny danger-text'+(owner?'':' right'),i):''}
      </div></article>`
  }
  return discussionView(t,{admin:data.admin,actor:data.actor,canWrite,mode,entry,client})
}
function mountDiscussion(formId,dr,slot,parent,unavailable=false){
  const replying=formId==='answer'
  slot.insertAdjacentHTML('beforeend',`<form class="discussion-form" id=${formId}>
    ${replying?`<div class=spread><b>${unavailable?'原讨论已关闭或删除':'回复 '+html(parent.by)}</b>${btn('cancelAnswer','取消','','tiny bare')}</div>
      ${unavailable?'':`<div class=quote>${html(quoted(parent))}</div>`}`:''}
    <div role=alert class=alert></div>
    <textarea name=note aria-label="${replying?'引用回复':'发起讨论'}" rows=2 maxlength=3000 placeholder="${replying?'输入回复，可粘贴截图':'写下讨论内容，不改变验收状态'}">${html(dr.note)}</textarea>
    <div class=attachments></div>
    <div class="spread discussion-controls"><input type=file accept="image/png,image/jpeg,image/webp" multiple hidden>
      ${btn('upload','附截图','upload','tiny drop')}
      <button type=submit class="tiny primary" ${unavailable?'disabled':''}>${replying?'发送回复':'发送讨论'}</button>
    </div></form>`)
  const form=$('#'+formId),txt=$('textarea',form)
  connectPictures(form,dr)
  txt.oninput=()=>dr.note=txt.value
  txt.onkeydown=e=>{
    if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&!e.isComposing&&!unavailable){e.preventDefault();form.requestSubmit()}
  }
}
function bindConversation(){
  if(!canWrite)return
  const dr=draft(),slot=$('#topicSlot')
  if(client||dr.topic){
    dr.topic??=emptyDraft()
    mountDiscussion('topic',dr.topic,slot)
  }
  const reply=dr.answer
  if(reply){
    const parent=current.events[reply.index],target=$('#record-'+reply.index)
    const unavailable=!target||parent?.deletedAt||target.closest('.resolved')
    mountDiscussion('answer',reply,target||slot,parent,!!unavailable)
  }
}
function showDiscussion(){
  $('.history').outerHTML=timeline(current)
  bindConversation();reminders.paint()
}
function startReply(index){
  if(!canWrite)return
  const dr=draft()
  if(index<0)dr.topic??=emptyDraft()
  else{
    if(dr.answer?.index!==index){
      if(hasContent(dr.answer)&&!confirm('切换回复对象会丢弃未发送的回复，是否继续？'))return
      dr.answer={...emptyDraft(),index}
    }
  }
  showDiscussion()
  const form=$(index<0?'#topic':'#answer')
  $('textarea',form).focus({preventScroll:true})
  form.scrollIntoView({block:'center'})
}
function goRecord(index){
  const row=$('#record-'+index)
  if(!row)return
  const list=row.closest('.responses')
  if(list?.hidden){
    list.hidden=false
    const button=$('[data-act=foldThread]',row.closest('.thread'))
    button.setAttribute('aria-expanded','true');button.textContent='收起 '+button.dataset.value+' 条回复'
  }
  row.scrollIntoView({block:'center'})
  row.classList.remove('located')
  requestAnimationFrame(()=>row.classList.add('located'))
}
const hasContent=d=>!!(d&&(d.note||d.pics.length||d.selected.length||d.mentions?.length||d.busy))
const reminders=createReminders({request,reload:load,revision,emptyDraft,hasContent,connectPictures,thumbs,
  async navigate(m,snapshotRevision,process=false){
    const target=pid,actor=data.actor
    if(data.board.revision!==snapshotRevision)await load()
    if(pid!==target||data?.actor!==actor)return false
    const t=items.find(x=>x.id===m.t.id),event=t?.events[m.i]
    if(!event||event.deletedAt||event.moderatedAt){notice('该记录已删除');return false}
    round=filter=search='';group=t.group||'main';itemId=t.id
    const k=pid+'/'+itemId
    if(!drafts.has(k))drafts.set(k,emptyDraft())
    draft().discussionMode='all'
    render()
    const row=(process&&$('#feedback'))||$('#record-'+m.i)
    if(!row)return false
    row.scrollIntoView({block:'center',behavior:document.documentElement.dataset.motion==='off'||matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
    highlight(row)
    if(process){
      const box=$('textarea',row)
      box?.focus({preventScroll:true})
      appear(row,'reply')
    }
    return true
  }
})
const unsaved=()=>reminders.unsaved()||[...drafts.values()].some(d=>hasContent(d)||hasContent(d.answer)||hasContent(d.topic))
async function sendDiscussion(form){
  const key=form.id,owner=draft(),dr=owner[key],t=current
  if(!dr||dr.busy)throw Error('请等待截图读取完成。')
  const note=dr.note.trim(),box=$('.alert',form)
  if(!note&&!dr.pics.length){box.textContent='请填写文字或附上截图。';return}
  const submit=$('[type=submit]',form)
  submit.disabled=true
  try{
    const result=await request({op:'comment',pid,item:t.id,rev:revision(t),replyTo:dr.index,note,mentions:addresses(dr),pics:await pack(dr.pics)})
    if(!result)return
    delete owner[key]
    owner.discussionMode='all'
    await load()
    $('.brand-mark')?.classList.add('pulse')
    if(current?.id===t.id){goRecord(t.events.length);appear($('#record-'+t.events.length),'reply')}
    notice(key==='answer'?'已发送回复':'已发起讨论')
  }catch(err){
    if(!form.isConnected)throw err
    box.textContent=err.message
  }finally{submit.disabled=false}
}
function editRecord(index){
  const e=current.events[index]
  if(!mayChange(e))return
  editDraft={...emptyDraft(),index,mentions:e.mentions?.slice()||[],fixedRecipients:!!e.nudge,pics:e.pics.map(imageSrc)}
  openDialog('编辑记录 · '+labels[e.action],`<form class=stack id=editEvent>
    <small>${current.id} · V${e.version}　${time(e.time)}　${e.action==='release'?'说明将同步到本批次全部验收项。':'保存后项目成员可见，验收状态保持不变。'}</small>
    ${e.action==='create'?titleInput(current.title):''}
    <label>内容<textarea name=note maxlength=3000>${html(e.note)}</textarea></label>
    ${e.action==='release'?fileInput(releases.find(r=>r.id===e.release)):attachments()}
    ${e.priority?priorityUI(e.priority):''}${e.action==='send'?urlInput(e.url,'单项复验地址'):''}
    <small>${e.pics.length?'点缩略图可追加标注，点 × 移除后可上传替换图。':''}保存后将标记为已编辑。</small>
    ${saveBtn('保存修改')}</form>`)
  if(e.action==='release')bindFile($('#editEvent'))
  else connectPictures($('#editEvent'),editDraft)
}
async function removeRecord(index){
  const t=current,e=t.events[index]
  if(!mayChange(e)&&!data.admin)return
  const hint=e.action==='create'?'无后续记录的新增项将从清单移除。有后续记录时保留条目及他人的处理结果。':
    e.action==='release'?'将同时移除本批次所有条目的版本说明和说明文件，批次记录保留。':
    ['issue','block'].includes(e.action)?'尚未跟进的要求将撤回，已有处理结果会保留。':'操作时间和验收结果会保留。'
  const what=data.admin?'从协作记录移除「'+e.by+'」的这条记录？其余回复将保留。':'删除「'+labels[e.action]+'」的内容和截图？'
  if(!confirm(what+(e.deletedAt?'':hint)+'删除后无法恢复。'))return
  if(!await request({op:'deleteEvent',pid,item:t.id,index,rev:revision(t)}))return
  await load()
  if(!items.some(x=>x.id===t.id))drafts.delete(pid+'/'+t.id)
  notice('内容已删除')
}
function thumbs(pics){
  return `<div class=thumbs>${pics.map(id=>btn('zoom',`<img loading=lazy src="${imageSrc(id)}" alt="查看提交的截图">`,'','thumb',id)).join('')}</div>`
}
function comparison(t){
  const rev=[...t.events].reverse().filter(e=>!e.deletedAt)
  const release=rev.find(e=>e.action==='release'&&e.version===version(t))
  const fixed=rev.find(e=>(release?e.action==='ready':['send','ready'].includes(e.action))&&e.version===version(t)-(release?1:0))
  const issue=rev.find(e=>['issue','block'].includes(e.action)||e.action==='create'&&e.role==='client')||(t.page?{note:t.expected,pics:[t.pic],time:0}:null)
  if(!issue||!fixed||fixed.time<issue.time||['issue','doing','blocked','pending'].includes(status(t)))return ''
  return `<section class="panel compare"><h3>修改前后对照</h3><div class=compare-grid>${[issue,fixed].map((e,i)=>`<div class=pair><b>${i?'修复说明':'甲方反馈'}</b><p>${html(e.note)}</p>${thumbs(e.pics)}</div>`).join('')}</div></section>`
}
function visibleItems(){
  const s=search.trim().toLowerCase()
  return baseList().filter(t=>matches(t,filter)&&[t.id,t.title,t.steps,t.expected,t.original,t.section,t.assignment?.name,priorities[rank(t)],...t.events.flatMap(e=>[e.note,nudgeTitles[e.nudge],...(e.mentions||[]).map(m=>'@'+m.name)])].join(' ').toLowerCase().includes(s))
}
function renderItem(){
  const rows=visibleItems()
  current=rows.find(t=>t.id===itemId)||rows[0]
  itemId=current?.id||''
  history.replaceState(null,'',urlFor(itemId))
  $('#total').textContent=rows.length+' 项'
  $('#items').innerHTML=rows.map((t,i)=>`${t.section&&t.section!==rows[i-1]?.section?`<div class=section>${html(t.section)}</div>`:''}
    <button class="item ${t===current?'on':''}" data-act=item data-value="${t.id}" title="${states[status(t)]}" aria-current="${t===current}">
    <span class=num>${t.id}</span><span class=grow>${html(t.title)}</span>${overdue(t)?'<small class=late>逾期</small>':['urgent','high'].includes(rank(t))?`<small class=priority>${priorities[rank(t)]}</small>`:''}<i class="dot ${status(t)}"></i></button>`).join('')
  const nav=$('#items'),sel=$('.item.on')
  if(sel)nav.scrollTop=Math.max(0,sel.getBoundingClientRect().top-nav.getBoundingClientRect().top+nav.scrollTop-nav.clientHeight/2+20)
  if(!current){
    $('#center').innerHTML=`<div class="panel empty">${filter||search?'没有符合条件的验收项。':'此项目尚未创建验收项。'}<br><br>${filter||search?btn('clear','查看全部'):(team||client)?btn('new',client?'新增反馈':'新增验收项','plus','primary'):''}</div>`
    $('.side').innerHTML='';reminders.paint();return
  }
  const t=current,index=rows.indexOf(t),st=status(t)
  const url=[...t.events].reverse().find(e=>e.version===version(t)&&e.url)?.url
  const past=!!round&&t.events.some(e=>e.release===round&&e.version<version(t))
  const compare=comparison(t)
  const recent=[...t.events].reverse().find(e=>!e.deletedAt&&['issue','block'].includes(e.action))
  const issue=['issue','doing','blocked'].includes(st)&&recent
  const updated=compare||issue
  const ref=t.pic||t.events[0]?.pics[0]
  const refTitle=t.page?'甲方原始反馈 · 第 '+t.page+' 页':'创建时的截图'
  if(!draft())drafts.set(pid+'/'+itemId,emptyDraft())
  const canSelect=client
  $('#center').innerHTML=`<article class="panel detail"><div class=spread>
    <div class=flex><span class=eyebrow>${t.id}</span><span class=version>V${version(t)}</span>${badge(st)}</div>
    ${btn('copyItem','成员链接','link','tiny bare')}</div>
    <h2>${html(t.title)}</h2>${assignmentBar(t)}<p class=desc>${html(t.steps)}</p>
    ${t.checks?`<div class=expected><div class=spread><b>验收标准</b>${canSelect?'<small>点击「标问题」可附上对应标准</small>':''}</div>
    ${t.checks.map((c,i)=>`<label class=criterion>${canSelect?`<span class=mark-point><input type=checkbox name=problem aria-label="标记问题 ${i+1}" value="${i}" ${draft().selected.includes(i)?'checked':''}><span></span></span>`:`<b>${i+1}.</b>`}${html(c)}</label>`).join('')}</div>
    <details class=source><summary>需求说明 · ${html(t.source)} · 第 ${t.page} 页</summary><p>${html(t.original)}</p></details>`:''}
    ${url?`<div class=row style="margin-top:12px">${out(url,'打开复验版本','soft')}</div>`:''}
    ${past?'<p class="alert">本项已进入新版本。此处的验收结果将提交到最新版本。</p>':''}
    ${compare}
    ${issue?`<div class="focus-issue"><h3>${recent.action==='block'?'讨论内容':'甲方反馈'}</h3><p>${html(recent.note)}</p>${thumbs(recent.pics)}</div>`:''}
    ${updated&&ref?'<details class=original><summary>查看最初的参考图</summary>':''}
    ${ref?`<button class="preview ${t.group==='extra'?'pdf':''}" data-act=zoom data-value="${ref}"><img src="${imageSrc(ref)}" alt="${html(t.title)} · 点击查看大图"></button>
    <div class=caption><small>${refTitle}</small><div class=actions>${btn('zoom','放大','zoom','tiny',ref)}
    ${canWrite&&(!past||client)?btn('mark','直接标注','edit','tiny soft',ref):''}</div></div>`:''}
    ${updated&&ref?'</details>':''}
    <div class=pager>${btn('item','上一项','prev','tiny',rows[index-1]?.id||'',index?'':'disabled')}
      <small>${index+1} / ${rows.length}</small>${btn('item','下一项 '+icon('next'),'','tiny',rows[index+1]?.id||'',index<rows.length-1?'':'disabled')}</div>
    </article>`
  $('.side').innerHTML=(past&&!client?`<div class="panel composer stack"><p>此批次是较早的复验记录。</p>${btn('latest','查看当前版本','arrow','primary')}</div>`:canWrite?composer(st):'<div class="panel composer">当前账号仅可查看验收记录</div>')+timeline(t)
  bindConversation();reminders.paint()
  const form=$('#feedback')
  if(form){
    const dr=draft()
    connectPictures(form,dr)
    const priority=$('select[name=priority]',form)
    if(priority)priority.onchange=e=>{dr.priority=e.target.value}
    const checked=()=>{
      dr.selected=$$('input[name=problem]:checked').map(el=>Number(el.value))
      const pass=$('[data-value=pass]',form)
      if(pass)pass.disabled=dr.selected.length>0
      if(dr.selected.length&&(!dr.choice||dr.choice==='pass'))dr.choice='issue'
      syncChoice(form,dr)
      $('.selected',form).textContent=dr.selected.length?'已标记 '+dr.selected.length+' 个问题，提交时将自动附上对应标准。':''
    }
    for(const el of $$('input[name=problem]'))el.onchange=checked
    checked()
    $('textarea',form).oninput=e=>dr.note=e.target.value
    const link=$('input[type=url]',form)
    if(link)link.oninput=e=>dr.url=e.target.value
  }
}
const messages={
 issue:'描述需要修改的位置和期望效果，也可以只附截图。',
 pass:'可填写验收说明或附上截图，也可以直接提交。',
 comment:'输入讨论内容或附上截图。回复不会改变当前状态。',
 send:'说明这次修改，或附上修复后的截图。',
 ready:'填写修复说明或附上截图，之后可合并发布。',
 start:'可填写处理计划，或直接提交开始修改。',
 reopen:'说明重新发起验收的原因，或附上截图。'
}
function syncChoice(form,dr){
  const options=$$('[data-act=event]',form)
  if(!options.some(b=>b.dataset.value===dr.choice&&!b.disabled))dr.choice=''
  if(!dr.choice&&options.length===1)dr.choice=options[0].dataset.value
  for(const b of options)b.setAttribute('aria-pressed',String(b.dataset.value===dr.choice))
  const txt=$('textarea',form)
  txt.placeholder=messages[dr.choice]||'请选择上方选项，填写说明或附上截图。'
  $('.alert',form).textContent=''
  const priority=$('select[name=priority]',form)
  if(priority)priority.closest('label').hidden=dr.choice!=='issue'
  const url=$('input[type=url]',form)
  if(url){url.disabled=dr.choice!=='send';url.closest('label').hidden=url.disabled}
  $('.form-hint',form).textContent=dr.choice==='ready'?'提交后可在顶部「发布复验」中与其他修改一起发布。':dr.choice==='comment'?'回复将记入协作记录，当前状态不变。':''
}
function composer(st){
  const dr=draft()
  const deciding=client
  const fixing=(team||developer&&(!current.assignment||current.assignment.id===data.actor))&&(['issue','doing','ready','blocked'].includes(st)||(current.page||current.assignment)&&st==='pending')
  const options=[]
  if(deciding){
    options.push(['pass','验收通过','check'],['issue','要求修改','flag'])
  }else{
    if(fixing){
      if(st!=='doing')options.push(['start',st==='ready'?'继续修改':'开始修改','edit'])
      if(st!=='ready')options.push(['ready','修好待发布','check'])
      options.push(['send','直接发起复验','arrow'])
    }
    if(team&&st==='passed')options.push(['reopen','发起新一轮','refresh'])
    options.push(['comment','发起讨论','comment'])
  }
  const title=deciding?(st==='retest'?'提交复验结果':'提交验收结果'):fixing?'处理反馈':options.length===1?'参与讨论':'提交反馈'
  return `<form id=feedback class="panel composer"><h3>${title}</h3>
  <div class=stack>
    <div role=group aria-label="提交类型" class="choices ${deciding?'decisions':''} ${options.length===1?'sole':''}">
      ${options.map(([k,label,ic])=>btn('event',label,ic,'option',k,'aria-pressed="false"')).join('')}
    </div>
    <div class=alert role=alert></div>
    <div class=selected></div>
    <textarea aria-label="意见内容" rows=4 maxlength=3000>${html(dr.note)}</textarea>
    ${attachments()}
    ${client?priorityUI(dr.priority):''}
    ${fixing?`<label>单项复验地址 <small>选填，默认打开项目地址</small><input type=url placeholder="https://" value="${html(dr.url)}"></label>`:''}
    <small class=form-hint aria-live=polite></small>
    <button type=submit class="primary send-feedback">提交</button>
  </div></form>`
}
const titleInput=(v='',label='标题')=>`<label>${label}<input name=title value="${html(v)}" maxlength=70 required></label>`
const urlInput=(v='',label='项目地址')=>`<label>${label} <small>选填 · HTTPS</small><input type=url name=url maxlength=1000 placeholder="https://" value="${html(v)}"></label>`

const saveBtn=s=>`<button class=primary type=submit>${s}</button>`
function passwordDialog(){
  openDialog('修改密码',`<form id=changePassword class=stack>
    <div class=password-owner><span class=avatar>${html(data.name[0])}</span>
      <div><small>当前账号</small><strong>${html(data.account||data.name)}</strong></div></div>
    <input type=hidden name=username autocomplete=username value="${html(data.account||data.name)}">
    <label>当前密码<input data-secret type=password name=currentPassword autocomplete=current-password required maxlength=128 placeholder="输入当前密码"></label>
    <label>新密码<input data-secret type=password name=newPassword autocomplete=new-password required minlength=6 maxlength=128 placeholder="6 至 128 位，可以只用数字"></label>
    <label>确认新密码<input data-secret type=password name=again autocomplete=new-password required minlength=6 maxlength=128 placeholder="再次输入新密码"></label>
    <label class=password-visibility><input type=checkbox>显示密码</label>
    <small>保存后本浏览器将保持登录，其他设备需要使用新密码重新登录。已有的分享链接和访问密码不变。</small>
    ${saveBtn('保存新密码')}
  </form>`)
  const form=$('#changePassword')
  $('.password-visibility input',form).onchange=e=>{
    for(const field of $$('[data-secret]',form))field.type=e.target.checked?'text':'password'
  }
  modal.addEventListener('close',()=>{form.reset();form.remove()},{once:true})
  form.elements.currentPassword.focus()
}
async function changePassword(form,values){
  const {currentPassword,newPassword,again}=values
  const old=form.elements.currentPassword,copy=form.elements.again
  if(newPassword.length<6||newPassword.length>128||!newPassword.trim())throw Error('新密码需为 6 至 128 位，不能全为空格。')
  if(newPassword!==again){copy.select();throw Error('两次输入的新密码不一致，请重新确认。')}
  if(currentPassword===newPassword){form.elements.newPassword.select();throw Error('新密码不能与当前密码相同。')}
  const submit=$('[type=submit]',form)
  submit.disabled=true;submit.textContent='正在保存…'
  try{
    if(!await request({op:'changePassword',currentPassword,newPassword}))return
    form.reset()
    modal.close()
    notice('密码已修改，其他设备需要重新登录。')
  }catch(e){
    if(e.message.includes('当前密码不正确')){old.value='';old.focus()}
    throw e
  }finally{submit.disabled=false;submit.textContent='保存新密码'}
}
function removeUser(uid){
  if(!data.admin)return
  const member=data.users?.find(u=>u.id===uid)
  const u=member||data.requests.find(u=>u.id===uid)
  if(!u)throw Error('账号信息已变化，请刷新后重试。')
  const name=member?u.name:u.email
  openDialog('永久删除账号',`<form class=stack id=deleteUser>
    <input type=hidden name=uid value="${html(uid)}"><input type=hidden name=account value="${html(name)}">
    <div class="account-warning"><b>${html(u.display||name)}</b>${u.display?'　'+html(name):''}
      <p>${member?'涉及 '+u.projectCount+' 个项目、'+u.linkCount+' 个有效分享链接。':'将同时移除待审核的注册申请。'}</p></div>
    <p>删除后立即结束登录、撤销全部项目权限及该账号发出的分享链接，所负责的任务将回到未分配。历史记录和验收结论保留。</p>
    <p>账号无法恢复。只想移出当前项目时，请将本项目权限设为「无权限」。</p>
    <div class=actions>${btn('cancelDeleteUser','取消','','',member?'members':'inbox')}<button type=submit class="danger-button right">确认永久删除</button></div>
  </form>`)
}
function rounds(){
  const n=count(items,'ready')
  openDialog('复验批次',`<div class=stack>
    ${team?`<p class=launch>单项修复可直接发起复验。多项一起验收时，先为每项提交「修好待发布」，再从这里选择并发布。</p>${n?btn('publish','发布复验 · '+n+' 项可选','plus','primary'):''}`:''}
    ${items.some(bulkable)?btn('bulk','批量提交修改说明','upload','soft'):''}
    ${btn('retests','查看所有待复验项 · '+count(items,'retest'),'refresh','soft')}
    ${[...releases].reverse().map(r=>`<div class="release-row stack"><div class=spread><h3>${html(r.title)}</h3><small>${r.ids.length} 项</small></div>
      <small>${html(r.by)} · ${time(r.time)} · 当前通过 ${r.ids.filter(id=>items.some(t=>t.id===id&&status(t)==='passed')).length} 项</small>
      <p>${html(r.note)}</p>${fileButton(r)}<div class=actions>${btn('round','进入批次','','primary',r.id)}${btn('shareRound','成员链接','link','',r.id)}${out(r.url,'版本地址')}</div></div>`).join('')||'<div class=empty>尚未发布过复验批次</div>'}</div>`)
}
function publish(bulk=false){
  const choices=items.filter(t=>bulk?bulkable(t):status(t)==='ready')
  openDialog(bulk?'批量提交修改说明':'发布一轮复验',`<form id=release class=stack data-bulk="${bulk}">
    ${bulk?`<p class=launch>上传一份修改说明，勾选本次已完成的条目，一次发起复验。${developer?'仅显示分配给你的任务。':''}已通过、待复验的条目不会变更。</p>`:''}
    <div class=batch-fields>${titleInput('第 '+(releases.length+1)+' 轮复验','批次名称')}${urlInput(project.url,'本轮版本地址')}</div>
    ${fileInput(null,bulk)}
    <label>版本说明<textarea name=note rows=2 maxlength=3000 placeholder="本次主要修改了哪些内容？"></textarea></label>
    <div class=spread><label class=choice><input type=checkbox id=checkAll>全选本次修改项</label><small id=batchCount></small></div>
    <div class=batch-list>${choices.map(t=>`<label class=choice><input type=checkbox name=selected value="${t.id}" ${bulk?'':'checked'}><span class=grow>${t.id}　${html(t.title)}</span><small>${states[status(t)]}</small></label>`).join('')}</div>
    <div class=batch-submit>${saveBtn(bulk?'提交修改并发起复验':'发布并生成复验链接')}</div></form>`,true)
  bindFile($('#release'))
  const all=$('#checkAll'),checks=$$('#release input[name=selected]')
  function update(){
    const n=checks.filter(c=>c.checked).length
    all.checked=n===checks.length;all.indeterminate=n>0&&n<checks.length
    $('#batchCount').textContent='已选 '+n+' / '+checks.length+' 项'
    $('#release [type=submit]').textContent=(bulk?'提交修改并发起复验':'发布并生成复验链接')+(n?'（'+n+' 项）':'')
  }
  all.onchange=()=>{for(const c of checks)c.checked=all.checked;update()}
  for(const c of checks)c.onchange=update
  update()
}
function connectPictures(form,dr){
  if(!dr.fixedRecipients)bindMentions($('textarea',form),dr,()=>data?.people||[])
  else $('textarea',form).closest('label')?.insertAdjacentHTML('afterend',tags(current.events[dr.index],data.actor))
  bindPics(form,dr,client?index=>openQuick(form,dr,index):null)
  if(client&&$('.drop span small',form))$('.drop span small',form).textContent='上传后直接批注 · 最多 5 张'
}
async function openQuick(form,dr,index){
  const note=$('textarea',form),title=$('input[name=title]',form),priority=$('[name=priority]',form)
  const isResult=form.id==='feedback',pass=isResult&&dr.choice==='pass'
  const label=isResult?(pass?'提交验收通过':'提交修改要求'):{rcAnswer:'发送回复',topic:'发送讨论',answer:'发送回复',create:'提交反馈',editEvent:'保存修改'}[form.id]
  const sources=dr.pics.slice()
  const quick={form,position:index,layers:dr.layers,sources,label,html:`<div class=quick-notes>
    ${sources.length>1?`<div class=quick-frames>${sources.map((src,i)=>btn('frame',`<img src="${html(src)}" alt="第 ${i+1} 张">`,'','',i,'aria-pressed="'+(index===i)+'"')).join('')}<small>共 ${sources.length} 张</small></div>`:''}
    <div class=quick-meta><b>评论</b>
      ${isResult?`<select id=quickMode aria-label="验收结果"><option value=issue>要求修改</option><option value=pass ${pass?'selected':''} ${dr.selected.length?'disabled':''}>验收通过</option></select>`:''}
      ${priority?`<select id=quickPriority aria-label="问题优先级" ${pass?'hidden':''}>${Object.entries(priorities).map(([k,v])=>`<option value="${k}" ${k===priority.value?'selected':''}>${v}</option>`).join('')}</select>`:''}
      ${title?`<input name=quickTitle required maxlength=70 placeholder="问题标题" aria-label="问题标题" value="${html(title.value)}">`:''}
    </div>
    <textarea id=quickComment rows=2 maxlength=3000 aria-label="截图评论" placeholder="在这里描述问题，也可以只提交截图。">${html(note.value)}</textarea>
    </div>`}
  await draw(sources[index],(frames,send)=>{
    dr.pics=frames.map(f=>f.url)
    dr.layers=new Map(frames.filter(f=>f.layers).map(f=>[f.url,f.layers]))
    if(title)title.value=$('#editor [name=quickTitle]').value
    if(priority)priority.value=dr.priority=$('#quickPriority').value
    if(isResult){dr.choice=$('#quickMode').value;syncChoice(form,dr)}
    note.value=dr.note=$('#quickComment').value
    note.atBar?.paint()
    renderPics(form,dr)
    if(!send)notice('已保存到当前页面，尚未提交')
  },dr.layers.get(sources[index]),quick)
  if(!dr.fixedRecipients)bindMentions($('#quickComment'),dr,()=>data?.people||[])
}
function detailNew(){
  newDraft=emptyDraft()
  openDialog(client?'新增反馈':'新增验收项',`<form id=create class=stack>${titleInput('',client?'问题标题':'验收项名称')}
    <label>${client?'问题描述':'验收要求'}<textarea name=note maxlength=3000 placeholder="可填写文字或上传截图"></textarea></label>
    ${attachments()}${client?priorityUI():''}${saveBtn(client?'提交给交付方':'发起验收')}</form>`)
  connectPictures($('#create'),newDraft)
}
async function run(fn){
  if(busy)return
  busy=true
  const box=$('dialog[open] .alert')||$('#app .alert')
  if(box)box.textContent=''
  try{await fn()}catch(e){
    if($('.loading')&&guestURL)root.innerHTML=`<main class="share-page"><div class="panel gate stack">${brand}<h2>分享暂时无法打开</h2><p>${html(e.message)}</p>${btn('guestReload','重新加载','refresh','primary')}${btn('register','注册账户','','soft')}</div></main>`
    else if($('.loading'))login(false,e.message)
    else showError(e)
  }finally{busy=false}
}
async function submitEvent(op){
  const dr=draft(),t=current
  if(dr.busy)throw Error('请等截图读取完成')
  const selections=dr.selected.map(i=>t.checks[i])
  if(selections.length&&op!=='issue')throw Error('已标记问题，请提交修改或先取消标记。')
  const note=[selections.length?'待核对的标准\n'+selections.map(x=>'• '+x).join('\n'):'',dr.note.trim()].filter(Boolean).join('\n')
  if(note.length>3000)throw Error('含选中的验收标准在内，意见最多 3000 字。')
  if(op==='comment'&&!note&&!dr.pics.length)throw Error('请填写想讨论的内容，或附上截图。')
  if(!note&&!dr.pics.length&&!['pass','start'].includes(op))throw Error('请填写文字或附上截图')
  if(op==='pass'&&!confirm('确认通过「'+t.title+'」？本项目所有成员将看到通过结果。'))return
  if(op==='send'&& !$('#feedback input[type=url]').reportValidity())return
  if(op==='ready'&&dr.url.trim()&&!confirm('单项地址仅用于直接复验。批次统一使用发布时填写的版本地址，是否先保存修复说明？'))return
  const result=await request({op,pid,item:t.id,rev:revision(t),note,mentions:addresses(dr),priority:dr.priority,pics:await pack(dr.pics),url:dr.url})
  if(!result)return
  drafts.set(pid+'/'+t.id,{...emptyDraft(),topic:dr.topic,answer:dr.answer})
  filter=search=''
  await load()
  if(!data)return
  $('.brand-mark')?.classList.add('pulse')
  if(op==='send')openDialog('已发起复验',`<div class=stack><p>将链接发给甲方，登录后即可对照修改前后的内容。</p>${btn('copyItem','复制单项复验链接','link','primary')}</div>`)
  else{notice(labels[op]+' · 已保存');appear($('.history .event'),'reply');appear($('#center .status'),'success')}
}
function gotoGroup(g='main',r=''){
  filter=search=itemId='';round=r;group=g;modal.close();render()
}
async function doAction(b){
  const {act,value}=b.dataset
  if(act.startsWith('rc')){
    if(act==='rcOpen')setTimeout(()=>updates().catch(()=>{}),0)
    return reminders.action(act,value)
  }
  const form=b.closest('form')
  switch(act){
    case 'close':b.closest('dialog').close();break
    case 'motion':{
      const paused=b.closest('.login-page').classList.toggle('paused')
      b.title=paused?'播放动画':'暂停动画'
      b.setAttribute('aria-label',b.title)
      $('path',b).setAttribute('d',paused?'M8 5l11 7-11 7z':'M9 6v12M15 6v12')
      break
    }
    case 'copyright':
      openDialog('版权声明',`<section class="legal stack">
        <h3>合见 ACCORD</h3>
        <p>© 2026 笃问(上海)信息技术有限责任公司</p>
        <p>个人和企业可免费使用、修改、部署和分发合见，包括用于商业项目。请保留原始版权声明、许可和界面及报告中的原有署名。你可以为自己的改动另行署名。</p>
        <p><a href="https://github.com/coolnetboy/accord-review/blob/main/LICENSE" target="_blank" rel="noopener noreferrer">查看完整许可</a> · <a href="https://github.com/coolnetboy/accord-review/blob/main/THIRD_PARTY_NOTICES.md" target="_blank" rel="noopener noreferrer">第三方组件声明</a></p>
        <p>项目资料、客户反馈、截图、标识及第三方组件的权利归各自权利人所有。请在项目授权范围内使用和分享。</p>
      </section>`)
      break
    case 'privacy':
      openDialog('隐私说明',`<section class="legal stack">
        <h3>登录与项目协作</h3>
        <p>注册时填写的姓名、邮箱、公司或项目说明将用于管理员审核。用户中心保存个人资料和偏好。管理员可以查看管理范围内的账号、用户组和项目权限。项目成员可以查看同项目已启用成员的显示名称与角色。合见使用账号、项目权限和登录 Cookie 验证身份。登录会话最长为 8 小时。为限制连续登录失败，服务会使用来源 IP 生成校验标识。</p>
        <h3>提交的内容与可见范围</h3>
        <p>提交后，系统会保存账号名称、角色、提交时间、文字、截图、标注和验收记录。管理员及获授权的同项目成员可查看这些内容并导出报告。成员生成只读分享后，持有链接与密码的访客可在 3 天内查看分享范围内的内容。新分享默认包含协作记录与截图，分享人可关闭。分享时可另外允许访客下载批次说明文件。本人可编辑或删除自己的内容，管理员可删除协作记录。删除账号后保留历史记录及验收结论，已导出的报告不随之更新。请先遮盖与项目无关的个人信息、密码和其他敏感内容。</p>
        <h3>存储与管理</h3>
        <p>正式部署使用 Netlify 托管和存储项目数据。提醒中心按账号和项目保存个人已读状态。记录会保留供后续复验和归档，退出登录不会删除记录。本机体验数据在预览服务停止后清空。</p>
        <p>如需查阅、更正或删除记录，请联系为你分配账号的项目管理员。离线报告由导出人保管，请勿转发给未获授权的人员。</p>
      </section>`)
      break
    case 'demo':
      if(await request({op:'login',name:value,demo:true})){await load()}
      break
    case 'logout': if(unsaved()&&!confirm('退出将放弃尚未提交的意见，是否继续？'))return;drafts.clear();await request({op:'logout'});location.replace(location.pathname);break
    case 'refresh':await load();notice('已刷新');break
    case 'account':await openHub('account');break
    case 'setup':setupDialog(data);break
    case 'register':registration();break
    case 'inbox':await checkStatus(true);if(data?.admin)inbox(data);break
    case 'reject':
      if(confirm('拒绝此申请？该账号将无法访问任何项目。')){
        if(await request({op:'reject',uid:value})){await load();if(data?.admin)inbox(data)}
      }
      break
    case 'nudge':nudgeDialog(value,current,data);break
    case 'reply':startReply(+value);break
    case 'cancelAnswer':delete draft().answer;showDiscussion();break
    case 'jumpReply':goRecord(+value);break
    case 'threadMode':
      draft().discussionMode=value;showDiscussion();break
    case 'foldThread':{
      const list=$('.responses',b.closest('.thread'))
      list.hidden=!list.hidden
      b.setAttribute('aria-expanded',String(!list.hidden))
      b.textContent=(list.hidden?'展开 ':'收起 ')+value+' 条回复'
      break
    }
    case 'resolveThread':{
      const dr=draft(),t=current
      const resolved=!t.events[+value].resolvedAt
      if(resolved&&dr.answer&&$('#answer')?.closest('.thread')===b.closest('.thread')&&hasContent(dr.answer))throw Error('请先发送或取消尚未提交的回复。')
      if(!await request({op:'discussion',pid,item:t.id,index:+value,rev:revision(t),resolved}))return
      dr.discussionMode='all'
      if(!hasContent(dr.answer))delete dr.answer
      await load();goRecord(+value)
      notice(resolved?'讨论已解决，验收状态不变':'讨论已重新打开')
      break
    }
    case 'assign':assignmentForm();break
    case 'editRecord':editRecord(+value);break
    case 'removeRecord':await removeRecord(+value);break
    case 'shareScope':{
      const history=!data.shares.find(s=>s.id===value)?.history
      if(!confirm(history?'持有链接和密码的访客将能查看当前及后续的协作记录与截图，确认开启？':'隐藏协作记录与截图，仅保留清单和状态？'))break
      if(await request({op:'shareScope',pid,shareId:value,history})){await load();if(team||client)sharing(data,round)}
      break
    }
    case 'share':sharing(data,round);break
    case 'copyPublic':await copyPublic(b,value);break
    case 'unshare':
      if(confirm('确认撤销这个链接？已打开的访客也会失去访问权限。')){
        if(await request({op:'unshare',pid,shareId:value})){await load();if(data&&canWrite)sharing(data,round)}
      }
      break
    case 'guestReload':await loadGuest();break
    case 'guestImage':guestImage(value);break
    case 'guestSelect':guestSelect(value);break
    case 'copyItem':if(modal.open)modal.close();await copy(urlFor(itemId));break
    case 'shareRound':modal.close();await copy(urlFor('',value));break
    case 'group':gotoGroup(value);break
    case 'round':gotoGroup('main',value);break
    case 'retests':
      modal.close();round='';group='all';filter='retest';search=itemId='';render();break
    case 'filter':filter=value;render();appear($('#items'));appear($('#center'));break
    case 'clear':search=filter='';render();break
    case 'latest':round=filter=search='';group=current.group;render();break
    case 'item':itemId=value;renderItem();appear($('#center .detail'));appear($('#items .item.on'),'press');if(innerWidth<761)$('#center').scrollIntoView({block:'start'});break
    case 'new':detailNew();break
    case 'markNew':{
      const dr=draft()
      if(!dr||dr.pics.length>=5)throw Error('最多 5 张截图')
      await draw(imageSrc(value),(src,layers)=>{
        dr.layers.set(src,layers);dr.pics.push(src);renderPics($('#feedback'),dr)
        $('#light').close()
        if(innerWidth<1061)$('#feedback').scrollIntoView({block:'center'})
        notice('标注已附到意见中，请选择提交方式')
      });break
    }
    case 'rounds':rounds();break
    case 'bulk':publish(true);break
    case 'getFile':await (guestURL?guestFile(b,value):getFile(b,releases.find(r=>r.id===value),api+'?pid='+encodeURIComponent(pid)));break
    case 'guestFilter':guestFilter(value);break
    case 'publish':publish();break
    case 'sign':openDialog('确认整体验收',`<form id=signoff class=stack>
      <p>项目「${html(project.title)}」的 ${items.length} 项已全部通过。将以 ${html(data.name)} 的身份记录此次确认。</p>
      <label>验收说明（选填）<textarea name=note maxlength=3000></textarea></label>
      <input type=hidden name=revision value="${data.board.revision}">${saveBtn('确认并归档本轮结果')}</form>`);break
    case 'projects':await openHub('projects');break
    case 'members':await openHub('members');break
    case 'removeUser':removeUser(value);break
    case 'cancelDeleteUser':if(value==='members'){modal.close();await openHub('members')}else inbox(data);break
    case 'zoom':zoom(imageSrc(value));if($('#feedback')&&!$('#replyCenter').open)$('#light .dialog-head').insertAdjacentHTML('beforeend',btn('markNew','在此图上标注','edit','tiny soft',value));break
    case 'upload':$('input[type=file]',form).click();break
    case 'remove':case 'annotate':case 'mark':{
      const dr=form?.id==='rcAnswer'?reminders.draft():form?.id==='create'?newDraft:form?.id==='editEvent'?editDraft:form?.classList.contains('discussion-form')?draft()[form.id]:draft()
      const f=form||$('#feedback')
      if(act==='remove'){dr.layers.delete(dr.pics[+value]);dr.pics.splice(+value,1);renderPics(f,dr);break}
      if(act==='mark'&&dr.pics.length>=5)throw Error('最多 5 张截图')
      if(client&&act==='annotate'){await openQuick(f,dr,+value);break}
      const source=act==='mark'?imageSrc(value):dr.pics[+value]
      await draw(source,(src,layers)=>{
        dr.layers.delete(source);dr.layers.set(src,layers)
        if(act==='mark')dr.pics.push(src);else dr.pics[+value]=src
        renderPics(f,dr)
        if(innerWidth<1061)f.scrollIntoView({block:'center'})
        if(!modal.open)notice('标注已附到意见中，请选择提交方式')
      },dr.layers.get(source))
      break
    }
    case 'event':{
      const dr=draft()
      dr.choice=value
      appear(b,'press');appear($('svg',b),'check')
      syncChoice(form,dr)
      $('textarea',form).focus({preventScroll:true})
      break
    }
    case 'report':{
      const title=activeRound()?.title||(group==='main'?'验收清单':group==='extra'?'补充清单':'项目清单')
      const projectId=pid
      openReport({project,board:data.board,title,list:baseList(),filtered:!!(filter||search.trim()),matched:visibleItems(),
        src:id=>pictureURL(projectId,id)})
      break
    }
  }
}
async function submit(form){
  const f=new FormData(form),values=Object.fromEntries(f),op=form.id
  if(op==='nudgeForm'){
    const targets=f.getAll('recipient'),t=current
    if(!targets.length||!values.note?.trim())throw Error('请选择接收人，并填写催办内容。')
    const r=await request({op:'comment',pid,item:t.id,rev:revision(t),nudge:form.dataset.kind,mentions:targets,note:values.note})
    if(!r)return
    modal.close()
    draft().discussionMode='all'
    await load()
    if(current?.id===t.id){goRecord(t.events.length);highlight($('#record-'+t.events.length))}
    notice('已向 '+targets.length+' 位成员发送站内提醒')
    return
  }
  if(op==='rcAnswer')return reminders.send(form)
  if(op==='answer'||op==='topic')return sendDiscussion(form)
  if(op==='unlock')return loadGuest(values.password)
  if(op==='changePassword')return changePassword(form,values)
  if(op==='register')return submitRegistration(values,request)
  if(form.classList.contains('approval')){
    const assignments=Object.entries(values).filter(([,role])=>role).map(([pid,role])=>({pid,role}))
    if(!assignments.length)throw Error('请至少为一个项目选择权限。')
    if(await request({op:'approve',uid:form.dataset.user,assignments})){
      await load()
      if(data?.admin){if(data.requests.length)inbox(data);else modal.close();notice('审核通过，已分配 '+assignments.length+' 个项目')}
    }
    return
  }
  if(op==='editEvent'||op==='assign'){
    const item=current.id,rev=revision(current)
    if(op==='editEvent'){
      if(editDraft.busy)throw Error('请等图片读取完成')
      values.index=editDraft.index
      if(!editDraft.fixedRecipients&&current.events[values.index].action!=='release')values.mentions=addresses(editDraft)
      values.removeFile=values.removeFile==='on'
      await uploadFile(form,values,pid,request)
      const old=current.events[values.index].pics
      values.keep=old.filter(id=>editDraft.pics.includes(imageSrc(id)))
      values.pics=await pack(editDraft.pics.filter(url=>url.startsWith('data:')))
    }
    if(!await request({...values,op,pid,item,rev}))return
    modal.close();editDraft=null
    await load();notice(op==='assign'?'任务分配已更新':'修改已保存')
    return
  }
  if(op==='shareForm'){
    const s=await request({op:'share',pid,round:values.round,password:values.password,files:values.files==='on'&&values.history==='on',history:values.history==='on'})
    if(!s)return
    const batch=values.round?releases.find(x=>x.id===values.round):null
    data.shares.unshift({...s,files:values.files==='on'&&values.history==='on',title:batch?.title||'验收清单',count:batch?.ids.length||items.length,history:values.history==='on'})
    shareResult(s)
    return
  }
  if(op==='acceptInvitation'){
    if(await request({op,code:activation,password:values.password})){
      history.replaceState(null,'',location.pathname)
      pid='';await load()
    }
    return
  }
  if(op==='finishSetup'){
    if(values.again!==values.newPassword)throw Error('两次输入的密码不一致。')
    if(await request({op,newPassword:values.newPassword})){
      form.reset();modal.close();await load();notice('密码已设置，账号已激活')
    }
    return
  }
  if(op==='login'){
    if(await request({op,name:values.account.trim(),pw:values.password}))await load()
    return
  }
  if(op==='deleteUser'){
    const pending=data.requests.some(x=>x.id===values.uid)
    if(!await request({op,...values}))return
    await load()
    if(data?.admin){if(pending)inbox(data);else{modal.close();await openHub('members')}notice('账号已删除，原有授权和分享链接已失效。')}
    return
  }
  if(op==='signoff')values.revision=Number(values.revision)
  if(op==='feedback'){
    const opSelected=draft()?.choice
    if(!opSelected)throw Error('请先选择提交类型。')
    const chosen=$('[data-act=event][aria-pressed=true]',form)
    if(!chosen||chosen.disabled||chosen.dataset.value!==opSelected)throw Error('请重新选择提交类型。')
    const send=$('button[type=submit]',form)
    send.disabled=true;send.textContent='提交中…'
    try{await submitEvent(opSelected)}finally{send.disabled=false;send.textContent='提交'}
    return
  }
  if(op==='release'){
    values.selection=f.getAll('selected').map(id=>({id,rev:revision(items.find(t=>t.id===id))}))
    delete values.selected
    if(!values.selection.length)throw Error('请至少选择一项已完成修改的内容')
    if(form.dataset.bulk==='true'&&!confirm('将 '+values.selection.length+' 项提交给甲方复验，确认这些修改已完成？'))return
    await uploadFile(form,values,pid,request)
  }
  if(op==='create'){
    if(newDraft.busy)throw Error('请等图片读取完成')
    values.mentions=addresses(newDraft)
    values.pics=await pack(newDraft.pics)
  }
  const r=await request({...values,op,pid})
  if(!r)return
  modal.close()
  if(op==='project'){pid=r.id;round=itemId='';group='main'}
  if(op==='release'){round=r.release;itemId=''}
  if(op==='create'){round='';group='main';itemId=r.item}
  search=filter=''
  await load()
  if(op==='release')openDialog('复验批次已发布',`<div class=stack><p>本轮包含 ${values.selection.length} 项。复制链接发给甲方，项目成员登录后即可进入。</p>${btn('shareRound','复制成员复验链接','link','primary',round)}</div>`)
  else if(op==='project')await openHub('members')
  else notice('已保存')
}
document.addEventListener('submit',e=>{
  e.preventDefault()
  if(e.target.closest('#hub'))return
  const button=e.submitter||$('[type=submit]',e.target)
  run(async()=>{
    button?.classList.add('is-busy')
    button?.setAttribute('aria-busy','true')
    try{await submit(e.target)}
    finally{button?.classList.remove('is-busy');button?.removeAttribute('aria-busy')}
  })
})
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-act]')
  if(b&&['copyright','privacy','motion','close'].includes(b.dataset.act))doAction(b).catch(showError)
  else if(b)run(()=>doAction(b))
})
document.addEventListener('paste',e=>{
  if($('#hub').open||$('#editor').open||$('#light').open||!e.clipboardData.files.length)return
  const form=$('#replyCenter').open?$('#rcAnswer'):modal.open?$('#create,#editEvent'):e.target.closest?.('.discussion-form')||$('#feedback')
  if(form?.addPictures){e.preventDefault();form.addPictures([...e.clipboardData.files]).catch(showError)}
})
window.addEventListener('beforeunload',e=>{
  if(unsaved()){e.preventDefault();e.returnValue=true}
})
let polling=false
async function checkStatus(force=false){
  if(!data||data.setupRequired||guestURL||(!force&&(document.hidden||busy||polling)))return
  if(!project){if(!force&&!modal.open&&!$('#hub').open&&data.registration==='pending')await run(()=>load());return}
  if(!data.admin||!$('#applicationCount'))return
  const actor=data
  polling=true
  try{
    const response=await fetch(api+'?inbox=1',{cache:'no-store'})
    if(actor!==data)return
    if(response.status===401){login(false,'登录已过期，请重新登录');return}
    if(!response.ok){if(force)throw Error('无法刷新注册申请，请稍后重试。');return}
    const result=await response.json()
    if(actor!==data)return
    if(result.requests.some(u=>!data.requests.some(old=>old.id===u.id))&&!force)notice('有新用户注册，请到「注册申请」审核。')
    data.requests=result.requests
    const n=data.requests.length
    $('.pending-count').textContent=n
    $('#applicationCount').closest('.review-banner').hidden=n===0
    $('#applicationCount').textContent='有 '+n+' 条新注册申请待审核'
  }finally{polling=false}
}
// Merge only appended comments. Status changes still go through the normal refresh
// so an open acceptance form can never silently act on a newer version.
function mergeComments(next){
  const old=data.board
  if(next.items.length!==items.length||next.revision<=old.revision)return false
  let growth=0,changed=false
  for(const [i,t] of items.entries()){
    const after=next.items[i]
    if(t.id!==after.id||t.changes!==after.changes||after.events.length<t.events.length)return false
    const extra=after.events.slice(t.events.length)
    if(extra.some(e=>e.action!=='comment'))return false
    growth+=extra.length
    if(t===current&&extra.length)changed=true
  }
  if(growth!==next.revision-old.revision)return false
  items.forEach((t,i)=>{t.events=next.items[i].events})
  old.revision=next.revision
  const base=baseList(),n=base.filter(replies).length
  const chip=$('.chips [data-value=replies]')
  if(chip)$('b',chip).textContent=n
  else if(n)$('.chips button')?.insertAdjacentHTML('afterend',btn('filter','回复我的 <b>'+n+'</b>','','','replies'))
  if(changed&&$('.history')){
    const anchor=$$('.history .event').find(r=>r.getBoundingClientRect().bottom>0&&r.getBoundingClientRect().top<innerHeight)
    const y0=anchor?.getBoundingClientRect().top
    const active=document.activeElement
    const input=active.closest('.history')&&active.tagName==='TEXTAREA'?[active.form.id,active.selectionStart,active.selectionEnd,active.scrollTop]:null
    const collapsed=$$('.thread [aria-expanded=false]').map(el=>el.closest('.thread').dataset.thread)
    showDiscussion()
    for(const id of collapsed){
      const row=$('.thread[data-thread="'+id+'"]'),button=row&&$('[data-act=foldThread]',row)
      if(button){
        $('.responses',row).hidden=true
        button.setAttribute('aria-expanded','false');button.textContent='展开 '+button.dataset.value+' 条回复'
      }
    }
    const after=anchor&&$('#'+anchor.id)
    if(after&&y0<innerHeight/2)window.scrollBy({top:after.getBoundingClientRect().top-y0,behavior:'instant'})
    if(input){
      const [id,start,end,y]=input,field=$('#'+id+' textarea')
      if(field){field.focus({preventScroll:true});field.setSelectionRange(start,end);field.scrollTop=y}
    }
  }
  return true
}
let checkingBoard=false,composing=false
document.addEventListener('compositionstart',()=>{composing=true})
document.addEventListener('compositionend',()=>{composing=false})
document.addEventListener('focusout',()=>{composing=false})
async function updates(){
  if(!project||!data?.board||guestURL||busy||checkingBoard||document.hidden||$('#hub').open||$('#editor').open)return
  const previous=data,stamp=reminders.generation,source=pid
  checkingBoard=true
  try{
    const query=new URLSearchParams({pid,updates:1,since:reminders.board?.revision??data.board.revision,readVersion:reminders.receipts?.version||'0'})
    const res=await fetch(api+'?'+query,{cache:'no-store'})
    const info=await res.json()
    if(previous!==data||source!==pid||stamp!==reminders.generation||busy)return
    if(res.status===401){login(false,'登录已失效，请重新登录。');return}
    if(res.status===403||res.ok&&(data.actor!==info.actor||data.role!==info.role||data.project?.tenantId!==info.tenantId)){await run(()=>load());return}
    if(res.ok&&info.people)data.people=info.people
    if(!res.ok||!info.board&&!info.receipts)return
    if(composing||$('.at-menu:popover-open')||modal.open||$('#editor').open||$('#hub').open||[draft()?.answer,draft()?.topic,reminders.draft()].some(d=>d?.busy))return
    if(info.receipts)data.receipts=info.receipts
    const snapshot=info.board||reminders.board
    const merged=info.board&&mergeComments(info.board)
    const fresh=reminders.sync(data,snapshot,data.receipts,true)
    const bar=$('#updates')
    if(merged||!bar||data.profile?.notify===false||info.revision===data.board.revision||!bar.hidden)return
    const message='项目有新记录，刷新后可查看最新进度。'
    $('b',bar).textContent=message;bar.hidden=false
    if(!fresh&&!$('#replyCenter').open)notice(message)
  }finally{checkingBoard=false}
}

const poll=()=>{checkStatus().catch(()=>{});updates().catch(()=>{})}
setInterval(()=>checkStatus().catch(()=>{}),30000)
setInterval(()=>updates().catch(()=>{}),15000)
document.addEventListener('visibilitychange',poll)
window.addEventListener('focus',poll)
run(async()=>{
  if(guestURL)return loadGuest()
  if(activation)return invitation(request)
  await load(true)
  if(!data&&params.has('invite'))registration()
})
