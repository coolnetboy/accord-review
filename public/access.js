import {quoteLink} from './discussion.js'
import {getFile,fileButton} from './files.js'
import {brand,$,$$,html,time,icon,btn,openDialog,modal,zoom,notice,roles,labels,badge,states} from './ui.js'
const api='/.netlify/functions/api'
const guestId=new URLSearchParams(location.search).get('share')
const root=$('#app')
const publicLink=id=>location.origin+location.pathname+'?share='+encodeURIComponent(id)
export const guestURL=guestId!==null
const gateCTA=`<div class="visitor-cta"><p>如需参与该项目修改，请注册账户</p>${btn('register','注册账户','','soft')}<a class="btn" href="${html(location.pathname)}">已有账户，登录</a></div>`
export function registration(){
  openDialog('注册账户',`<form class="stack" id=register>
    <p class=muted>${new URLSearchParams(location.search).has('invite')?'你正在通过工作区邀请注册，提交后由管理员审核并授权。':'使用邮箱登录。注册后，管理员会审核申请并分配项目权限。'}</p>
    <label>姓名<input name=display autocomplete=name required maxlength=40 placeholder="方便管理员识别你的身份"></label>
    <label>邮箱<input type=email name=email autocomplete=email required maxlength=254 placeholder="name@example.com"></label>
    <label>公司或项目说明 <small>选填</small><input name=organization maxlength=80 placeholder="例如公司、部门或希望参与的项目"></label>
    <label>设置密码<input type=password name=pw minlength=6 maxlength=128 autocomplete=new-password required placeholder="6 至 128 位"></label>
    <label>确认密码<input type=password name=again autocomplete=new-password maxlength=128 required placeholder="再次输入密码"></label>
    <small>申请资料仅供管理员审核。姓名将在所参与的项目中随操作记录显示。</small>
    <button type=submit class=primary>注册并提交申请</button>
  </form>`)
}
export async function submitRegistration(values,request){
  if(values.pw!==values.again)throw Error('两次输入的密码不一致。')
  const result=await request({op:'register',email:values.email,display:values.display,organization:values.organization,pw:values.pw,ref:guestId,invite:new URLSearchParams(location.search).get('invite')})
  if(!result)return
  openDialog('注册成功',`<div class=stack><p>申请已进入管理员的待审核列表。审核前你可以登录查看进度，暂时不能进入项目。</p>
  <p class=launch>登录邮箱　${html(values.email.trim().toLowerCase())}</p>
  <a class="btn primary" href="${html(location.pathname)}">前往登录</a>${btn('close','返回')}</div>`)
}
export function waiting(data){
  const rejected=data.registration==='rejected'
  return `<main class="waiting panel stack"><div class=app-emblem>${icon('users')}</div>
    <h1>${rejected?'申请未通过':data.registration==='pending'?'申请待审核':'尚未分配项目'}</h1>
    <b>${html(data.email||data.name)}</b>
    <p class=muted>${rejected?'如需重新审核，请联系管理员核实申请信息。':'管理员分配项目和权限后，即可进入项目。页面会自动检查审核结果。'}</p>
    ${btn('refresh','刷新权限','refresh','primary')}</main>`
}
export function inbox(data){
  openDialog('注册申请 · '+data.requests.length,`<div class=stack>
    ${data.requests.length?'<p class=launch>邮箱为用户自行填写，尚未验证。请通过已知联系方式核对身份，再为每个项目选择权限。未选择的项目保持无权限。</p>':'<p class=empty>暂无待审核的注册申请</p>'}
    ${data.requests.map(u=>`<form id="approval-${u.id}" class="approval stack" data-user="${u.id}">
      <div><div class=spread><h3>${html(u.display)}</h3><small>${time(u.created)}</small></div><p>${html(u.email)}</p>
      ${u.organization?`<p class=muted>${html(u.organization)}</p>`:''}
      ${u.requestTenant?`<small>工作区邀请　${html(data.tenants.find(t=>t.id===u.requestTenant)?.title||'已失效')}</small>`:''}
      ${u.ref?`<small>分享来源　${html(data.projects.find(p=>p.id===u.ref)?.title||'已移除项目')}</small>`:''}</div>
      ${data.projects.map(p=>`<label class="access-row"><span>${html(data.tenants.find(t=>t.id===p.tenantId)?.title)} / ${html(p.title)}</span>
        <select name="${p.id}"><option value="">无权限</option><option value=viewer>只读</option><option value=client>甲方验收</option><option value=developer>开发人员</option><option value=team>交付方</option></select></label>`).join('')}
      <div class=actions>${btn('reject','拒绝申请','','bare',u.id)}${btn('removeUser','删除账号','','tiny danger-text',u.id)}<button type=submit class="primary right">批准并分配权限</button></div>
    </form>`).join('')}
  </div>`,true)
}
export function sharing(data,round){
  const batch=data.board.releases.find(r=>r.id===round)
  const n=batch?batch.ids.length:data.board.items.length
  openDialog('分享清单',`<form class=stack id="shareForm">
    <input type=hidden name=round value="${html(batch?.id)}">
    <div class=launch><b>${html(batch?.title||data.project.title)} · ${n} 项</b><p>访客只读，生成后 3 天内有效。通过密码可查看本次清单、原始反馈和实时验收进度。</p></div>
    <label>访问密码<input name=password type=password autocomplete=new-password required minlength=6 maxlength=128 placeholder="至少 6 位，请勿使用登录密码"></label>
    <label class="choice"><input type=checkbox name=history checked>展示处理结果、协作记录和截图（含后续更新）</label>
    <label class="choice"><input type=checkbox name=files>允许下载修改说明文件（仅限完整包含的批次）</label>
    <button type=submit class=primary ${n?'':'disabled'}>生成只读链接</button>
    <small>取消勾选后只分享清单和当前状态。请向可信人员分别发送链接和密码。有效期内，任何同时持有两者的人都能查看。</small>
  </form>
  ${data.shares?.length?`<hr><h3>有效分享</h3>${data.shares.map(s=>`<div class="share-row">
    <div class=grow><b>${html(s.title)} · ${s.count} 项</b><p><small>${s.history?'含记录及截图'+(s.files?'、说明文件':''):'仅清单'}　${time(s.until)} 到期</small></p></div>
    ${btn('shareScope',s.history?'隐藏记录':'开启记录','','tiny',s.id)}${btn('copyPublic','复制','','tiny',s.id)}${btn('unshare','撤销','','tiny',s.id)}</div>`).join('')}`:''}`)
  const h=$('#shareForm [name=history]'),f=$('#shareForm [name=files]')
  h.onchange=()=>{f.disabled=!h.checked;if(f.disabled)f.checked=false}
}
export function shareResult(s){
  openDialog('只读链接已生成',`<div class=stack>
    <p>有效期 3 天，至 <b>${time(s.until)}</b>。请另行发送刚才设置的访问密码。</p>
    <input aria-label="只读链接" readonly value="${html(publicLink(s.id))}">
    ${btn('copyPublic','复制只读链接','link','primary',s.id)}
    <small>密码不随链接传递。忘记密码时，可撤销链接并重新生成。</small></div>`)
}
export async function copyPublic(b,id){
  try{await navigator.clipboard.writeText(publicLink(id));b.textContent='已复制'}
  catch{prompt('请复制只读链接',publicLink(id))}
}
let expiry,guest,selected,checking=false
const endpoint=api+'?share='+encodeURIComponent(guestId||'')
const imgUrl=id=>endpoint+'&img='+encodeURIComponent(id)
function closeGuest(){
  clearTimeout(expiry)
  guest=null
  for(const d of $$('dialog')){d.close();d.innerHTML=''}
  document.title='合见 ACCORD · 只读分享'
}
function gate(state){
  closeGuest()
  const locked=state==='locked'
  const title=locked?'输入访问密码':state==='expired'?'分享链接已过期':'分享链接已撤销'
  root.innerHTML=`<main class="share-page"><section class="panel gate stack">
    ${brand}<hr><h1>${title}</h1>
    ${locked?`<form class=stack id=unlock><p class=muted>此清单仅供查看。请输入分享人提供的密码。</p>
      <div class=alert role=alert></div>
      <label>访问密码<input name=password type=password autocomplete=off required maxlength=128 placeholder="请输入分享密码"></label>
      <button class=primary type=submit>查看清单</button></form>`:
      `<p class=muted>${state==='expired'?'分享链接仅在生成后 3 天内有效。':''}如需继续查看，请联系分享人获取新链接。</p>`}
    ${gateCTA}</section></main>`
}
let filter=''
const groups={'':'全部',handled:'已处理',retest:'待复验',passed:'已通过',open:'待跟进'}
const matched=(t,k)=>!k||t.status===k||(k==='handled'&&['ready','retest','passed'].includes(t.status))||(k==='open'&&['pending','doing','issue','blocked'].includes(t.status))
export function guestFilter(value){
  if(!guest)return
  filter=value;renderGuest()
}
export function guestFile(button,id){return getFile(button,guest?.files.find(r=>r.id===id),endpoint)}
function renderGuest(){
  if(!guest.items.length){gate('revoked');return}
  if(!guest.items.some(t=>matched(t,filter)))filter=''
  const list=guest.items.filter(t=>matched(t,filter))
  const item=list.find(x=>x.id===selected)||list[0]
  selected=item.id
  const events=[...item.events].reverse(),byPosition=new Map(events.map(e=>[e.pos,e]))
  const fixed=events.find(e=>!e.deletedAt&&['ready','send','release'].includes(e.action)&&e.version===item.version)
  const verdict=events.find(e=>!e.deletedAt&&e.action==='pass'&&e.version===item.version)
  const summary=guest.history?`<div class="guest-result ${item.status}"><b>处理结果 · ${states[item.status]}</b>
    ${fixed?`<p>${item.status==='issue'||item.status==='doing'?'上次提交':'修复说明'}　${html(fixed.note||fixed.title||'详见下方截图')}</p>${fileButton(guest.files.find(r=>r.id===fixed.release))}`:''}
    ${item.status==='passed'&&verdict?`<p>甲方已于 ${time(verdict.time)} 确认通过${verdict.note?' · '+html(verdict.note):''}</p>`:''}
    ${!fixed&&item.status!=='passed'?'<p>暂无本轮修复说明</p>':''}</div>`:''
  const eventHtml=guest.history?`<hr><h3>协作记录　<small>${events.length}</small></h3>${events.length?events.map(e=>`<div class=guest-event id="record-${e.pos}">
    <b>${e.action==='comment'?(e.replyTo!==undefined?'引用回复':'发起讨论'):labels[e.action]} · V${e.version}</b> ${e.resolvedAt?'<span class=solved>已解决</span>':''}　<small>${roles[e.role]} · ${time(e.time)} ${e.deletedAt?'':e.editedAt?' · 已编辑':''}</small>
    ${e.replyTo!==undefined&&!e.deletedAt?quoteLink(byPosition.get(e.replyTo),e.replyTo,true):''}
    ${e.title?`<p>${html(e.title)}</p>`:''}<p>${e.deletedAt?(e.withdrawn?'已撤回':'内容已删除'):html(e.note)}</p>
    ${e!==fixed?fileButton(guest.files.find(r=>r.id===e.release)):''}
    <div class=thumbs>${e.pics.map(pic=>btn('guestImage',`<img loading=lazy alt="查看截图" src="${imgUrl(pic)}">`,'','thumb',pic)).join('')}</div>
  </div>`).join(''):'<p class=muted>暂无记录</p>'}`:''
  document.title=guest.title+' · 合见只读分享'
  root.innerHTML=`<header class=top><div class=nav>${brand}<span class="status retest">只读分享</span>
    <small class=right>${time(guest.until)} 到期</small>${btn('guestReload','刷新','refresh','tiny')}</div></header>
    <main class="wrap guest-wrap"><div class=hero><h1>${html(guest.title)}</h1><small>${html(guest.scope)}　${guest.items.length} 项</small></div>
    <div class=chips>${Object.entries(groups).map(([k,v])=>{
      const count=guest.items.filter(t=>matched(t,k)).length
      return btn('guestFilter',v+' <b>'+count+'</b>','',filter===k?'on':'',k,count?'':'disabled')
    }).join('')}</div>
    <div class=guest-grid><aside class="panel sidebar"><nav id=items>
      ${list.map(t=>btn('guestSelect',`<span class=num>${t.id}</span><span class=grow>${html(t.title)}</span><i class="dot ${t.status}"></i>`,'','item '+(t.id===item.id?'on':''),t.id)).join('')}
    </nav></aside><article class="panel detail">
      <div class=row><b class=eyebrow>${item.id}</b><span class=version>V${item.version}</span>${badge(item.status)}</div>
      <h2>${html(item.title)}</h2>${summary}${eventHtml}<hr><h3>验收要求</h3><p class=desc>${html(item.steps)}</p>
      ${item.expected?`<div class=expected><b>验收标准</b><p>${html(item.expected)}</p></div>`:''}
      ${item.original?`<details class=source><summary>甲方原文</summary><p>${html(item.original)}</p></details>`:''}
      ${item.pic?btn('guestImage',`<img src="${imgUrl(item.pic)}" alt="查看原始反馈">`,'','preview',item.pic):''}
      </article><aside class="panel guest-join"><h3>只读访问</h3>${gateCTA}</aside></div></main>`
  const n=$('#items'),active=$('.item.on',n)
  if(active)n.scrollTop=Math.max(0,active.offsetTop-n.offsetTop-n.clientHeight/2)
}
export async function loadGuest(password=null,ping=false){
  if(ping&&(!guest||checking||document.hidden))return
  if(checking)return
  checking=true
  try{
    const start=performance.now()
    const res=await fetch(endpoint+(ping?'&ping=1':''),password===null?{cache:'no-store'}:{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'unlock',password})})
    const payload=await res.json()
    if(payload.state==='expired'||payload.state==='revoked'||payload.state==='locked')return gate(payload.state)
    if(!res.ok)throw Error(payload.error||'暂时无法读取分享。')
    if(password!==null){
      checking=false
      return await loadGuest()
    }
    if(payload.state!=='open')throw Error('未能打开只读清单。')
    clearTimeout(expiry)
    expiry=setTimeout(()=>gate('expired'),Math.max(0,payload.until-payload.now-(performance.now()-start)))
    if(ping&&guest&&guest.marker!==payload.marker){
      checking=false
      $('#light').close();$('#light').innerHTML=''
      return await loadGuest()
    }
    if(!ping){guest=payload;renderGuest()}
  }finally{checking=false}
}
export function guestSelect(id){
  if(!guest)return
  selected=id
  renderGuest()
  if(innerWidth<=760)$('.guest-grid .detail').scrollIntoView()
}
export function guestImage(id){if(guest)zoom(imgUrl(id))}
if(guestURL){
  const ping=()=>loadGuest(null,true).catch(()=>{})
  setInterval(ping,30000)
  document.addEventListener('visibilitychange',ping)
  window.addEventListener('pageshow',e=>{if(e.persisted)ping()})
}
