import {tenantFor,audit} from './tenants.mjs'
import {download} from './files.mjs'
import {readFileSync} from 'node:fs'
const lifetime=72*60*60*1000
const writable=['team','client','admin']
export const pending=u=>u.registration==='pending'
export const display=u=>u.display||u.name
export const duplicate=(users,account)=>users.some(x=>x.name.toLowerCase()===account.toLowerCase())
export function requestList(users){
  return users.filter(pending).map(({id,name,display,created,organization,ref,requestTenant})=>({id,email:name,display,created,organization,ref,requestTenant})).reverse()
}
export async function notifyAdmin(config){
  if(!config?.key||!config?.from||!config?.to)return
  try{
    const res=await (config.send||fetch)('https://api.resend.com/emails',{
      method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+config.key},
      body:JSON.stringify({from:config.from,to:[config.to],subject:'合见 ACCORD · 新注册申请待处理',
        text:'您有新的注册申请。请打开合见，使用管理员账号登录，在「注册申请」中核对申请人后分配项目和权限。'}),
      signal:AbortSignal.timeout(4500)
    })
    if(!res.ok)console.warn('Registration notification failed',res.status)
  }catch{console.warn('Registration notification unavailable')}
}
export async function limit(ctx,category,cap,mins){
  const {options,db,sign,fail,save}=ctx
  const key='throttle/'+sign(category+'/'+(options.ip||'local'))
  const old=await db.getWithMetadata(key,{type:'json'})
  const state=old?.data?.until>Date.now()?old.data:{until:Date.now()+mins*60000,count:0}
  if(state.count>=cap)fail('尝试次数过多，请稍后再试。',429)
  return ()=>save(db,key,old,{...state,count:state.count+1})
}
export async function register(ctx){
  const {field,q,fail,users,uid,hash,commit,json,options}=ctx
  const email=field(q.email,254,true).toLowerCase()
  const label=field(q.display,40,true)
  const organization=field(q.organization||'',80)
  if(!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(email)||email.includes('..')||email.startsWith('.')||email.includes('.@'))fail('请输入有效的邮箱地址。')
  if(/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/u.test(label+organization)||['admin','管理员'].includes(label.toLowerCase()))fail('请使用真实姓名或可识别的昵称。')
  if(typeof q.pw!=='string'||q.pw.length<6||q.pw.length>128||!q.pw.trim())fail('密码需为 6 至 128 位。')
  const record=await limit(ctx,'register',12,30)
  await record()
  if(duplicate(users,email))fail('该邮箱已有账号或申请。请直接登录，或联系管理员。',409)
  if(users.filter(pending).length>=500)fail('待审核申请过多，请联系管理员。',429)
  const id=uid()
  const u={id,name:email,display:label,organization,created:Date.now(),registration:'pending',
    access:{},active:true,version:uid(),hash:hash(q.pw,id)}
  if(q.invite){
    const t=ctx.directory.tenants.find(o=>o.active&&o.invite?.code===q.invite&&o.invite.until>Date.now())
    if(!t)fail('工作区邀请已失效，请向管理员获取新邀请。')
    u.requestTenant=t.id
  }
  if(typeof q.ref==='string'){
    const entry=ctx.directory.shares?.find(s=>s.id===q.ref)
    if(entry&&!entry.revoked&&entry.until>Date.now())u.ref=entry.pid
  }
  users.push(u)
  await commit()
  await notifyAdmin(options.mail)
  return json({registered:true})
}
export async function review(ctx){
  const {q,admin,users,commit,projects,fail,forbid,json,conflict}=ctx
  if(!admin)forbid()
  const u=users.find(x=>x.id===q.uid)
  if(!u||!pending(u))conflict()
  if(q.op==='approve'){
    if(!Array.isArray(q.assignments)||!q.assignments.length||q.assignments.length>projects.length)fail('请选择至少一个项目及角色。')
    const access={}
    for(const a of q.assignments){
      if(!a||!projects.some(p=>p.id===a.pid&&tenantFor(ctx.directory,p)?.active)||!['team','client','developer','viewer'].includes(a.role)||access[a.pid])fail('项目或权限无效。')
      access[a.pid]=a.role
    }
    u.registration='approved'
    u.access=access
    for(const p of projects.filter(p=>access[p.id])){
      u.memberships[tenantFor(ctx.directory,p).id]='member'
      audit(tenantFor(ctx.directory,p),'管理员','批准注册 · '+u.display+' · '+p.title)
    }
  }else{
    u.registration='rejected'
    u.access={}
  }
  u.reviewed=Date.now()
  await commit()
  return json(true)
}
function creatorAllowed(s,users){
  if(s.user==='admin')return true
  const u=users.find(x=>x.id===s.user)
  return u?.active&&writable.includes(u.access[s.pid])
}
export async function changeShare(ctx){
  const {q,uid,hash,role,actor,pid,board,users,directory,forbid,fail,json,commit}=ctx
  if(!writable.includes(role))forbid()
  const now=Date.now()
  directory.shares=(directory.shares||[]).filter(s=>s.until>now)
  if(['unshare','shareScope'].includes(q.op)){
    const target=directory.shares.find(s=>s.id===q.shareId&&s.pid===pid)
    if(!target||!(role==='admin'||target.user===actor))forbid()
    if(target.revoked||!creatorAllowed(target,users))forbid()
    if(q.op==='shareScope'){
      if(typeof q.history!=='boolean')fail('请选择分享范围')
      target.history=q.history
    }else target.revoked=true
    await commit()
    return json(true)
  }
  if(typeof q.password!=='string'||q.password.length<6||!q.password.trim()||q.password.length>128)fail('访问密码需为 6 至 128 位。')
  const batch=q.round?board.releases.find(r=>r.id===q.round):null
  if(q.round&&!batch)fail('该复验批次不存在。')
  const items=board.items.filter(t=>!batch||batch.ids.includes(t.id))
  if(!items.length)fail('当前清单没有可分享的验收项。')
  if(directory.shares.filter(s=>s.pid===pid&&!s.revoked).length>=100)fail('有效链接过多，请先撤销旧链接。')
  const id=uid(),until=now+lifetime
  const entry={id,pid,user:actor,created:now,until,ids:items.map(x=>x.id),title:batch?.title||'验收清单',
    files:q.files===true,history:q.history===undefined||q.history===true,digest:hash(q.password,id)}
  directory.shares.push(entry)
  await commit()
  return json({id,until})
}
export function publicLinks(directory,pid,actor,admin,users){
  return (directory.shares||[]).filter(s=>s.pid===pid&&(admin||actor===s.user)&&!s.revoked&&s.until>Date.now()&&creatorAllowed(s,users))
    .map(s=>({id:s.id,title:s.title,count:s.ids.length,until:s.until,created:s.created,files:s.files,history:s.history})).reverse()
}
export async function visit(ctx){
  const {q,post,req,token,directory,users,db,startBoard,projects,sign,same,hash,fail,forbid,json,cookie,image,records}=ctx
  if(post&&q.op!=='unlock')forbid()
  const entry=directory.shares?.find(s=>s.id===token)
  const now=Date.now()
  if(!entry||entry.until<=now)return json({state:'expired'},410)
  const project=projects.find(p=>p.id===entry.pid)
  const tenant=tenantFor(directory,project)
  if(!tenant?.active||!tenant.allowShares||!project||entry.revoked||!creatorAllowed(entry,users))return json({state:'revoked'},410)
  const key='view_'+entry.id
  const proof=sign('view/'+entry.id+'/'+entry.until)
  const sent=(req.headers.get('cookie')||'').split(';').map(s=>s.trim()).find(s=>s.startsWith(key+'='))?.slice(key.length+1)
  if(post){
    const record=await limit(ctx,'view/'+entry.id,10,5)
    if(typeof q.password!=='string'||q.password.length>128||!same(hash(q.password,entry.id),entry.digest)){
      await record();fail('访问密码不正确，请向分享人核对。',403)
    }
    return json({ok:true},200,{'Set-Cookie':key+'='+proof+cookie+'; Max-Age='+Math.floor((entry.until-now)/1000)})
  }
  if(!sent||!same(sent,proof))return json({state:'locked'},401)
  const base={state:'open',until:entry.until,now}
  const board=(await db.getWithMetadata('boards/'+entry.pid,{type:'json'}))?.data||startBoard(entry.pid)
  const items=board.items.filter(t=>entry.ids.includes(t.id))
  // The update marker is scoped to the shared items, never to the entire project.
  base.marker=sign(JSON.stringify([entry.history,items.map(t=>[t.id,t.events.length,t.changes||0])]))
  if(q.ping==='1')return json(base)
  const available=entry.history&&entry.files?board.releases.filter(r=>r.file&&r.ids.every(k=>entry.ids.includes(k))):[]
  if(q.file)return download({...ctx,pid:entry.pid},available.find(r=>r.id===q.file))
  if(q.img){
    if(entry.pid==='sample'&&items.some(t=>t.pic===q.img)&&records.some(t=>t.pic===q.img))return image(readFileSync('private/'+q.img+'.jpg'))
    if(!entry.history||!items.some(t=>t.events.some(e=>e.pics.includes(q.img))))forbid()
    return image(await db.get('pictures/'+entry.pid+'/'+q.img,{type:'arrayBuffer'}))
  }
  const files=available.map(r=>({id:r.id,fileVersion:r.fileVersion,file:{name:r.file.name,size:r.file.size}}))
  return json({...base,files,title:project.title,scope:entry.title,history:entry.history,items:items.map(t=>({
    id:t.id,title:t.title,steps:t.steps,expected:t.expected,original:t.original,pic:t.pic,
    status:t.events.at(-1)?.status||'pending',version:t.events.at(-1)?.version||1,
    events:entry.history?t.events.flatMap(({note,time,action,pics,role,version,editedAt,deletedAt,withdrawn,priority,title,release,moderatedAt,replyTo,resolvedAt},pos)=>moderatedAt?[]:[{
      pos,replyTo,resolvedAt,
      note:action==='assign'?'负责人或截止日期已更新':note,time,action,pics,role,version,editedAt,deletedAt,withdrawn,priority,title,release
    }]):[]
  }))})
}
