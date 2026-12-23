import {hasProject,phase} from './tenants.mjs'
import {canReceive,nudgeTitles,remainingDelay} from '../public/address.js'

export function contacts(directory,project){
  const mask=name=>name.replace(/^([^@])[^@]*@.+$/u,'$1***')
  const list=[{id:'admin',name:mask(directory.profile?.display||'管理员'),role:'admin'}]
  for(const u of directory.users){
    if(phase(u)!=='active'||u.registration==='pending'||!hasProject(directory,u,project))continue
    list.push({id:u.id,name:mask(u.display||u.name),role:u.access[project.id]})
  }
  return list
}

export function address({q,people,item,id,time,fail,original}){
  const kind=original?.nudge||q.nudge
  if(q.mentions===undefined&&!kind)return {}
  if(original&&q.nudge!==undefined)fail('不能更改催办类型')
  if(kind&&(typeof kind!=='string'||!Object.hasOwn(nudgeTitles,kind)||!original&&(q.op!=='comment'||q.replyTo!==undefined)))fail('催办类型无效')
  if(kind&&!original&&item.events.at(-1)?.status==='passed')fail('此项已验收通过，无需催办。')
  if(original&&kind){
    if(q.mentions!==undefined)fail('已发送的催办不能更换接收人。')
    return {}
  }
  const ids=q.mentions
  if(!Array.isArray(ids)||ids.length>50||new Set(ids).size!==ids.length||kind&&!ids.length)fail('请选择 1 至 50 位不同的项目成员。')
  const members=new Map(people.map(m=>[m.id,m]))
  const mentions=ids.map(key=>{
    const m=members.get(key)
    if(!m||key===id||!canReceive(kind,m,item))fail('提醒对象不在可选范围，请刷新后再选择。',403)
    const wait=kind&&remainingDelay(item,id,kind,key,time)
    if(wait)fail('刚刚已提醒过该成员，请在 '+Math.ceil(wait/60000)+' 分钟后重试。',429)
    const before=original?.mentions?.find(x=>x.id===key)
    return before||{...m,...(original?{added:time}:{})}
  })
  return {...(mentions.length||original?{mentions}:{}),...(kind?{nudge:kind}:{})}
}
