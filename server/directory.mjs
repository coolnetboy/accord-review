import {randomBytes} from 'node:crypto'
import {limit,duplicate,display} from './access.mjs'
import {phase,tenantFor,memberOf,managerOf,hasProject,audit} from './tenants.mjs'

const roles=['team','developer','client','viewer']
const validMember=u=>u&&(!u.registration||u.registration==='approved')
const expires=72*3600000
const unavailable='邀请已失效、已被接受或已过期，请联系管理员重新生成。'
function findInvitation({q,users,sign}){
  if(typeof q.code!=='string'||!/^[a-f0-9]{36}$/.test(q.code))return
  const fingerprint=sign('setup/'+q.code)
  return users.find(u=>u.active&&u.setup?.fingerprint===fingerprint&&u.setup.until>Date.now())
}
export async function accept(ctx,loggedIn){
  const {q,fail,hash,same,json,commit,uid}=ctx
  const u=findInvitation(ctx)
  if(!u)fail(unavailable,410)
  if(q.op==='checkInvitation')return json({until:u.setup.until})
  const record=await limit(ctx,'invite/'+u.id,8,10)
  if(typeof q.password!=='string'||q.password.length>128||!same(hash(q.password,u.id),u.hash)){
    await record()
    fail('初始密码有误，请向管理员核对。')
  }
  u.setup={accepted:Date.now(),until:u.setup.until}
  u.version=uid()
  await commit()
  return loggedIn(u.id,u.version)
}
export async function setup(ctx,user,loggedIn){
  const {q,post,fail,forbid,uid,commit,json,hash,same}=ctx
  if(!user.setup.accepted||user.setup.until<=Date.now())fail('初始密码已失效，请联系管理员重发邀请。',401)
  if(!post&&!q.pid&&!q.img&&!q.file&&!q.updates)return json({setupRequired:true,account:user.name,name:display(user),actor:user.id})
  if(!post||q.op!=='finishSetup'||q.actor!==user.id)forbid()
  const pw=q.newPassword
  if(typeof pw!=='string'||pw.length<6||pw.length>128||!pw.trim())fail('新密码需为 6 至 128 位，不能全为空格。')
  const digest=hash(pw,user.id)
  if(same(digest,user.hash))fail('请设置与初始密码不同的新密码。')
  user.hash=digest
  user.version=uid()
  user.activated=Date.now()
  delete user.setup
  await commit()
  return loggedIn(user.id,user.version)
}
function issue(ctx,u){
  const {uid,hash,sign}=ctx
  const code=uid(),password=randomBytes(12).toString('base64url')
  u.version=uid()
  u.hash=hash(password,u.id)
  u.setup={fingerprint:sign('setup/'+code),until:Date.now()+expires}
  return {uid:u.id,account:u.name,code,password,until:u.setup.until}
}
function target(ctx,tid){
  const t=ctx.directory.tenants.find(x=>x.id===tid)
  if(!t?.active||(!ctx.admin&&!managerOf(ctx.user,t)))ctx.forbid()
  return t
}
function assign(ctx,u,p,role){
  if(!p||!roles.includes(role)&&role!=='none')ctx.fail('请选择有效的项目及角色。')
  if(role==='none')delete u.access[p.id]
  else{u.memberships[p.tenantId]??='member';u.access[p.id]=role}
  if(!['team','client'].includes(role))for(const s of ctx.directory.shares||[])if(s.pid===p.id&&s.user===u.id)s.revoked=true
}
export async function directoryAction(ctx){
  const {q,admin,user,users,directory,projects,name,field,fail,forbid,uid,commit,json,conflict}=ctx
  const u=users.find(x=>x.id===q.uid)
  let result=true
  if(q.op==='provision'){
    if(!admin)forbid()
    const account=field(q.account,254,true),label=field(q.display,40,true)
    if(['admin','管理员'].includes(account.toLowerCase())||['admin','管理员'].includes(label.toLowerCase())||
      /[\s\x00-\x1f]/.test(account)||/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/u.test(label+account))fail('请检查账号和姓名，账号不能包含空格或使用管理员名称。')
    if(duplicate(users,account))fail('账号已存在，请从用户列表查看详情。',409)
    if(!Array.isArray(q.grants)||!q.grants.length||q.grants.length>projects.length)fail('请至少分配一个项目角色。')
    const person={id:uid(),name:account,display:label,access:{},memberships:{},created:Date.now(),active:true}
    for(const a of q.grants){
      const p=projects.find(x=>x.id===a?.pid)
      if(!p||person.access[p.id]||!roles.includes(a.role))fail('请核对项目和角色。')
      const t=target(ctx,p.tenantId)
      assign(ctx,person,p,a.role)
      audit(t,name,'创建并邀请 '+label+' · '+p.title)
    }
    if(q.group){
      const t=target(ctx,q.tenantId)
      const g=t.groups.find(g=>g.id===q.group)
      if(!g)conflict()
      person.memberships[t.id]='member'
      g.ids.push(person.id)
    }
    users.push(person)
    result=issue(ctx,person)
  }else if(['reissue','revokeInvitation'].includes(q.op)){
    if(!admin||!u?.setup||!u.active)forbid()
    if(q.op==='reissue')result=issue(ctx,u)
    else{u.setup={revoked:true,until:0};u.version=uid()}
    for(const t of directory.tenants.filter(t=>memberOf(u,t)))audit(t,name,(q.op==='reissue'?'重新生成邀请 · ':'撤销邀请 · ')+display(u))
  }else if(q.op==='accessRole'){
    if(!admin||!u||u.registration==='pending')forbid()
    const t=target(ctx,q.tenantId)
    const p=projects.find(p=>p.id===q.projectId&&p.tenantId===t.id)
    if(!p||!roles.includes(q.role))fail('请选择可用项目及角色。')
    if(u.registration==='rejected')u.registration='approved'
    assign(ctx,u,p,q.role)
    audit(t,name,'添加项目授权 · '+display(u)+' · '+p.title)
  }else if(q.op.startsWith('group')){
    const t=target(ctx,q.tenantId)
    const g=t.groups.find(g=>g.id===q.group)
    if(!g&&q.op!=='groupCreate')conflict()
    if(q.op==='groupCreate'||q.op==='groupRename'){
      const title=field(q.title,50,true)
      if(t.groups.some(x=>x!==g&&x.title.toLowerCase()===title.toLowerCase()))fail('该工作区已存在同名用户组。')
      if(q.op==='groupCreate'){
        const group={id:uid(),title,ids:[]}
        t.groups.push(group)
        result={id:group.id}
      }else g.title=title
      audit(t,name,(g?'重命名用户组 · ':'创建用户组 · ')+title)
    }else if(q.op==='groupDelete'){
      if(q.title!==g.title)conflict()
      t.groups=t.groups.filter(x=>x!==g)
      audit(t,name,'删除用户组 · '+g.title)
    }else if(q.op==='groupMember'){
      if(!validMember(u)||(!admin&&(!memberOf(u,t)||managerOf(u,t)))||typeof q.add!=='boolean')forbid()
      if(q.add===g.ids.includes(u.id))conflict()
      if(q.add){u.memberships[t.id]??='member';g.ids.push(u.id)}
      else g.ids=g.ids.filter(id=>id!==u.id)
      audit(t,name,(q.add?'加入':'移出')+'「'+g.title+'」 · '+display(u))
    }else if(q.op==='groupGrant'){
      const p=projects.find(p=>p.id===q.projectId&&p.tenantId===t.id)
      if(!p||!g.ids.length||!Array.isArray(q.selected)||!q.selected.length||q.selected.length>g.ids.length)fail('请核对成员和项目。')
      const seen=new Set()
      for(const a of q.selected){
        const x=users.find(m=>m.id===a?.id)
        if(!validMember(x)||!x.active||!g.ids.includes(x.id)||!memberOf(x,t)||!admin&&managerOf(x,t))forbid()
        if((x.access[p.id]||'none')!==a.previous||seen.has(x.id))conflict()
        seen.add(x.id)
        assign(ctx,x,p,q.role)
      }
      audit(t,name,'批量设置「'+g.title+'」 · '+p.title+' · '+seen.size+' 人')
    }else forbid()
  }else forbid()
  await commit()
  return json(result)
}

export async function dashboard(ctx){
  const {q,directory,user,admin,users,projects,db,forbid,json,startBoard}=ctx
  const p=projects.find(x=>x.id===q.projectId)
  const t=tenantFor(directory,p)
  if(!p||!t?.active)forbid()
  const manager=admin||managerOf(user,t)
  if(!manager&&!hasProject(directory,user,p))forbid()
  const b=(await db.getWithMetadata('boards/'+p.id,{type:'json'}))?.data||startBoard(p.id)
  const roster=users.filter(u=>validMember(u)&&hasProject(directory,u,p)&&(manager||phase(u)==='active'))
    .map(u=>({name:display(u),role:u.access[p.id],...(manager?{id:u.id,phase:phase(u)}:{})}))
  const counts={pending:0,issue:0,doing:0,blocked:0,ready:0,retest:0,passed:0}
  let overdue=0,unassigned=0,urgent=0,latest=0
  const owners=new Set(['admin',...users.filter(u=>phase(u)==='active'&&['team','developer'].includes(u.access[p.id])).map(u=>u.id)])
  for(const item of b.items){
    const status=item.events.at(-1)?.status||'pending'
    counts[status]++
    for(const e of item.events)latest=Math.max(latest,e.editedAt||e.time||0)
    if(['pending','issue','doing','blocked'].includes(status)){
      const a=item.assignment
      if(!a||!owners.has(a.id))unassigned++
      else if(a.due&&Date.parse(a.due+'T23:59:59.999+08:00')<Date.now())overdue++
      if(['issue','doing','blocked'].includes(status)&&item.events.findLast(e=>e.priority)?.priority==='urgent')urgent++
    }
  }
  const signed=b.confirmed?b.signoffs?.at(-1):null
  return json({projectId:p.id,counts,total:b.items.length,latest:Math.max(latest,signed?.time||0),
    releases:b.releases.length,confirmed:!!b.confirmed,overdue,unassigned,urgent,roster,allowShares:t.allowShares})
}
