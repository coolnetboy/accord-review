import {address,contacts} from './mentions.mjs'
import {messageFor} from '../public/address.js'
import {accept,setup,directoryAction,dashboard} from './directory.mjs'
import {prepare,tenantFor,hasProject,accountInfo,manage,audit} from './tenants.mjs'
import {filePart,attachment,download,purgeFile} from './files.mjs'
import {limit,register,review,changeShare,visit,publicLinks,requestList,duplicate,display,pending} from './access.mjs'
import { readFileSync,existsSync } from 'node:fs'
import { randomBytes, scryptSync, createHmac, timingSafeEqual } from 'node:crypto'

const records=JSON.parse(readFileSync('private/list.json','utf8'))
export const initial={id:'sample',title:'会议室预约 · 演示项目',url:''}
const roles=['client','team','developer','viewer']
export const uid=()=>randomBytes(18).toString('hex')
export const hash=(pw,salt)=>scryptSync(pw,salt,32).toString('hex')
export function credentials(){
  const pw=process.env.ADMIN_PASSWORD
  if(pw) return pw.length>=12&&pw.length<=128 ? {key:pw,password:pw} : null
  if(existsSync('private/bootstrap.json'))return JSON.parse(readFileSync('private/bootstrap.json','utf8'))
}
const valid=(s,n)=>typeof s==='string'&&s.length<=n
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status,expected:true})}
const conflict=()=>fail('其他人已更新此处。请先刷新，再核对并提交。',409)
const forbid=()=>fail('没有此项目或操作的权限',403)
function field(s,max,required=false){
  if(!valid(s,max)||required&&!s.trim())fail('有内容为空或超出长度限制')
  return s.trim()
}
function link(s){
  s=field(s,1000)
  if(!s)return ''
  try{
    const u=new URL(s)
    if(u.protocol==='https:'&&!u.username&&!u.password)return u.href
  }catch{}
  fail('请填写完整的 HTTPS 地址')
}
const json=(data,status=200,headers={})=>new Response(JSON.stringify(data),{status,headers:{
  'Content-Type':'application/json; charset=utf-8','Cache-Control':'private,no-store',
  'X-Content-Type-Options':'nosniff',...headers
}})
function image(bytes){
  if(!bytes)fail('图片已不存在',404)
  return new Response(bytes,{headers:{'Content-Type':'image/jpeg','Cache-Control':'private,no-store',
    'Content-Security-Policy':"default-src 'none'; sandbox",'X-Content-Type-Options':'nosniff',
    'Cross-Origin-Resource-Policy':'same-origin'}})
}
export function startBoard(id){
  const items=id==='sample'?records.map(t=>({...t,events:[]})):[]
  return {items,releases:[],signoffs:[],revision:0}
}
export function state(item){
  const last=item.events.at(-1)
  return {status:last?.status||'pending',version:last?.version||1}
}
async function save(db,key,row,data){
  if(Buffer.byteLength(JSON.stringify(data))>3500000)fail('当前记录已达容量上限，请导出并创建下一期项目',413)
  const result=await db.setJSON(key,data,row?{onlyIfMatch:row.etag}:{onlyIfNew:true})
  if(!result.modified)conflict()
}
const kid='workspace'
const cookie='; Path=/; HttpOnly; Secure; SameSite=Lax'
export async function handler(req,db,auth,options={}){
  try{return await dispatch(req,db,auth,options)}
  catch(err){
    if(err.expected===true)return json({error:err.message},err.status)
    console.error('review api',err.name,err.message?.slice(0,150))
    return json({error:'服务暂不可用，请稍后刷新重试'},500)
  }
}
async function dispatch(req,db,auth,options){
  if(!auth?.key)fail('管理员需配置 12 至 128 位 ADMIN_PASSWORD 并重新部署，或使用部署脚本。',503)
  const post=req.method==='POST',url=new URL(req.url)
  if(!post&&req.method!=='GET')fail('不支持的请求方式',405)
  let q=Object.fromEntries(url.searchParams)
  if(post){
    if(req.headers.get('content-type')?.split(';')[0]!=='application/json'||req.headers.get('sec-fetch-site')==='cross-site')forbid()
    const raw=await req.text()
    if(raw.length>4100000)fail('截图过大，请减少数量或缩小图片',413)
    try{q=JSON.parse(raw)}catch{fail('请求格式错误')}
    if(!q||typeof q.op!=='string')fail('操作无效')
  }
  const sign=s=>createHmac('sha256',auth.key).update(s).digest('hex')
  const same=(a,b)=>timingSafeEqual(Buffer.from(sign(a)),Buffer.from(sign(b)))
  const row=await db.getWithMetadata(kid,{type:'json'})
  const directory=row?.data||{projects:[{...initial}],users:structuredClone(auth.seed||[])}
  prepare(directory)
  const {projects,users}=directory
  const ctx={q,post,req,db,auth,options,sign,same,directory,projects,users,field,fail,uid,hash,json,forbid,conflict,save,
    cookie,image,startBoard,records,commit:()=>save(db,kid,row,directory)}
  if(url.searchParams.has('share'))return visit({...ctx,token:url.searchParams.get('share')})
  if(post&&q.op==='register')return register(ctx)
  // Binding the admin override to the deployment key preserves the existing recovery flow.
  const source=sign('accord/admin-login/v1')
  const savedAdmin=directory.adminLogin?.source===source?directory.adminLogin:null
  function matchesPassword(isAdmin,member,password){
    if(!isAdmin)return !!member?.active&&same(hash(password,member.id),member.hash)
    if(savedAdmin)return same(hash(password,savedAdmin.salt),savedAdmin.digest)
    return auth.password?same(password,auth.password):same(hash(password,auth.salt),auth.digest)
  }
  const signSession=(token,adminLogin)=>adminLogin
    ?createHmac('sha256',adminLogin.sessionKey).update(sign(token)).digest('hex')
    :sign(token)
  function loggedIn(memberId,version,adminLogin=null){
    const token=[memberId,Date.now()+28800000,version].join('.')
    return json(true,200,{'Set-Cookie':'review='+token+'.'+signSession(token,adminLogin)+cookie+'; Max-Age=28800'})
  }
  if(post&&['acceptInvitation','checkInvitation'].includes(q.op))return accept(ctx,loggedIn)
  const denied=()=>fail('账号或密码错误，或账号已停用',401)
  if(post&&q.op==='login'){
    if(!valid(q.name,254)||!valid(q.pw,128))denied()
    const limitKey=options.ip?'throttle/'+sign('login/'+options.ip):null
    const attempts=limitKey?await db.getWithMetadata(limitKey,{type:'json'}):null
    const window=attempts?.data?.until>Date.now()?attempts.data:{until:Date.now()+300000,count:0}
    if(window.count>=15)fail('登录失败次数过多，请五分钟后再试',429)
    const account=q.name.trim().toLowerCase()
    const matches=users.filter(x=>x.name.toLowerCase()===account)
    const u=matches.length===1?matches[0]:matches.find(x=>x.name===q.name.trim())
    const admin=account==='admin'
    if(!matchesPassword(admin,u,q.pw)){
      if(limitKey)await save(db,limitKey,attempts,{...window,count:window.count+1})
      denied()
    }
    if(!admin&&u.setup&&(!u.setup.accepted||u.setup.until<=Date.now()))fail('请通过有效邀请链接接受邀请。链接失效时，请联系管理员重新生成。')
    return admin?loggedIn('admin',savedAdmin?.version||'admin',savedAdmin):loggedIn(u.id,u.version)
  }
  if(post&&q.op==='logout')return json(true,200,{'Set-Cookie':'review='+cookie+'; Max-Age=0'})
  const [id,exp,v,sig]=(req.headers.get('cookie')?.match(/(?:^|; *)review=([^;]+)/)?.[1]||'').split('.')
  const admin=id==='admin',user=users.find(x=>x.id===id)
  const versionOK=admin?v===(savedAdmin?.version||'admin'):user?.active&&v===user.version
  if(!sig||!versionOK||!(+exp>Date.now())||!same(sig,signSession([id,exp,v].join('.'),admin?savedAdmin:null))){
    return json({error:'请先登录',demo:!!options.demo},401)
  }
  if(!admin&&user.setup)return setup(ctx,user,loggedIn)
  if(!post&&q.inbox==='1'){
    if(!admin)forbid()
    return json({requests:requestList(users)})
  }
  const name=admin?(directory.profile?.display||'管理员'):display(user)
  const eligible=p=>tenantFor(directory,p)?.active&&(admin||hasProject(directory,user,p))
  const project=q.pid?projects.find(p=>p.id===q.pid&&eligible(p)):projects.find(eligible)
  const role=project&&(admin?'admin':user.access[project.id])
  const accessible=projects.filter(eligible).map(p=>({...p,role:admin?'admin':user.access[p.id]}))
  const info={admin,name,account:admin?'admin':user.name,projects:accessible,demo:!!options.demo,actor:id,...accountInfo(directory,user,admin)}
  if(post&&q.actor!==undefined&&q.actor!==id)fail('当前浏览器登录账号已变化，请刷新并核对身份。',409)
  if(post&&q.op==='dashboard')return dashboard({...ctx,admin,user})
  if(post&&(q.op.startsWith('group')||['provision','reissue','revokeInvitation','accessRole'].includes(q.op)))return directoryAction({...ctx,admin,user,name})
  if(post&&(q.op==='profile'||q.op.startsWith('tenant')))return manage({...ctx,name,user,admin,link})
  // This action is tied to the signed-in account, independent of project access.
  if(post&&q.op==='changePassword'){
    if(q.uid!==undefined&&q.uid!==id)forbid()
    if(!valid(q.currentPassword,128)||!q.currentPassword)fail('请输入当前密码。')
    if(!valid(q.newPassword,128)||q.newPassword.length<6||!q.newPassword.trim())fail('新密码需为 6 至 128 位，不能全为空格。')
    const recordFailure=await limit(ctx,'change-password/'+id+'/'+v,5,5)
    if(!matchesPassword(admin,user,q.currentPassword)){
      await recordFailure()
      fail('当前密码不正确，请重新输入。')
    }
    if(same(q.currentPassword,q.newPassword))fail('新密码不能与当前密码相同。')
    const version=uid()
    if(admin){
      const salt=uid()
      directory.adminLogin={source,version,salt,digest:hash(q.newPassword,salt),sessionKey:uid()}
    }else{
      user.hash=hash(q.newPassword,user.id)
      user.version=version
    }
    await ctx.commit()
    return loggedIn(id,version,admin?directory.adminLogin:null)
  }
  if(post&&q.op==='deleteUser'){
    if(!admin||q.uid==='admin')forbid()
    const index=users.findIndex(u=>u.id===q.uid)
    if(index<0)conflict()
    const target=users[index]
    if(q.account!==target.name)conflict()
    users.splice(index,1)
    for(const t of directory.tenants)for(const g of t.groups)g.ids=g.ids.filter(id=>id!==target.id)
    directory.shares=(directory.shares||[]).filter(s=>s.user!==target.id)
    await ctx.commit()
    return json(true)
  }
  if(admin)info.requests=requestList(users)
  if(post&&['approve','reject'].includes(q.op))return review({...ctx,admin})
  if(!admin&&user.registration&&user.registration!=='approved'){
    if(post||q.img||q.pid)forbid()
    return json({...info,projects:[],registration:user.registration,email:user.name})
  }
  if(post&&q.op==='project'){
    if(!admin)forbid()
    const t=directory.tenants.find(t=>t.id===(q.tenantId||project?.tenantId||'main'))
    if(!t?.active)forbid()
    const p={id:uid(),tenantId:t.id,title:field(q.title,70,true),url:link(q.url)}
    audit(t,name,'创建项目 · '+p.title)
    projects.push(p)
    await save(db,kid,row,directory)
    return json(p)
  }
  if((!project||!role)&&!(admin&&post&&['reset','toggle'].includes(q.op))){
    if(!post&&!q.pid&&!q.img)return json(info)
    forbid()
  }
  const pid=project?.id
  const tenant=tenantFor(directory,project)
  if(post&&['edit','invite','grant','toggle','reset'].includes(q.op)){
    if(!admin)forbid()
    if(q.op==='edit'){
      project.title=field(q.title,70,true)
      project.url=link(q.url)
      audit(tenant,name,'更新项目 · '+project.title)
    }else{
      let u=users.find(x=>x.id===q.uid)
      if(q.op==='invite'){
        const username=field(q.name,40,true)
        if(['admin','管理员'].includes(username.toLowerCase())||duplicate(users,username))fail('账号已存在，请直接在下方授权')
        u={id:uid(),name:username,access:{},active:true,created:Date.now()}
        users.push(u)
      }
      if(!u||pending(u))fail('请在注册申请中处理该账号。')
      if(['invite','grant'].includes(q.op)){
        if(q.op==='grant'&&q.role==='none')delete u.access[pid]
        else if(roles.includes(q.role)){u.access[pid]=q.role;if(u.registration==='rejected')u.registration='approved'}
        else fail('请选择角色')
        if(q.role!=='none'){u.memberships??={};u.memberships[tenant.id]??='member'}
        audit(tenant,name,'调整项目权限 · '+project.title+' · '+display(u))
      }
      if(q.op==='toggle'){
        u.active=!u.active
        if(!u.active&&u.setup)u.setup={revoked:true,until:0}
      }
      if(q.op==='reset'&&u.setup)fail('该账号尚未激活，请重新生成邀请。')
      if(['invite','reset'].includes(q.op)){
        if(!valid(q.pw,128)||q.pw.length<6||!q.pw.trim())fail('密码需 6 至 128 位')
        u.hash=hash(q.pw,u.id)
      }
      if(q.op!=='grant')u.version=uid()
      if(q.op==='toggle'||q.op==='reset'||(q.op==='grant'&&['none','viewer','developer'].includes(q.role))){
        for(const s of directory.shares||[])if(s.user===u.id&&(q.op!=='grant'||s.pid===pid))s.revoked=true
      }
    }
    await save(db,kid,row,directory)
    return json(true)
  }
  if(!post&&q.img&&pid==='sample'&&records.some(r=>r.pic===q.img))return image(readFileSync('private/'+q.img+'.jpg'))
  const key='boards/'+pid
  const old=await db.getWithMetadata(key,{type:'json'})
  const board=old?.data||startBoard(pid)
  const {items,releases}=board
  board.signoffs??=[]
  board.revision??=0
  if(!post&&q.img){
    if(!items.some(t=>t.events.some(e=>e.pics.includes(q.img))))forbid()
    return image(await db.get('pictures/'+pid+'/'+q.img,{type:'arrayBuffer'}))
  }
  if(post&&q.op==='share'&&!tenant.allowShares)forbid()
  if(post&&['share','unshare','shareScope'].includes(q.op))return changeShare({...ctx,role,actor:id,pid,board})
  const team=admin||role==='team',client=role==='client',developer=role==='developer'
  if(team||client)info.shares=publicLinks(directory,pid,id,admin,users)
  const fileCtx={...ctx,id,pid,releases}
  if(!post&&q.file)return download(fileCtx,releases.find(r=>r.id===q.file))
  if(post&&q.op==='filePart'){
    if(!team&&!developer||q.pid!==pid)forbid()
    return filePart(fileCtx)
  }
  const handlers=[{id:'admin',name:'管理员',role:'admin'},...users.filter(u=>u.active&&!u.setup&&!pending(u)&&['developer','team'].includes(u.access[pid]))
    .map(u=>({id:u.id,name:display(u),role:u.access[pid]}))]
  if(team||developer)info.handlers=handlers
  for(const t of items){
    if(t.assignment&&t.assignment.id!=='admin'&&!handlers.some(u=>u.id===t.assignment.id))t.assignment=null
    for(const e of t.events){
      // Accounts in the original release had a unique login name and no separate display name.
      if(!e.actor)e.actor=e.role==='admin'&&e.by==='管理员'?'admin':users.find(u=>!u.registration&&!u.created&&u.name===e.by)?.id
    }
  }
  // The server derives the recipient from the session. Receipts must never change a board revision.
  const people=contacts(directory,project)
  if(role!=='viewer')info.people=people.filter(m=>m.id!==id)
  const receiptKey='reply-state/'+pid+'/'+id
  if(post&&q.op==='markReplies'){
    if(q.pid!==pid||q.actor!==id)forbid()
    if(typeof q.read!=='boolean'||!Array.isArray(q.keys)||!q.keys.length||q.keys.length>30000)fail('请选择要处理的回复')
    const valid=new Map()
    for(const t of items)t.events.forEach((e,i)=>{
      const msg=messageFor(t,i,id)
      if(msg)valid.set(msg.key,msg.notify)
    })
    if(q.keys.some(k=>!valid.has(k)))fail('回复已变更，请刷新后重试。',409)
    const oldState=await db.getWithMetadata(receiptKey,{type:'json'})
    const marks=Object.fromEntries(Object.entries(oldState?.data.marks||{}).filter(([k])=>valid.has(k)))
    for(const k of q.keys){
      // Store only exceptions. Old discussions start read, new replies start unread.
      if(q.read===valid.get(k))marks[k]=q.read
      else delete marks[k]
    }
    const receipts={marks,version:uid()}
    await save(db,receiptKey,oldState,receipts)
    return json(receipts)
  }
  if(!post)info.receipts=(await db.getWithMetadata(receiptKey,{type:'json'}))?.data||{marks:{},version:'0'}
  if(!post&&q.updates==='1'){
    return json({revision:board.revision,people:info.people,
      board:q.since!==undefined&&String(board.revision)!==q.since?board:undefined,
      receipts:info.receipts.version!==q.readVersion?info.receipts:undefined,tenantId:tenant.id,actor:id,role,replyCount:items.reduce((n,t)=>n+t.events.filter(e=>!e.deletedAt&&e.actor!==id&&t.events[e.replyTo]?.actor===id&&!t.events[e.replyTo]?.deletedAt).length,0)})
  }
  if(!post)return json({...info,project,role,board,users:admin?users.filter(u=>!pending(u)).map(u=>({
    id:u.id,name:u.name,display:u.display,registration:u.registration,active:u.active,role:u.access[pid]||'none',
    projectCount:Object.keys(u.access).length,linkCount:(directory.shares||[]).filter(s=>s.user===u.id&&!s.revoked&&s.until>Date.now()).length
  })):[]})
  if(role==='viewer'||q.pid!==pid)forbid()
  const time=Date.now()
  let item=items.find(t=>t.id===q.item)
  let release
  const note=field(q.note??'',3000)
  const event=(action,status,version,pics=[],extra={})=>({action,status,version,by:name,role,actor:id,time,note,pics,...extra})
  if(q.op==='discussion'){
    if(!item||q.rev!==revision(item))conflict()
    const root=Number.isSafeInteger(q.index)&&item.events[q.index]
    if(!root||root.deletedAt||root.replyTo!==undefined||(!admin&&root.actor!==id))forbid()
    if(!['comment','block'].includes(root.action)&&!item.events.some(e=>e.replyTo===q.index))fail('尚无讨论')
    if(typeof q.resolved!=='boolean'||!!root.resolvedAt===q.resolved)conflict()
    if(q.resolved){root.resolvedAt=time;root.resolvedBy=name}
    else{delete root.resolvedAt;delete root.resolvedBy}
    item.changes=(item.changes||0)+1
    board.revision++
    await save(db,key,old,board)
    return json(true)
  }
  if(['assign','deleteEvent','editEvent'].includes(q.op)){
    if(!item||q.rev!==revision(item))conflict()
    const {status,version}=state(item)
    let removed=[],oldFile
    if(q.op==='assign'){
      const target=handlers.find(h=>h.id===q.owner)
      const assigned=handlers.find(h=>h.id===item.assignment?.id)
      if(!team&&!(developer&&!assigned&&target?.id===id))forbid()
      if(!['pending','issue','doing','blocked'].includes(status))fail('当前状态无需分配修复人员')
      if(q.owner!==''&&!target)fail('该成员已无法处理本项目，请刷新后重新选择')
      const due=field(q.due??'',10)
      if(due&&(!target||!/^\d{4}-\d{2}-\d{2}$/.test(due)||isNaN(Date.parse(due))||new Date(due).toISOString().slice(0,10)!==due))fail('请核对负责人和截止日期')
      if((item.assignment?.id||'')===q.owner&&(item.assignment?.due||'')===due)fail('负责人和截止日期没有变化')
      item.assignment=target?{id:target.id,name:target.name,due}:null
      item.events.push(event('assign',status,version,[],{note:target?'负责人 · '+target.name+(due?'　截止 '+due:''):'已取消分配'}))
    }else{
      const batch=releases.find(r=>r.id===item.events[q.index]?.release)
      oldFile=batch?.file
      if(q.file&&(!batch||!team&&!developer))forbid()
      removed=await changeRecord({db,pid,board,item,q,note,id,time,fileCtx,people})
    }
    board.revision++
    await save(db,key,old,board)
    await purgeFile(db,pid,oldFile,releases)
    const live=new Set(items.flatMap(t=>t.events.flatMap(e=>e.pics)))
    await Promise.all(removed.filter(k=>!live.has(k)).map(async k=>{
      try{await db.delete('pictures/'+pid+'/'+k)}catch{console.error('Removed screenshot could not be purged',k)}
    }))
    return json({item:item.id})
  }
  if(q.op==='signoff'){
    if(!client)forbid()
    if(q.revision!==board.revision||board.confirmed)conflict()
    if(!items.length||items.some(t=>state(t).status!=='passed'))fail('所有项目条目通过后才能确认整体验收')
    board.signoffs.push({by:name,time,note,project:project.title,url:project.url,count:items.length,
      versions:items.map(t=>[t.id,state(t).version,revision(t)])})
    board.confirmed=true
    board.revision++
    await save(db,key,old,board)
    return json(true)
  }
  if(q.op==='release'){
    if(!team&&!(developer&&q.file))forbid()
    if(!Array.isArray(q.selection)||!q.selection.length||q.selection.some(r=>!r||typeof r.id!=='string'))fail('请选择本轮复验项')
    const ids=[...new Set(q.selection.map(r=>r.id))]
    release={id:uid(),title:field(q.title,70,true),url:link(q.url)||project.url,ids,time,by:name,note}
    if(q.file){
      release.file=await attachment(fileCtx,q.file)
      release.fileVersion=uid()
    }
    for(const k of ids){
      const t=items.find(r=>r.id===k)
      if(!t||revision(t)!==q.selection.find(r=>r.id===k).rev||!(release.file?['ready','issue','doing','blocked','pending']:['ready']).includes(state(t).status))conflict()
      if(developer&&t.assignment?.id!==id)forbid()
      t.events.push(event('release','retest',state(t).version+1,[],{release:release.id,url:release.url,title:release.title}))
    }
    releases.push(release)
  }else{
    const op=q.op
    const creating=op==='create'
    if(creating){
      if(!team&&!client)forbid()
      board.lastCreated=Math.max(board.lastCreated||0,...items.map(t=>/^A\d+$/.test(t.id)?Number(t.id.slice(1)):0))+1
      item={id:'A'+String(board.lastCreated).padStart(2,'0'),
        title:field(q.title,70,true),group:'main',section:client?'现场反馈':'新增验收项',steps:note,events:[]}
      items.push(item)
    }else if(!item||q.rev!==revision(item))conflict()
    const {status,version}=state(item)
    let next=status
    const canFix=team||developer&&(!item.assignment||item.assignment.id===id)
    const firstFeedback=status==='pending'&&(!!item.page||!!item.assignment)
    if(creating)next=client?'issue':'pending'
    else if(op==='comment')next=status
    else if(client&&op==='issue')next='issue'
    else if(client&&op==='pass')next='passed'
    else if(canFix&&(firstFeedback||['issue','doing','blocked'].includes(status))&&op==='ready')next='ready'
    else if(canFix&&(firstFeedback||['issue','ready','blocked'].includes(status))&&op==='start')next='doing'
    else if(canFix&&(firstFeedback||['issue','doing','ready','blocked'].includes(status))&&op==='send')next='retest'
    else if(team&&status==='passed'&&op==='reopen')next='pending'
    else forbid()
    const imgs=q.pics??[]
    if(!note&&!imgs.length&&!['pass','start','create'].includes(op))fail('请填写说明或附上截图')
    const extra=op==='send'?{url:link(q.url)||project.url}:op==='comment'?{notifiable:true}:{}
    Object.assign(extra,address({q,people,item,id,time,fail}))
    if(q.replyTo!==undefined){
      if(op!=='comment'||!Number.isSafeInteger(q.replyTo)||q.replyTo<0)fail('引用目标无效')
      let parent=item.events[q.replyTo]
      if(!parent||parent.deletedAt)fail('原记录已删除，请刷新后重新选择。',409)
      while(parent.replyTo!==undefined)parent=item.events[parent.replyTo]
      if(parent.resolvedAt)fail('此讨论已解决，请先重新打开。',409)
      extra.replyTo=q.replyTo
    }
    if(op==='issue'||(creating&&client)){
      if(q.priority!==undefined&&!['normal','high','urgent'].includes(q.priority))fail('无效优先级')
      extra.priority=q.priority||'normal'
    }
    const pics=await upload(db,pid,imgs)
    item.events.push(event(op,next,version+Number(['send','reopen'].includes(op)),pics,extra))
  }
  if(!['comment','pass'].includes(q.op))board.confirmed=false
  board.revision++
  await save(db,key,old,board)
  return json({item:item?.id,release:release?.id})
}
const revision=t=>t.events.length+(t.changes||0)
async function upload(db,pid,imgs,available=5){
  if(!Array.isArray(imgs)||imgs.length>available||imgs.some(p=>!valid(p,3900000)||!p.startsWith('/9j/')))fail('每条记录最多 5 张有效截图')
  const bytes=imgs.map(s=>Buffer.from(s,'base64'))
  if(bytes.some(b=>b.length<100||b.at(-2)!==255||b.at(-1)!==217))fail('截图格式不正确')
  return Promise.all(bytes.map(async b=>{
    const k=uid()
    await db.set('pictures/'+pid+'/'+k,b)
    return k
  }))
}
async function changeRecord({db,pid,board,item,q,note,id,time,fileCtx,people}){
  const e=Number.isSafeInteger(q.index)&&item.events[q.index]
  const deleting=q.op==='deleteEvent'
  const moderate=deleting&&id==='admin'
  if(!e||e.moderatedAt||(!moderate&&(e.actor!==id||e.deletedAt||e.action==='assign')))forbid()
  function remove(row){
    row.deletedAt??=time
    row.note=''
    row.pics=[]
    delete row.mentions
    delete row.nudge
    delete row.priority
    delete row.url
    delete row.resolvedAt
    delete row.resolvedBy
    if(moderate)row.moderatedAt=time
  }
  const before=e.pics
  if(e.action==='release'){
    const release=board.releases.find(r=>r.id===e.release)
    if(!release)conflict()
    if(deleting||q.removeFile===true){delete release.file;delete release.fileVersion}
    else if(q.file){release.file=await attachment(fileCtx,q.file);release.fileVersion=uid()}
    if(!deleting&&!note&&!release.file)fail('请填写版本说明或上传文件，也可以选择删除')
    release.note=deleting?'':note
    for(const t of board.items){
      const copy=t.events.find(x=>x.release===e.release)
      if(!copy)continue
      copy.note=release.note
      if(deleting)remove(copy)
      else copy.editedAt=time
      t.changes=(t.changes||0)+1
    }
    return []
  }
  if(deleting){
    const alreadyDeleted=!!e.deletedAt
    remove(e)
    if(alreadyDeleted){item.changes=(item.changes||0)+1;return before}
    const following=item.events.slice(q.index+1)
    if(e.action==='create'){
      // Never recycle an ID covered by an existing share, even after removing an item.
      board.lastCreated=Math.max(board.lastCreated||0,Number(item.id.slice(1))||0)
      if(following.every(x=>x.deletedAt&&(x.action==='comment'||x.withdrawn))&&!board.releases.some(r=>r.ids.includes(item.id))){
        board.items.splice(board.items.indexOf(item),1)
      }else{
        item.title='原提交内容已删除'
        item.steps=''
      }
    }else if(['issue','block'].includes(e.action)&&following.every(x=>x.action==='comment'||x.withdrawn)){
      const previous=state({events:item.events.slice(0,q.index)})
      e.withdrawn=true
      for(const x of [e,...following])Object.assign(x,previous)
    }
  }else{
    Object.assign(e,address({q,people,item,id,time,fail,original:e}))
    const keep=q.keep??before
    if(!Array.isArray(keep)||new Set(keep).size!==keep.length||keep.some(k=>!before.includes(k)))fail('仅可保留本条记录已有的截图')
    if(e.action==='create')item.title=field(q.title??item.title,70,true)
    if(e.action==='send'&&q.url!==undefined)e.url=link(q.url)
    if(e.priority&&q.priority!==undefined){
      if(!['normal','high','urgent'].includes(q.priority))fail('无效优先级')
      e.priority=q.priority
    }
    const added=await upload(db,pid,q.pics??[],5-keep.length)
    e.pics=[...keep,...added]
    if(!note&&!e.pics.length&&!['create','pass','start'].includes(e.action))fail('请保留文字或截图，或选择删除记录')
    e.note=note
    e.editedAt=time
    if(e.action==='create')item.steps=note
  }
  item.changes=(item.changes||0)+1
  return before.filter(k=>!e.pics.includes(k))
}
