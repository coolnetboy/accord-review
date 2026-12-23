import React,{useState,useRef,useEffect} from 'react'
import {createRoot} from 'react-dom/client'
import {motion,MotionConfig,animate} from 'motion/react'
import {X,ChevronRight,ArrowRight,ArrowUpRight,Building2,Plus,ShieldCheck,Users,UserRound,Settings2,FolderKanban,History,Link2,KeyRound,LogOut,Check,Inbox,BriefcaseBusiness,Copy,ArrowLeft,ChevronDown,Search,Shield,MessageCircle,Mail,RefreshCw} from 'lucide-react'

const reduced=()=>document.documentElement.dataset.motion==='off'||matchMedia('(prefers-reduced-motion: reduce)').matches
const ease=[.22,1,.36,1]
export function appear(el,type='page'){
  if(!el||reduced())return
  if(type==='press')return animate(el,{scale:[.968,1]},{duration:.21,ease})
  if(type==='success')return animate(el,{opacity:[0,1],scale:[.94,1.02,1],y:[6,0,0]},{duration:.28,ease})
  if(type==='check')return animate(el,{scale:[.76,1.15,1]},{duration:.33,ease})
  return animate(el,{opacity:[.28,1],y:[type==='reply'?10:5,0]},{duration:.25,ease})
}
const stamp=t=>new Date(t).toLocaleString('zh-CN',{hour12:false,month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'})
const titles={admin:'平台管理员',manager:'工作区管理员',member:'成员'}
const levels={none:'无权限',viewer:'只读',client:'甲方验收',developer:'开发人员',team:'交付方'}
const letters=value=>[...value.trim()][0]?.toUpperCase()
function Action({children,icon:Icon,primary=false,quiet=false,warn=false,...props}){
  return <motion.button type="button" whileTap={{scale:.97}} className={primary?'primary':warn?'danger-text':quiet?'bare':'hub-action'} {...props}>{Icon&&<Icon/>}{children}</motion.button>
}
function Panel({id,children}){
  return <motion.div className="hub-panel" key={id} initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{duration:.24,ease}}>{children}</motion.div>
}
function Nav({entries,tab,onTab}){
  return <nav className="hub-tabs">{entries.map(([key,label,Icon])=><button type="button" key={key} aria-current={key===tab} onClick={()=>onTab(key)}><Icon/>{label}{key===tab&&<motion.span layoutId="selectedHubTab" transition={{duration:.23,ease}}/>}</button>)}</nav>
}
const Field=({title,...options})=><label>{title}<input {...options}/></label>
const formData=e=>{e.preventDefault();e.stopPropagation();return Object.fromEntries(new FormData(e.currentTarget))}
function Row({title,caption,icon:Icon,children}){
  return <div className="hub-row">{Icon&&<span className="hub-icon"><Icon/></span>}<div className="grow"><b>{title}</b>{caption&&<small>{caption}</small>}</div>{children}</div>
}
function Level({name='role',value='viewer',required=false}){
  return <select name={name} aria-label="项目权限" defaultValue={value}>{Object.entries(levels).filter(([k])=>!required||k!=='none').map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
}

function Profile({data,api,submit}){
  const [tab,set]=useState('account')
  const me=data.profile,spaces=data.tenants
  const [target,setTarget]=useState(data.project?.tenantId||'')
  const groups=spaces.filter(t=>t.active)
  const tenant=groups.find(t=>t.id===target)||groups[0]
  const activity=Array.from(data.board?.items||[]).flatMap(t=>t.events.filter(e=>!e.deletedAt&&(e.actor===data.actor||t.events[e.replyTo]?.actor===data.actor)).map(e=>({t,e}))).sort((a,b)=>b.e.time-a.e.time).slice(0,25)
  return <>
    <aside className="hub-side">
      <div className="hub-user"><span>{letters(data.name)}</span><b>{data.name}</b><small>{data.account}</small></div>
      <Nav entries={[['account','个人资料',UserRound],['access','工作区与项目',Building2],['recent','协作动态',MessageCircle],['security','安全与偏好',ShieldCheck]]} tab={tab} onTab={set}/>
      <Action icon={LogOut} quiet onClick={api.logout}>退出登录</Action>
    </aside>
    <Panel id={tab}>
      {tab==='account'&&<form className="stack" onSubmit={e=>submit({op:'profile',...me,...formData(e)},'资料已保存')}>
        <h2>个人资料</h2>
        <label>登录账号<input readOnly value={data.account}/></label>
        <Field title="显示名称" name="display" required maxLength={40} defaultValue={data.name}/>
        <Field title="联系邮箱" name="contact" type="email" maxLength={254} defaultValue={me.contact??(data.account.includes('@')?data.account:'')}/>
        <div className="hub-split"><Field title="公司或团队" name="company" maxLength={80} defaultValue={me.company||''}/><Field title="职务" name="position" maxLength={50} defaultValue={me.position||''}/></div>
        <small>新提交的记录会显示更新后的名称。修改联系邮箱不会改变登录账号。</small>
        <div className="hub-actions"><Action type="submit" primary>保存资料</Action></div>
      </form>}
      {tab==='access'&&<>
        <h2>工作区与项目</h2>
        {tenant?<><select aria-label="选择工作区" value={tenant.id} onChange={e=>setTarget(e.target.value)}>{groups.map(t=><option key={t.id} value={t.id}>{t.title} · {titles[t.role]}</option>)}</select>
        {data.projects.filter(p=>p.tenantId===tenant.id).map(p=><Row key={p.id} icon={FolderKanban} title={p.title} caption={levels[p.role]||'平台管理员'}><Action onClick={()=>api.project(p.id)} icon={ArrowUpRight}>{p.id===data.project?.id?'当前项目':'进入'}</Action></Row>)}
        {!data.projects.some(p=>p.tenantId===tenant.id)&&<p className="hub-empty">当前工作区尚未分配项目。</p>}</>:<p>暂无工作区，请等待管理员授权。</p>}
      </>}
      {tab==='recent'&&<>
        <h2>协作动态</h2><small>当前项目 · 最近 25 条我的提交和收到的回复</small>
        {activity.map(({t,e},i)=><Row key={i} icon={MessageCircle} title={t.id+' · '+t.title} caption={stamp(e.time)+'　'+e.by+' · '+(e.note||api.labels[e.action]).slice(0,70)}><Action quiet onClick={()=>api.project(data.project.id,t.id)} icon={ArrowRight}>查看</Action></Row>)}
        {!activity.length&&<p className="hub-empty">还没有协作记录</p>}
      </>}
      {tab==='security'&&<>
        <h2>安全与偏好</h2>
        <Row title="登录密码" caption="改密后其他设备需要重新登录" icon={KeyRound}><Action onClick={api.password} data-center="password">修改密码</Action></Row>
        <form className="stack" onSubmit={e=>{const f=formData(e);submit({op:'profile',display:data.name,...me,motion:!!f.motion,notify:!!f.notify},'偏好已保存')}}>
          <label className="hub-check"><input type="checkbox" name="motion" defaultChecked={me.motion!==false}/>开启动效，跟随系统的减少动态效果设置</label>
          <label className="hub-check"><input type="checkbox" name="notify" defaultChecked={me.notify!==false}/>在页面内提醒新回复和项目更新</label>
          <div className="hub-actions"><Action primary type="submit">保存偏好</Action></div>
        </form>
      </>}
    </Panel>
  </>
}
function TenantForm({t,admin,save,create,cancel}){
  return <form className="stack" onSubmit={e=>{const f=formData(e);save({op:create?'tenantCreate':'tenantEdit',...f,allowShares:!!f.allowShares},create?'工作区已创建':'设置已更新')}}>
    <h2>{create?'新建工作区':'工作区设置'}</h2>
    <Field name="title" title="工作区名称" placeholder="例如 示例公司" defaultValue={t?.title||''} maxLength={60} required/>
    <label>备注<textarea name="description" rows={2} maxLength={150} defaultValue={t?.description||''} placeholder="业务范围或对接说明"/></label>
    {admin&&<><label className="hub-check"><input name="allowShares" type="checkbox" defaultChecked={t?.allowShares!==false}/>允许成员生成只读分享链接</label><small>关闭后，现有的访客链接将全部撤销。</small></>}
    <div className="hub-actions">{create&&<Action onClick={cancel}>取消</Action>}<Action primary type="submit">{create?'创建工作区':'保存设置'}</Action></div>
  </form>
}
function Invitations({t,save}){
  const [copied,set]=useState(false)
  const active=t.invite?.until>Date.now()
  const url=active?location.origin+location.pathname+'?invite='+t.invite.code:''
  return <>
    <h3>邀请新用户注册</h3>
    <p className="hub-explain">邀请链接 3 天有效。注册后需审核才可进入项目。请先核对申请人身份，邮箱由用户自行填写。</p>
    {active&&<><input readOnly aria-label="工作区邀请链接" value={url} onFocus={e=>e.target.select()}/><small>有效期至 {stamp(t.invite.until)}</small></>}
    <div className="hub-actions">
      {active&&<Action quiet warn onClick={()=>save({op:'tenantInvite',enabled:false},'邀请已撤销')}>撤销</Action>}
      <Action primary={!active} icon={active?RefreshCw:Link2} onClick={()=>{
        if(!active||confirm('旧邀请链接将失效，是否继续？'))save({op:'tenantInvite',enabled:true},'新邀请已生成',()=>set(false))
      }}>{active?'重新生成':'生成注册邀请'}</Action>
      {active&&<Action primary icon={copied?Check:Copy} onClick={async()=>{try{await navigator.clipboard.writeText(url);set(true)}catch{prompt('请复制注册邀请',url)}}}>{copied?'已复制':'复制邀请'}</Action>}
    </div>
    <h3>待审核 · {t.requests.length}</h3>
    {t.requests.map(r=><form className="hub-request stack" key={r.id} onSubmit={e=>save({op:'tenantReview',uid:r.id,approve:true,...formData(e)},'已批准并分配项目')}>
      <b>{r.name}　{r.account}</b><small>{r.organization}</small>
      <div className="hub-split"><select aria-label="授权项目" name="projectId" required defaultValue=""><option value="">选择项目</option>{t.projects.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</select><Level required/></div>
      <div className="hub-actions"><Action warn onClick={()=>{if(confirm('确认拒绝该申请？'))save({op:'tenantReview',uid:r.id,approve:false},'申请已拒绝')}}>拒绝</Action>
      <Action type="submit" primary>批准并授权</Action></div></form>)}
  </>
}

const statusNames={active:'已启用',invited:'待接受',accepted:'待改密',revoked:'已撤销',expired:'已过期',disabled:'已停用',rejected:'未通过'}
const rights=(role,share=true)=>({
  viewer:'查看清单、讨论与截图，下载附件，导出报告',
  developer:'查看与导出、参与讨论、认领任务、提交修复、发起复验、批量提交本人任务',
  client:'查看与导出、参与讨论、新增反馈、要求修改、验收通过、确认整体验收'+(share?'、只读分享':''),
  team:'查看与导出、参与讨论、新增验收项、分配任务、提交修复、发布复验、重开验收'+(share?'、只读分享':''),
  none:'无法查看项目内容'
})[role]
const flatten=spaces=>spaces.flatMap(t=>t.projects.map(p=>({...p,space:t})))
const allGroups=spaces=>spaces.flatMap(t=>t.groups.map(g=>({...g,space:t})))
const scopes=(u,spaces)=>flatten(spaces).flatMap(p=>{
  const role=p.space.members.find(m=>m.id===u.id)?.access[p.id]
  return role&&role!=='none'?[{...p,role}]:[]
})
function State({value}){
  return <span className={'hub-status '+(value==='active'?'':value==='invited'||value==='accepted'?'waiting-invite':'paused')}>{statusNames[value]}</span>
}
function SearchBox({value,onChange,hint}){
  return <div className="hub-search"><Search/><input type="search" aria-label={hint} placeholder={hint} value={value} onChange={e=>onChange(e.target.value)}/></div>
}
function CopyValue({title,value}){
  const [copied,set]=useState(false)
  return <div><label>{title}<div className="flex"><input readOnly aria-label={title} value={value} onFocus={e=>e.target.select()}/>
    <Action icon={copied?Check:Copy} onClick={async()=>{try{await navigator.clipboard.writeText(value);set(true)}catch{prompt('请手动复制',value)}}}>{copied?'已复制':'复制'}</Action>
  </div></label></div>
}
function Ticket({ticket,back}){
  return <div className="stack invite-ticket">
    <div className="person-title"><span><Check/></span><div><h2>邀请已生成</h2><small>请将邀请链接和初始密码分别发给对方</small></div></div>
    <CopyValue title="登录账号" value={ticket.account}/>
    <CopyValue title="专属邀请链接" value={location.origin+location.pathname+'#activate='+ticket.code}/>
    <CopyValue title="初始密码" value={ticket.password}/>
    <p className="hub-explain">邀请有效至 {stamp(ticket.until)}，只能接受一次。系统不会自动发送邮件。初始密码只在此处显示，关闭后可在用户详情重新生成。用户接受邀请并设置新密码后，项目权限生效。</p>
    <div className="hub-actions"><Action primary onClick={()=>back(ticket.uid)}>完成并查看用户</Action></div>
  </div>
}
function Provision({spaces,submit,onTicket,cancel,focus}){
  const active=spaces.filter(t=>t.active),groups=allGroups(active)
  const projects=flatten(active).sort((a,b)=>Number(b.id===focus)-Number(a.id===focus))
  const [form,set]=useState({}),[group,choose]=useState('')
  const grants=projects.filter(p=>form[p.id]&&form[p.id]!=='none').map(p=>({pid:p.id,role:form[p.id]}))
  return <form className="stack" id="provision" onSubmit={e=>{
    submit({op:'provision',...formData(e),group,tenantId:groups.find(g=>g.id===group)?.space.id,grants},'用户已创建',onTicket)
  }}>
    <h2>创建用户</h2>
    <div className="hub-split"><Field title="姓名" name="display" placeholder="用户的显示名称" required maxLength={40}/>
      <Field title="登录账号" name="account" placeholder="邮箱或账号" required maxLength={254} autoComplete="off"/></div>
    <label>用户组（选填）<select value={group} onChange={e=>choose(e.target.value)} aria-label="新用户组别"><option value="">暂不分组</option>
      {groups.map(g=><option value={g.id} key={g.id}>{g.title} · {g.space.title}</option>)}</select></label>
    <h3>分配项目权限　<small>已选 {grants.length} 个项目</small></h3>
    {!projects.length&&<p className="hub-explain">请先在项目管理中新建一个项目。</p>}
    <div className="grant-table">{projects.map(p=><Row title={p.title} caption={p.space.title} key={p.id}>
      <RoleMenu label={p.title+' 的权限'} value={form[p.id]||'none'} change={role=>set({...form,[p.id]:role})}/>
    </Row>)}</div>
    <small>至少选择一个项目。系统会自动生成一份初始密码和 3 天有效的专属邀请链接。</small>
    <div className="hub-actions"><Action onClick={cancel}>取消</Action><Action primary disabled={!grants.length} type="submit">创建并生成邀请</Action></div>
  </form>
}
function RoleMenu({label,value,change,disabled=false}){
  return <select className="hub-mini" aria-label={label} value={value} disabled={disabled} onChange={e=>change(e.target.value)}>
    {Object.entries(levels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
}
function grantChange(submit,t,p,uid,role){
  if(role==='none'&&!confirm('撤销该成员对「'+p.title+'」的访问并撤销其在本项目的分享？'))return
  submit({op:'tenantGrant',tenantId:t.id,projectId:p.id,uid,role},'项目权限已更新')
}
function Person({u,spaces,admin,submit,onTicket,back}){
  const [section,set]=useState('scope'),[adding,add]=useState(false),[resetting,reset]=useState(false),[deleting,remove]=useState(false)
  const owned=scopes(u,spaces)
  const member=t=>t.members.find(m=>m.id===u.id)
  const groups=allGroups(spaces).filter(g=>g.ids.includes(u.id))
  const available=flatten(spaces).filter(p=>p.space.active&&!owned.some(x=>x.id===p.id)&&(admin||member(p.space)?.role==='member'))
  const pending=['invited','accepted','expired','revoked'].includes(u.phase)
  const me=u.name+' · '+u.account
  if(deleting)return <form id="deleteUser" className="stack" onSubmit={e=>{e.preventDefault();submit({op:'deleteUser',uid:u.id,account:u.account},'账号已删除',back)}}>
    <h2>永久删除账号</h2><div className="account-warning"><b>{me}</b><p>涉及 {u.projectCount} 个项目、{u.linkCount} 个有效分享链接。</p></div>
    <p>将结束登录、移除全部授权及用户组关联、撤销分享，释放负责的任务。历史记录与验收结论保留。此操作无法恢复。</p>
    <div className="hub-actions"><Action onClick={()=>remove(false)}>取消</Action><button type="submit" className="danger-button">确认永久删除</button></div></form>
  return <>
    <Action quiet icon={ArrowLeft} onClick={back}>返回用户列表</Action>
    <div className="person-title"><span>{letters(u.name)}</span><div className="grow"><h2>{u.name}</h2><small>{u.account}</small></div><State value={u.phase}/></div>
    <div className="person-meta">
      <div><small>用户组</small><b>{groups.map(g=>g.title).join('、')||'未分组'}</b></div>
      <div><small>已分配项目</small><b>{owned.length} 个</b></div>
      <div><small>工作区</small><b>{spaces.filter(member).length} 个</b></div>
    </div>
    {(u.company||u.position||u.contact)&&<small>{[u.company,u.position,u.contact].filter(Boolean).join('　·　')}</small>}
    {admin&&pending&&<div className="hub-explain stack">
      <p>{u.phase==='accepted'?'用户已接受邀请，尚未设置新密码。':u.phase==='invited'?'等待接受邀请。':'邀请已失效。'}{u.until>Date.now()?' 有效至 '+stamp(u.until)+'。':''} 设置新密码后才能访问项目。</p>
      <div className="hub-actions">
        {['accepted','invited'].includes(u.phase)&&<Action warn onClick={()=>{if(confirm('立即撤销邀请和初始密码？'))submit({op:'revokeInvitation',uid:u.id},'已撤销邀请')}}>撤销邀请</Action>}
        <Action primary icon={RefreshCw} onClick={()=>{if(confirm('原邀请和初始密码会失效，确认生成新的邀请？'))submit({op:'reissue',uid:u.id},'邀请已更新',onTicket)}}>重新生成邀请</Action>
      </div></div>}
    <Nav entries={[['scope','项目权限',ShieldCheck],['groups','组别与工作区',Users],...(admin?[['account','账号管理',Settings2]]:[])]} tab={section} onTab={set}/>
    {section==='scope'&&<>
      <div className="spread"><b>授权范围</b>{!!available.length&&<Action icon={Plus} onClick={()=>add(!adding)}>{adding?'取消':'添加项目'}</Action>}</div>
      {adding&&!!available.length&&<form className="hub-add" onSubmit={e=>{
        const f=formData(e),p=available.find(p=>p.id===f.projectId)
        submit({op:admin?'accessRole':'tenantGrant',uid:u.id,tenantId:p.space.id,...f},'已授权',()=>add(false))
      }}>
        <select aria-label="新增授权项目" name="projectId">{available.map(p=><option key={p.id} value={p.id}>{p.title} · {p.space.title}</option>)}</select>
        <Level required/><Action type="submit" primary>确认授权</Action>
      </form>}
      {!owned.length&&<p className="hub-empty">尚未分配项目</p>}
      {owned.map(p=><div className="scope-card" key={p.id}>
        <div className="spread"><div className="grow"><b>{p.title}</b><small>{p.space.title} · {!p.space.active?'工作区已停用':u.phase==='active'?'权限生效中':'当前不可访问'}</small></div>
        <RoleMenu label={p.title+' 的权限'} value={p.role} disabled={!p.space.active||!admin&&member(p.space)?.role==='manager'} change={r=>grantChange(submit,p.space,p,u.id,r)}/></div>
        <p>{rights(p.role,p.space.allowShares)}</p>
      </div>)}
    </>}
    {section==='groups'&&<>
      <small>工作区管理员管理本工作区的成员和项目，验收权限按项目单独设置。</small>
      {spaces.filter(t=>member(t)||admin&&u.phase!=='rejected').map(t=>{
        const m=member(t),canEdit=t.active&&(admin||m?.role==='member')
        const change=role=>{if(confirm(role==='remove'?'移出工作区会同时清除该用户在此处的所有分组、项目权限和分享，是否继续？':'确认将该用户设为'+titles[role]+'？'))submit({op:'tenantMember',tenantId:t.id,uid:u.id,role},'工作区成员已更新')}
        return <div key={t.id} className="scope-card"><div className="spread"><b>{t.title}</b>
          {m?<select className="hub-mini" aria-label={t.title+' 身份'} disabled={!canEdit||!admin} value={m.role} onChange={e=>change(e.target.value)}><option value="member">成员</option><option value="manager">工作区管理员</option></select>:<Action disabled={!canEdit} onClick={()=>change('member')}>加入工作区</Action>}</div>
          {m&&<><div className="group-options">{t.groups.map(g=><label className="hub-check" key={g.id}><input type="checkbox" disabled={!canEdit} checked={g.ids.includes(u.id)} onChange={e=>submit({op:'groupMember',tenantId:t.id,group:g.id,uid:u.id,add:e.target.checked},'用户组已更新')}/>{g.title}</label>)}</div>
          {canEdit&&<Action quiet warn onClick={()=>change('remove')}>移出工作区</Action>}</>}
        </div>
      })}
    </>}
    {admin&&section==='account'&&<>
      <p className="hub-explain">账号设置影响此用户参与的所有工作区。{u.created?' 账号创建于 '+stamp(u.created)+'。':''}{u.activated?' 已于 '+stamp(u.activated)+' 激活。':''}</p>
      <div className="hub-actions">
        {u.phase==='active'&&<Action onClick={()=>reset(!resetting)}>重置密码</Action>}
        <Action onClick={()=>{if(confirm(u.active?'停用将结束登录并撤销所有分享和未完成邀请，确认继续？':'确认启用账号？'))submit({op:'toggle',uid:u.id},'账号状态已更新',()=>reset(false))}}>{u.active?'停用账号':'启用账号'}</Action>
        <Action warn onClick={()=>remove(true)}>删除账号</Action>
      </div>
      {resetting&&<form className="stack" onSubmit={e=>submit({op:'reset',uid:u.id,...formData(e)},'密码已重置',()=>reset(false))}>
        <Field title="新密码" name="pw" type="password" required minLength={6} maxLength={128} autoComplete="new-password"/><Action type="submit" primary>重置并结束旧会话</Action></form>}
    </>}
  </>
}

function Groups({spaces,people,admin,submit,selectUser}){
  const [id,pick]=useState(''),[mode,set]=useState(''),[project,choose]=useState(''),[role,grant]=useState('viewer')
  const groups=allGroups(spaces),g=groups.find(g=>g.id===id),t=g?.space
  const members=g?people.filter(u=>g.ids.includes(u.id)):[]
  const eligible=members.filter(u=>u.active&&(admin||t.members.find(m=>m.id===u.id)?.role==='member'))
  const outsiders=g?people.filter(u=>u.active&&u.phase!=='rejected'&&!g.ids.includes(u.id)&&(admin||t.members.some(m=>m.id===u.id&&m.role==='member'))):[]
  const save=(body,msg,done)=>submit({tenantId:t?.id,group:id,...body},msg,done)
  const navigate=key=>{pick(key);set('');choose('');grant('viewer')}
  const p=t?.projects.find(p=>p.id===project)||t?.projects[0]
  const prior=u=>t.members.find(m=>m.id===u.id)?.access[p.id]||'none'
  if(mode==='create'||mode==='rename')return <form className="stack" onSubmit={e=>{
    const f=formData(e)
    save({op:g?'groupRename':'groupCreate',...f},'已保存用户组',r=>navigate(g?id:r.id))
  }}>
    <h2>{g?'编辑用户组':'新建用户组'}</h2>
    {!g&&<label>所属工作区<select name="tenantId">{spaces.filter(t=>t.active).map(t=><option key={t.id} value={t.id}>{t.title}</option>)}</select></label>}
    <Field title="用户组名称" placeholder="例如 示例公司、笃问研发组" required name="title" maxLength={50} defaultValue={g?.title||''}/>
    <div className="hub-actions"><Action onClick={()=>set('')}>取消</Action><Action type="submit" primary>保存用户组</Action></div>
  </form>
  if(!g)return <>
    <div className="spread"><h2>用户组</h2><Action icon={Plus} primary disabled={!spaces.some(t=>t.active)} onClick={()=>set('create')}>新建用户组</Action></div>
    <p className="hub-explain">按公司或团队整理用户。每人可以加入多个组，加入或移出用户组不会改变项目权限。批量授权仅影响本次选中的成员。</p>
    {groups.map(g=><Row key={g.id} icon={Building2} title={g.title} caption={g.space.title+' · '+g.ids.length+' 人'}><Action onClick={()=>navigate(g.id)}>管理 <ChevronRight/></Action></Row>)}
    {!groups.length&&<p className="hub-empty">还没有用户组，先为合作公司创建一个组。</p>}
  </>
  return <>
    <Action quiet icon={ArrowLeft} onClick={()=>navigate('')}>返回用户组</Action>
    <div className="spread"><div><h2>{g.title}</h2><small>{t.title} · {members.length} 人</small></div>
      {t.active&&<div className="hub-actions"><Action quiet onClick={()=>set('rename')}>重命名</Action><Action warn onClick={()=>{if(confirm('只删除分组，所有账号及项目权限保留。确定删除？'))save({op:'groupDelete',title:g.title},'已删除用户组',()=>navigate(''))}}>删除组</Action></div>}</div>
    {t.active&&!!outsiders.length&&<form className="flex" onSubmit={e=>save({op:'groupMember',add:true,...formData(e)},'已加入用户组')}>
      <select name="uid" required aria-label="选择用户" defaultValue=""><option value="">选择用户</option>{outsiders.map(u=><option value={u.id} key={u.id}>{u.name} · {u.account}</option>)}</select>
      <Action primary icon={Plus} type="submit">加入组</Action></form>}
    <div className="spread"><b>组内成员</b>{t.active&&p&&!!eligible.length&&<Action onClick={()=>set(mode==='grant'?'':'grant')}>{mode==='grant'?'取消授权':'批量授权'}</Action>}</div>
    {mode==='grant'&&p?<form className="stack hub-request" onSubmit={e=>{
      e.preventDefault()
      const ids=new FormData(e.currentTarget).getAll('member')
      const selected=eligible.filter(u=>ids.includes(u.id)).map(u=>({id:u.id,previous:prior(u)}))
      if(!selected.length)return alert('请选择成员')
      if(confirm('将 '+selected.length+' 人在「'+p.title+'」的角色统一改为「'+levels[role]+'」？这会覆盖个人设置，撤销权限会使相应分享失效。'))
        save({op:'groupGrant',projectId:p.id,role,selected},'批量授权已完成',()=>set(''))
    }}>
      <div className="hub-split"><label>授权项目<select value={p.id} onChange={e=>choose(e.target.value)}>{t.projects.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</select></label>
      <label>新角色<RoleMenu label="新角色" value={role} change={grant}/></label></div>
      <small>勾选要调整的成员，当前角色标注在姓名后。{!admin?'工作区管理员的权限由平台管理员维护。':''}</small>
      <label className="hub-check"><input type="checkbox" onChange={e=>e.target.form.querySelectorAll('[name=member]').forEach(el=>el.checked=e.target.checked)}/>全选可授权成员</label>
      {eligible.map(u=><label key={u.id} className="hub-check"><input type="checkbox" name="member" value={u.id}/>{u.name} · {u.account}　{levels[prior(u)]}</label>)}
      <Action primary type="submit">确认批量设置</Action>
    </form>:members.map(u=><Row key={u.id} title={u.name} caption={u.account}><Action onClick={()=>selectUser(u.id)}>详情</Action>
      {t.active&&eligible.includes(u)&&<Action quiet warn onClick={()=>save({op:'groupMember',uid:u.id,add:false},'已移出组，项目权限保持不变')}>移出组</Action>}</Row>)}
    {!members.length&&<p className="hub-empty">暂无成员</p>}
  </>
}
function People({details,data,api,submit}){
  const spaces=details.tenants,admin=data.admin
  const people=admin?details.accounts:[...new Map(spaces.flatMap(t=>t.members.map(m=>[m.id,m]))).values()]
  const [view,set]=useState('people'),[uid,select]=useState(''),[search,find]=useState(''),[filter,choose]=useState(''),[ticket,show]=useState(null)
  const [status,setStatus]=useState(''),[tenant,setTenant]=useState('')
  const groups=allGroups(spaces)
  const person=people.find(u=>u.id===uid)
  const go=(v,id='')=>{show(null);set(v);select(id)}
  const rows=people.map(u=>({...u,groups:groups.filter(g=>g.ids.includes(u.id)),grants:scopes(u,spaces)})).filter(u=>
    (!tenant||spaces.find(t=>t.id===tenant)?.members.some(m=>m.id===u.id))&&(!status||u.phase===status)&&
    (!filter||(filter==='none'?!u.groups.length:u.groups.some(g=>g.id===filter)))&&
    [u.name,u.account,u.company,...u.groups.map(g=>g.title),...u.grants.map(p=>p.title)].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
  return <>
    <aside className="hub-side people-side">
      {admin&&<Action primary icon={Plus} onClick={()=>go('new')}>创建用户</Action>}
      <Nav entries={[['people','用户列表',Users],['groups','用户组',Building2],['invites','注册与审核',Mail],['settings','工作区设置',Settings2]]} tab={view} onTab={go}/>
      <div className="hub-side-note">按公司或团队分组<br/>按项目授予具体权限</div>
    </aside>
    <Panel id={ticket?'ticket':view+uid}>
      {ticket?<Ticket ticket={ticket} back={id=>go('people',id)}/>:view==='new'?<Provision {...{spaces,submit}} focus={data.project?.id} onTicket={show} cancel={()=>go('people')}/>:
        view==='groups'?<Groups {...{spaces,people,admin,submit}} selectUser={id=>go('people',id)}/>:
        view==='settings'||view==='invites'?<Spaces key={view} {...{spaces,admin,data,api,submit}} invitations={view==='invites'}/>:
        person?<Person u={person} {...{spaces,admin,submit}} onTicket={show} back={()=>go('people')}/>:
        <>
          <div className="spread"><h2>用户列表 <small>{people.length} 人</small></h2>{admin&&<Action icon={Inbox} onClick={api.inbox}>注册申请 · {data.requests.length}</Action>}</div>
          <SearchBox hint="搜索姓名、账号、公司或项目" value={search} onChange={find}/>
          <div className="user-filters">
            <select aria-label="按工作区筛选" value={tenant} onChange={e=>setTenant(e.target.value)}><option value="">全部工作区</option>{spaces.map(t=><option value={t.id} key={t.id}>{t.title}</option>)}</select>
            <select aria-label="按用户组筛选" value={filter} onChange={e=>choose(e.target.value)}><option value="">全部用户组</option><option value="none">未分组</option>{groups.map(g=><option key={g.id} value={g.id}>{g.title} · {g.space.title}</option>)}</select>
            <select aria-label="按状态筛选" value={status} onChange={e=>setStatus(e.target.value)}><option value="">全部状态</option>{Object.entries(statusNames).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
          </div>
          <div className="people-grid">
            <div className="directory-line list-head"><span>姓名 / 账号</span><span>用户组</span><span>项目</span><span>状态</span><span/></div>
            {rows.map(u=><button type="button" className="directory-line" key={u.id} onClick={()=>select(u.id)}>
              <span className="who"><i>{letters(u.name)}</i><span><b>{u.name}</b><small>{u.account}</small></span></span>
              <span>{u.groups.map(g=>g.title).join('、')||'未分组'}</span><span>{u.grants.length} 个</span><State value={u.phase}/><span className="inspect">详情 <ChevronRight/></span>
            </button>)}
          </div>
          {!rows.length&&<p className="hub-empty">暂无符合条件的用户</p>}
        </>}
    </Panel>
  </>
}


function Spaces({spaces,admin,data,api,submit,invitations}){
  const [id,select]=useState(data.project?.tenantId),[tab,set]=useState('settings'),[create,start]=useState(false)
  const t=spaces.find(t=>t.id===id)||spaces[0]
  const save=(body,success,done)=>submit({tenantId:t?.id,...body},success,result=>{
    if(body.op==='tenantCreate'){select(result.tenantId);start(false);set('settings')}
    if(body.op==='tenantDelete'){select('');set('settings')}
    done?.(result)
  })
  const state=active=>{
    if(confirm(active?'恢复工作区及原有项目授权？':'工作区内的项目将暂停访问，注册邀请和访客链接失效。确认停用？'))save({op:'tenantStatus',active},active?'工作区已恢复':'工作区已停用')
  }
  if(create)return <TenantForm create admin={admin} save={save} cancel={()=>start(false)}/>
  return <>
    <div className="spread"><h2>{invitations?'注册与审核':'工作区设置'}</h2>{admin&&(invitations?<Action icon={Inbox} onClick={api.inbox}>注册申请 · {data.requests.length}</Action>:<Action primary icon={Plus} onClick={()=>start(true)}>新建工作区</Action>)}</div>
    <small>{invitations?'以下链接供多人自行注册，仍需审批。要为个人预先分配账号，请由平台管理员使用「创建用户」。':'工作区划定项目和成员的管理范围。按公司整理成员请使用「用户组」。'}</small>
    <select aria-label="选择工作区" value={t?.id} onChange={e=>{select(e.target.value);set('settings')}}>{spaces.map(s=><option key={s.id} value={s.id}>{s.title} · {s.active?s.projects.length+' 项目，'+s.members.length+' 成员':'已停用'}</option>)}</select>
    {t&&<React.Fragment key={t.id}>
      {!t.active?<p className="hub-explain">该工作区已停用，恢复后原有成员与授权将生效，已撤销的访客链接不会恢复。</p>:invitations?<Invitations {...{t,save}}/>:<>
        <Nav entries={[['settings','基本信息',Settings2],['shares','有效分享',Link2],['log','管理日志',History]]} tab={tab} onTab={set}/>
        {tab==='settings'&&<TenantForm {...{t,admin,save}}/>}
        {tab==='shares'&&<>{t.shares.map(s=><Row key={s.id} icon={Link2} title={t.projects.find(p=>p.id===s.pid)?.title+' · '+s.name} caption={s.by+' · '+stamp(s.until)+' 到期'}>
          <Action warn onClick={()=>{if(confirm('立即撤销此分享？'))save({op:'tenantRevoke',shareId:s.id},'链接已撤销')}}>撤销</Action></Row>)}
          {!t.shares.length&&<p className="hub-empty">没有有效分享</p>}</>}
        {tab==='log'&&<><small>最近 60 条管理操作</small>{t.log.map((r,i)=><Row key={i} icon={History} title={r.what} caption={r.who+'　'+stamp(r.time)}/>)}</>}
      </>}
      {admin&&!invitations&&(!t.active||tab==='settings')&&<div className="hub-actions">
        {!t.active&&t.id!=='main'&&<Action warn onClick={()=>{
          const title=prompt('仅可删除无成员和项目的空工作区。请输入工作区名称确认删除。')
          if(title!==null)save({op:'tenantDelete',title},'空工作区已删除')
        }}>删除空工作区</Action>}
        <Action warn={t.active} primary={!t.active} onClick={()=>state(!t.active)}>{t.active?'停用工作区':'恢复工作区'}</Action>
      </div>}
    </React.Fragment>}
  </>
}
const stages={passed:['已通过','#109579'],retest:['待复验','#3764ec'],ready:['待发布','#8a67c5'],doing:['修改中','#e7a12c'],issue:['待修改','#e16d45'],pending:['待验收','#a9b9d2'],blocked:['历史讨论','#929ba9']}
function Board({p,data,api,details,submit,canOpen}){
  const [info,show]=useState(null),[error,fail]=useState(''),[rev,reload]=useState(0)
  const [filter,choose]=useState(''),[adding,add]=useState(false)
  const t=details?.tenants.find(s=>s.id===p.tenantId)
  useEffect(()=>{
    let current=true
    fail('')
    api.request({op:'dashboard',projectId:p.id}).then(d=>{if(current&&d)show(d)}).catch(e=>{if(current)fail(e.message)})
    return ()=>{current=false}
  },[p.id,rev,details])
  if(error)return <div className="hub-explain">{error} <Action onClick={()=>reload(rev+1)}>重新加载</Action></div>
  if(!info)return <p className="hub-empty">正在读取项目进度…</p>
  const {total,counts,roster}=info
  const rate=total?Math.round(100*counts.passed/total):0
  const open=k=>api.project(p.id,'',k)
  const candidates=t?.members.filter(m=>m.active&&m.access[p.id]==='none'&&(data.admin||m.role!=='manager'))||[]
  const active=roster.filter(m=>!m.phase||m.phase==='active')
  return <>
    <div className="board-stats">
      <div className="spread"><div><small>验收通过率</small><div className="rate">{total?rate+'%':'—'} <span>{counts.passed} / {total} 项</span></div></div>
        <div className="board-confirm"><span className="hub-status">{!total?'尚无验收项':info.confirmed?'已确认整体验收':counts.passed===total?'待整体确认':'验收中'}</span><small>{info.latest?'最后更新 '+stamp(info.latest):'暂无提交记录'}</small></div></div>
      <div className="state-track">{Object.entries(stages).map(([key,[title,color]])=>counts[key]>0&&<motion.i key={key} initial={{scaleX:0}} animate={{scaleX:1}} title={title+' '+counts[key]} style={{background:color,width:counts[key]/total*100+'%'}}/>)}</div>
      <div className="stat-cells">{Object.entries(stages).map(([key,[title,color]])=>(key!=='blocked'||!!counts[key])&&
        <button type="button" disabled={!canOpen||!counts[key]} key={key} onClick={()=>open(key)}><small><i style={{background:color}}/>{title}</small><b>{counts[key]}</b></button>)}</div>
    </div>
    <div className="board-notes">
      <span>紧急问题 <b>{info.urgent}</b></span><span>逾期 <b>{info.overdue}</b></span><span>未分配 <b>{info.unassigned}</b></span><span>复验批次 <b>{info.releases}</b></span>
      <Action quiet icon={RefreshCw} onClick={()=>reload(rev+1)} aria-label="刷新看板"/>
    </div>
    <div className="spread roster-title"><h3>成员与权限　<small>{active.length} 人已启用</small></h3>
      <div className="hub-actions">
        <select className="hub-mini" aria-label="筛选项目角色" value={filter} onChange={e=>choose(e.target.value)}><option value="">全部角色</option>{Object.entries(levels).filter(([k])=>k!=='none').map(([k,v])=><option key={k} value={k}>{v} · {roster.filter(m=>m.role===k).length}</option>)}</select>
        {t&&<Action icon={Plus} onClick={()=>add(!adding)}>{adding?'取消':'添加成员'}</Action>}
      </div></div>
    {adding&&t&&(candidates.length?<form className="hub-add" onSubmit={e=>submit({op:'tenantGrant',tenantId:t.id,projectId:p.id,...formData(e)},'已添加成员',()=>add(false))}>
      <select aria-label="选择项目成员" required name="uid">{candidates.map(m=><option key={m.id} value={m.id}>{m.name} · {m.account}</option>)}</select>
      <Level required/><Action primary type="submit">授权</Action>
    </form>:<p className="hub-explain">暂无可添加的工作区成员。请先在用户管理中创建用户或添加到工作区。</p>)}
    <div className="grant-table roster">
      {!filter&&<Row icon={ShieldCheck} title="平台管理员" caption="管理全站用户与项目、处理反馈和复验，验收通过由甲方确认。"/>}
      {roster.filter(m=>!filter||m.role===filter).map((m,i)=>{
        const member=t?.members.find(u=>u.id===m.id)
        const group=t?.groups.filter(g=>g.ids.includes(m.id)).map(g=>g.title).join('、')
        return <Row key={m.id||i} icon={UserRound} title={<>{m.name} {group&&<em>{group}</em>} {m.phase&&m.phase!=='active'&&<State value={m.phase}/>}</>} caption={rights(m.role,info.allowShares)}>
          {member?<RoleMenu label={m.name+' 的项目角色'} value={m.role} disabled={!data.admin&&member.role==='manager'} change={r=>grantChange(submit,t,p,m.id,r)}/>:<span className="role-tag">{levels[m.role]}</span>}
        </Row>
      })}
      {filter&&!roster.some(m=>m.role===filter)&&<p className="hub-empty">当前项目暂无此角色</p>}
    </div>
  </>
}
function Projects({data,details,api,submit}){
  const [id,select]=useState(data.project?.id),[search,find]=useState(''),[mode,set]=useState('')
  const spaces=details?.tenants.filter(t=>t.active)||[]
  const list=[...flatten(spaces),...data.projects.filter(p=>!spaces.some(t=>t.id===p.tenantId)).map(p=>({...p,space:data.tenants.find(t=>t.id===p.tenantId)}))]
  const p=list.find(p=>p.id===id)||list[0],t=spaces.find(t=>t.id===p?.tenantId)
  const others=spaces.filter(s=>s!==t)
  const canOpen=p&&data.projects.some(x=>x.id===p.id)
  const choose=key=>{select(key);set('')}
  const save=e=>{
    const f=formData(e)
    submit({op:'tenantProject',projectId:mode==='edit'?p.id:undefined,tenantId:t?.id,...f},'项目已保存',r=>{find('');choose(r.projectId)})
  }
  return <>
    <aside className="hub-side spaces">
      {!!spaces.length&&<Action primary icon={Plus} onClick={()=>set('new')}>创建项目</Action>}
      <SearchBox hint="搜索项目" value={search} onChange={find}/>
      <div className="hub-directory">{list.filter(p=>(p.title+' '+p.space.title).toLowerCase().includes(search.toLowerCase())).map(item=>
        <button type="button" key={item.id} aria-current={!mode&&p===item} onClick={()=>choose(item.id)}>
          <span><FolderKanban/></span><div><b>{item.title}</b><small>{item.space.title}</small></div>
        </button>)}</div>
    </aside>
    <Panel id={(p?.id||'empty')+mode}>
      {mode==='edit'||mode==='new'?<form id="project" className="stack" onSubmit={save}>
        <h2>{mode==='edit'?'编辑项目':'创建项目'}</h2>
        {mode==='new'&&<label>所属工作区<select name="tenantId" defaultValue={t?.id}>{spaces.map(s=><option key={s.id} value={s.id}>{s.title}</option>)}</select></label>}
        <Field name="title" title="项目名称" required maxLength={70} defaultValue={mode==='edit'?p.title:''}/>
        <Field name="url" title="演示地址（选填）" type="url" placeholder="https://" defaultValue={mode==='edit'?p.url:''}/>
        <div className="hub-actions"><Action onClick={()=>set('')}>取消</Action><Action type="submit" primary>保存项目</Action></div>
      </form>:mode==='move'?<form className="stack" onSubmit={e=>submit({op:'tenantMove',tenantId:t.id,projectId:p.id,...formData(e)},'已迁移，请重新授权',()=>set(''))}>
        <h2>迁移项目</h2><p className="account-warning">「{p.title}」的验收记录、作者署名和附件将一起迁移。现有项目授权及分享链接将被撤销，请在目标工作区重新授权。</p>
        <label>目标工作区<select name="destination">{others.map(x=><option key={x.id} value={x.id}>{x.title}</option>)}</select></label>
        <Field name="title" title="请输入完整项目名称确认" required/>
        <div className="hub-actions"><Action onClick={()=>set('')}>取消</Action><Action type="submit" warn>确认迁移</Action></div>
      </form>:p?<>
        <div className="spread board-heading"><div className="grow"><small>{p.space.title}　/　项目看板</small><h2>{p.title}</h2></div>
          <div className="hub-actions">{data.admin&&others.length>0&&<Action quiet onClick={()=>set('move')}>迁移</Action>}
            {t&&<Action quiet onClick={()=>set('edit')}>编辑</Action>}
            {canOpen&&<Action primary icon={ArrowUpRight} onClick={()=>api.project(p.id)}>进入验收</Action>}</div></div>
        <Board {...{p,data,api,details,submit,canOpen}}/>
      </>:<p className="hub-empty">暂无项目，请先在用户管理中启用工作区。</p>}
    </Panel>
  </>
}

function Center({mode,api,initial,dialog}){
  const [data,setData]=useState(api.data()),[details,setDetails]=useState(initial)
  const [result,setResult]=useState(null),[busy,working]=useState(false)
  const active=useRef(false),timer=useRef()
  async function submit(body,message,done){
    if(active.current)return
    active.current=true
    working(true);setResult(null);clearTimeout(timer.current)
    try{
      const res=await api.request(body)
      if(!res){dialog.close();return}
      if(res.code&&res.password)done?.(res)
      await api.reload()
      const next=api.data()
      if(!next||next.actor!==data.actor||mode==='members'&&!next.canManage){dialog.close();return}
      if(mode!=='account'&&next.canManage){
        const snapshot=await api.request({op:'tenantList'})
        if(!snapshot){dialog.close();return}
        setDetails(snapshot)
      }
      setData(next)
      if(!res.code||!res.password)done?.(res)
      setResult({message});timer.current=setTimeout(()=>setResult(null),2600)
    }catch(e){setResult({error:true,message:e.message})}
    finally{working(false);active.current=false}
  }
  useEffect(()=>{
    const guard=e=>{if(active.current)e.preventDefault()}
    dialog.addEventListener('cancel',guard)
    return ()=>dialog.removeEventListener('cancel',guard)
  },[dialog])
  const people=mode==='members',projects=mode==='projects'
  return <MotionConfig reducedMotion={reduced()?'always':'user'}>
    <div onSubmit={e=>{e.preventDefault();e.stopPropagation()}} className="hub-container">
      <div className="hub-header"><div className="flex">{people?<Users/>:projects?<FolderKanban/>:<UserRound/>}<h2>{people?'用户管理':projects?(data.canManage?'项目管理':'项目看板'):'用户中心'}</h2></div>
        <Action quiet disabled={busy} aria-label="关闭" icon={X} onClick={()=>dialog.close()}/></div>
      <div className="hub-layout" inert={busy}>
        {people?<People {...{details,data,submit,api}}/>:projects?<Projects {...{details,data,submit,api}}/>:<Profile {...{data,submit,api}}/>}
      </div>
      {result&&<motion.div role="status" initial={{opacity:0,y:7}} animate={{opacity:1,y:0}} className={'hub-message '+(result.error?'fail':'')}>{result.message}</motion.div>}
    </div>
  </MotionConfig>
}
export async function openCenter(mode,api){
  const dialog=document.querySelector('#hub')
  const manage=mode!=='account'&&api.data().canManage
  const initial=manage?await api.request({op:'tenantList'}):null
  if(manage&&!initial)return
  dialog.classList.toggle('management',mode!=='account')
  const root=createRoot(dialog)
  dialog.onclose=()=>{root.unmount();dialog.onclose=null}
  root.render(<Center {...{mode,api,initial,dialog}}/>)
  dialog.showModal()
  appear(dialog)
}
