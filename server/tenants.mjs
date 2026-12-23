// Projects keep their existing opaque IDs and blob keys. The directory controls ownership.
const roles=['viewer','developer','team','client']
export function phase(u){
  if(!u.active)return 'disabled'
  if(u.registration==='rejected')return 'rejected'
  if(!u.setup)return 'active'
  if(u.setup.revoked)return 'revoked'
  if(u.setup.until<=Date.now())return 'expired'
  return u.setup.accepted?'accepted':'invited'
}
export function prepare(directory){
  directory.tenants??=[{id:'main',title:'默认工作区',active:true,allowShares:true,description:'',log:[]}]
  for(const t of directory.tenants){
    t.groups??=[]
    if(t.id==='main'&&t.title==='默认租户')t.title='默认工作区'
  }
  for(const p of directory.projects)p.tenantId??='main'
  for(const u of directory.users){
    u.memberships??={}
    for(const p of directory.projects)if(u.access[p.id])u.memberships[p.tenantId]??='member'
  }
}
export function tenantFor(directory,p){
  return directory.tenants.find(t=>t.id===p?.tenantId)
}
export function memberOf(u,t){return !!u?.memberships?.[t.id]}
export function managerOf(u,t){return t?.active&&u?.memberships?.[t.id]==='manager'}
export function hasProject(directory,u,p){
  const t=tenantFor(directory,p)
  return t?.active&&memberOf(u,t)&&u.access[p.id]
}
export function audit(t,who,what){
  t.log=[{who,what,time:Date.now()},...(t.log||[])].slice(0,60)
}
export function accountInfo(directory,user,admin){
  const profile=admin?directory.profile:user.profile
  const tenants=directory.tenants.filter(t=>admin||t.active&&memberOf(user,t)).map(t=>({
    id:t.id,title:t.title,role:admin?'admin':user.memberships[t.id],active:t.active,allowShares:t.allowShares
  }))
  return {tenants,profile:profile||{},canManage:admin||tenants.some(t=>t.role==='manager')}
}
function revoke(directory,projects,userId){
  for(const s of directory.shares||[])if(projects.some(p=>p.id===s.pid)&&(!userId||s.user===userId))s.revoked=true
}
function summary(directory,admin,user){
  const all=directory.users.filter(u=>!u.registration||u.registration==='approved')
  return {
    accounts:admin?directory.users.filter(u=>u.registration!=='pending').map(u=>({
      id:u.id,name:u.display||u.name,account:u.name,active:u.active,phase:phase(u),until:u.setup?.until,created:u.created,activated:u.activated,
      company:u.profile?.company||'',position:u.profile?.position||'',contact:u.profile?.contact||'',
      projectCount:Object.keys(u.access).length,linkCount:(directory.shares||[]).filter(s=>s.user===u.id&&!s.revoked&&s.until>Date.now()).length
    })):[],
    tenants:directory.tenants.filter(t=>admin||managerOf(user,t)).map(t=>{
      const projects=directory.projects.filter(p=>p.tenantId===t.id)
      const members=all.filter(u=>memberOf(u,t)).map(u=>({
        id:u.id,name:u.display||u.name,account:u.name,active:u.active,phase:phase(u),role:u.memberships[t.id],
        access:Object.fromEntries(projects.map(p=>[p.id,u.access[p.id]||'none']))
      }))
      const requests=directory.users.filter(u=>u.registration==='pending'&&u.requestTenant===t.id).map(u=>({id:u.id,name:u.display,account:u.name,organization:u.organization}))
      const shares=(directory.shares||[]).filter(s=>projects.some(p=>p.id===s.pid)&&!s.revoked&&s.until>Date.now())
        .map(s=>({id:s.id,name:s.title,pid:s.pid,until:s.until,by:members.find(u=>u.id===s.user)?.name||'管理员'}))
      return {...t,members,projects,requests,shares}
    })
  }
}
export async function manage(ctx){
  const {q,field,link,admin,user,users,projects,directory,uid,json,commit,forbid,fail,conflict,name}=ctx
  const orgs=directory.tenants
  let projectId
  if(q.op==='profile'){
    const display=field(q.display,40,true)
    if(!admin&&['admin','管理员'].includes(display.toLowerCase()))fail('请使用本人的姓名或昵称。')
    const contact=field(q.contact||'',254)
    if(contact&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contact))fail('请输入有效的联系邮箱。')
    const profile={display,contact,company:field(q.company||'',80),position:field(q.position||'',50),
      motion:q.motion!==false,notify:q.notify!==false}
    if(admin)directory.profile=profile
    else{user.profile=profile;user.display=display}
    await commit()
    return json(true)
  }
  if(!admin&&(!user.active||user.registration&&user.registration!=='approved'||!orgs.some(t=>managerOf(user,t))))forbid()
  if(q.op==='tenantList')return json(summary(directory,admin,user))
  let t=orgs.find(o=>o.id===q.tenantId)
  if(q.op==='tenantCreate'){
    if(!admin)forbid()
    t={id:uid(),created:Date.now(),active:true,allowShares:true,log:[]}
    orgs.push(t)
  }
  if(!t||!admin&&!managerOf(user,t))forbid()
  const owned=projects.filter(p=>p.tenantId===t.id)
  const u=users.find(x=>x.id===q.uid)
  const p=owned.find(x=>x.id===q.projectId)
  const who=u?.display||u?.name
  const log=message=>audit(t,name,message)
  if(!t.active&&!['tenantStatus','tenantDelete'].includes(q.op))fail('工作区已停用，请先恢复。')
  switch(q.op){
    case 'tenantCreate':case 'tenantEdit':{
      const title=field(q.title,60,true)
      if(orgs.some(o=>o.id!==t.id&&o.title.toLowerCase()===title.toLowerCase()))fail('该工作区名称已存在。')
      t.title=title
      t.description=field(q.description||'',150)
      if(admin&&typeof q.allowShares==='boolean'){
        if(!q.allowShares)revoke(directory,owned)
        t.allowShares=q.allowShares
      }
      log((q.op==='tenantCreate'?'创建工作区 · ':'更新设置 · ')+title+(t.allowShares?'':' · 禁止对外分享'))
      break
    }
    case 'tenantStatus':
      if(!admin)forbid()
      if(typeof q.active!=='boolean'||q.active===t.active)conflict()
      t.active=q.active
      if(!t.active){revoke(directory,owned);delete t.invite}
      log(t.active?'恢复工作区':'停用工作区并撤销对外分享')
      break
    case 'tenantDelete':
      if(!admin||t.id==='main')forbid()
      if(q.title!==t.title||owned.length||users.some(x=>memberOf(x,t)||x.requestTenant===t.id&&x.registration==='pending'))fail('仅能删除没有项目、成员或待审核申请的空工作区。请核对工作区名。')
      orgs.splice(orgs.indexOf(t),1)
      break
    case 'tenantInvite':
      if(q.enabled===true)t.invite={code:uid(),until:Date.now()+72*3600000}
      else delete t.invite
      log(t.invite?'生成新的 3 天注册邀请':'撤销注册邀请')
      break
    case 'tenantReview':
      if(!u||u.registration!=='pending'||u.requestTenant!==t.id)forbid()
      if(q.approve===true){
        if(!p||!roles.includes(q.role))fail('请为申请人选择项目及权限。')
        u.access={[p.id]:q.role};u.memberships={[t.id]:'member'};u.registration='approved'
      }else if(q.approve===false)u.registration='rejected'
      else fail('请选择审核结果')
      u.reviewed=Date.now()
      log((q.approve?'批准注册 · ':'拒绝注册 · ')+who)
      break
    case 'tenantMember':
      if(!u||u.registration&&u.registration!=='approved')forbid()
      if(!admin&&(!memberOf(u,t)||u.memberships[t.id]==='manager'||q.role!=='remove'))forbid()
      if(q.role==='remove'){
        if(!memberOf(u,t))conflict()
        delete u.memberships[t.id]
        for(const g of t.groups)g.ids=g.ids.filter(id=>id!==u.id)
        for(const project of owned)delete u.access[project.id]
        revoke(directory,owned,u.id)
        log('移除成员 · '+who)
      }else{
        if(!['manager','member'].includes(q.role))fail('请选择工作区角色。')
        u.memberships[t.id]=q.role
        log('设置'+(q.role==='manager'?'工作区管理员':'成员')+' · '+who)
      }
      break
    case 'tenantGrant':
      if(!p||!u||!memberOf(u,t)||!admin&&u.memberships[t.id]==='manager')forbid()
      if(q.role==='none')delete u.access[p.id]
      else if(roles.includes(q.role))u.access[p.id]=q.role
      else fail('请选择项目角色。')
      if(!['team','client'].includes(q.role))revoke(directory,[p],u.id)
      log('调整「'+p.title+'」权限 · '+who+' · '+({team:'交付方',viewer:'只读',client:'甲方验收',developer:'开发人员',none:'无权限'})[q.role])
      break
    case 'tenantProject':{
      const title=field(q.title,70,true),url=link(q.url||'')
      projectId=q.projectId
      if(q.projectId){
        if(!p)forbid()
        Object.assign(p,{title,url});log('编辑项目 · '+title)
      }else{
        const created={id:uid(),title,url,tenantId:t.id}
        projectId=created.id
        projects.push(created)
        if(!admin)user.access[created.id]='team'
        log('创建项目 · '+title)
      }
      break
    }
    case 'tenantMove':{
      const destination=orgs.find(o=>o.id===q.destination)
      if(!admin||!p||!destination?.active||destination===t||q.title!==p.title)forbid()
      for(const x of users)delete x.access[p.id]
      revoke(directory,[p])
      p.tenantId=destination.id
      log('移出项目 · '+p.title)
      audit(destination,name,'移入项目 · '+p.title)
      break
    }
    case 'tenantRevoke':{
      const s=directory.shares?.find(s=>s.id===q.shareId&&owned.some(p=>p.id===s.pid))
      if(!s)forbid()
      s.revoked=true
      log('撤销分享 · '+s.title)
      break
    }
    default:forbid()
  }
  await commit()
  return json({tenantId:t.id,projectId})
}
