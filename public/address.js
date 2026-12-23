// Shared by the project API and the notification center. Board positions are append-only.
export const nudgeTitles={review:'催验收',fix:'催修改'}
export const nudgeDelay=5*60*1000
export function canReceive(kind,member,item){
  if(kind==='review')return member.role==='client'
  if(kind==='fix')return member.role==='team'||member.role==='developer'||member.role==='admin'&&member.id===item.assignment?.id
  return !kind
}
export function remainingDelay(item,actor,kind,receiver,time){
  const prior=item.events.findLast(e=>e.actor===actor&&e.nudge===kind&&e.mentions?.some(m=>m.id===receiver))
  return prior?Math.max(0,prior.time+nudgeDelay-time):0
}
export function messageFor(t,i,uid){
  const e=t.events[i]
  if(e.deletedAt||e.moderatedAt||e.actor===uid)return
  const mention=e.mentions?.find(x=>x.id===uid)
  const parent=t.events[e.replyTo]
  const direct=!!parent&&!parent.deletedAt&&!parent.moderatedAt&&parent.actor===uid
  if(!mention&&!(e.action==='comment'&&(!e.mentions?.length&&!parent?.nudge||direct)))return
  const key=t.id+'.'+i+(mention?.added?'.'+mention.added:'')
  return {key,mentioned:!!mention,direct,notify:!!(mention||e.notifiable),at:mention?.added||e.time}
}
