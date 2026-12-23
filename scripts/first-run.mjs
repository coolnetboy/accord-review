import {randomBytes} from 'node:crypto'
import {hash,uid} from '../server/core.mjs'
export function bootstrap(target,old){
  const password=()=>randomBytes(18).toString('base64url')
  const pw=password(),salt=uid()
  const logins=[['管理员','admin',pw]]
  const seed=old?.seed||[['team','交付方'],['client','甲方验收']].map(([name,title])=>{
    const id=uid(),secret=password()
    logins.push([title,name,secret])
    return {name,id,version:uid(),active:true,hash:hash(secret,id),access:{sample:name}}
  })
  return {logins,config:{target,key:uid(),salt,digest:hash(pw,salt),seed,deployed:!!old?.deployed}}
}
