import './scripts/sample-images.mjs'
import {readFileSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {BlobsServer} from '@netlify/blobs/server'
import api from './netlify/functions/api.mjs'
import {notifyAdmin} from './server/access.mjs'
import {getStore,setEnvironmentContext} from '@netlify/blobs'
import {bootstrap} from './scripts/first-run.mjs'
import {handler,uid,hash} from './server/core.mjs'

const dir=mkdtempSync(join(tmpdir(),'acceptance-test-'))
const token=uid(),server=new BlobsServer({directory:dir,token})
const pw=uid(),salt=uid(),auth={key:uid(),salt,digest:hash(pw,salt)}
try{
  const {port}=await server.start()
  const apiURL='http://127.0.0.1:'+port
  const store=()=>getStore({apiURL,siteID:'test-site',token,name:'acceptance-test',consistency:'strong'})
  const db=store()
  const {config,logins}=bootstrap('testsite')
  assert.equal(logins.length,3)
  assert.equal(new Set(logins.map(r=>r[2])).size,3)
  for(const [,name,secret] of logins){
    const login=new Request('https://localhost/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'login',name,pw:secret})})
    const session=await handler(login,db,config)
    assert.equal(session.status,200)
    const access=await handler(new Request('https://localhost/api',{headers:{cookie:session.headers.get('set-cookie').split(';')[0]}}),db,config)
    const workspace=await access.json()
    assert.equal(workspace.role,name)
    assert.equal(workspace.board.items.length,19)
    assert.equal(workspace.board.items[0].events.length,0)
  }
  setEnvironmentContext({apiURL,siteID:'test-site',token})
  process.env.ADMIN_PASSWORD=pw
  const loginReq=pass=>new Request('https://unit.test/.netlify/functions/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'login',name:'admin',pw:pass})})
  const loginResponse=await api(loginReq(pw),{ip:'127.0.0.1'})
  assert.equal(loginResponse.status,200)
  assert.match(loginResponse.headers.get('set-cookie'),/Secure/)
  const session=loginResponse.headers.get('set-cookie').split(';')[0]
  const workspace=await api(new Request('https://unit.test/.netlify/functions/api',{headers:{cookie:session}}),{ip:'127.0.0.1'})
  assert.equal((await workspace.json()).project.id,'sample')
  for(let n=0;n<15;n++)assert.equal((await api(loginReq('wrong'),{ip:'127.0.0.2'})).status,401)
  assert.equal((await api(loginReq('wrong'),{ip:'127.0.0.2'})).status,429)
  const pid='sample'
  const call=async(cookie='',payload='',status=200)=>{
    const post=typeof payload!=='string'
    const req=new Request('https://example.test/api'+(post?'':payload),{method:post?'POST':'GET',headers:{'Content-Type':'application/json',cookie},body:post?JSON.stringify({pid,...payload}):undefined})
    const r=await handler(req,db,auth)
    assert.equal(r.status,status,`${payload?.op} ${r.status!==status?await r.text():''}`)
    if(r.headers.has('Set-Cookie'))return r.headers.get('Set-Cookie').split(';')[0]
    return (/^(image\/|application\/octet-stream)/.test(r.headers.get('content-type')))?Buffer.from(await r.arrayBuffer()):r.json()
  }
  const login=name=>call('',{op:'login',name,pw})
  await call('','',401)
  await call('','?img=feedback01&pid=sample',401)
  await call('',{op:'login',name:'admin',demo:true},401)
  const admin=await login('admin')
  const project=await call(admin,'')
  assert.equal(project.project.url,'')
  assert.equal(project.board.items.length,19)
  for(const t of project.board.items){
    assert.deepEqual(await call(admin,'?img='+t.pic),readFileSync('private/'+t.pic+'.jpg'))
  }
  for(const role of ['client','team','viewer'])await call(admin,{op:'invite',name:role,role,pw})
  const client=await login('client'),team=await login('team'),viewer=await login('viewer')
  const account=(await call(admin)).users.find(u=>u.name==='client').id
  const p2=await call(admin,{op:'project',title:'Separate',url:''})
  await call(client,'?pid='+p2.id,403)
  await call(admin,{op:'grant',uid:account,role:'viewer',pid:p2.id})
  await call(client,'?pid='+p2.id+'&img=feedback01',403)
  await call(client,{op:'invite',name:'test',role:'client',pw},403)
  const pic=readFileSync('private/feedback01.jpg')
  const issue={op:'issue',item:'P01',rev:0,pics:[pic.toString('base64')]}
  await call(team,issue,403)
  await call(viewer,issue,403)
  await call(client,issue)
  await call(client,issue,409)
  const image=(await call(team)).board.items.find(t=>t.id==='P01').events[0].pics[0]
  assert.deepEqual(await call(team,'?img='+image),pic)
  await call(client,'?pid='+p2.id+'&img='+image,403)
  await call(team,{op:'send',item:'P01',rev:1,note:'updated',url:'https://example.test/'})
  await call(client,{op:'pass',item:'P01',rev:2,pics:issue.pics})
  await call(team,{op:'reopen',item:'P01',rev:3,note:'new version'})
  await call(client,{op:'issue',item:'P01',rev:4,note:'more changes'})
  await call(team,{op:'ready',item:'P01',rev:5,note:'done'})
  const selection=[{id:'P01',rev:6}]
  const release={op:'release',selection,title:'V3',url:''}
  await call(client,release,403)
  await call(team,release)
  const saved=await store().get('boards/sample',{type:'json'})
  assert.equal(saved.releases.length,1)
  assert.equal(saved.items.find(t=>t.id==='P01').events.at(-1).version,4)
  const row=await db.getWithMetadata('boards/sample',{type:'json'})
  await call(client,{op:'pass',item:'P01',rev:7})
  assert.equal((await db.setJSON('boards/sample',row.data,{onlyIfMatch:row.etag})).modified,false)
  await call(team,{op:'signoff'},403)
  await call(client,{op:'signoff',revision:(await call(client)).board.revision},400)
  await call(client,{op:'block',item:'P18',note:'需同组账号',rev:0},403)
  await call(client,{op:'comment',item:'P18',note:'需同组账号',rev:0})
  await call(team,{op:'send',item:'P18',url:'',rev:1,note:'已开通'})
  await call(team,{op:'send',item:'P02',url:'',rev:0,note:'首轮修改'})
  const whole=(await call(client)).board
  for(const t of whole.items.slice(1))await call(client,{op:'pass',item:t.id,rev:t.events.length})
  const final=(await call(client)).board
  await call(client,{op:'signoff',revision:final.revision-1},409)
  await call(client,{op:'signoff',revision:final.revision,note:'确认完成'})
  assert.equal((await call(team)).board.confirmed,true)
  await call(team,{op:'reopen',item:'P02',rev:2,note:'需要新一轮'})
  const updated=(await call(team)).board
  assert.equal(updated.signoffs.length,1)
  assert.equal(updated.confirmed,false)
  await call(admin,{op:'grant',role:'none',uid:account})
  await call(client,'?pid=sample&img='+image,403)
  await call(admin,{op:'toggle',uid:account})
  await call(client,'',401)
  await call(admin,{op:'toggle',uid:account})
  await call(client,'',401)
  const newToken=await login('client')
  await call(admin,{op:'reset',uid:account,pw:uid()})
  await call(newToken,'',401)
  let sent
  await notifyAdmin({key:'test-only',from:'app@example.test',to:'admin@example.test',send:async(url,req)=>{
    sent=JSON.parse(req.body);return {ok:true}
  }})
  assert.equal(sent.to[0],'admin@example.test')
  assert(sent.subject.includes('注册申请'))
  const applicant={op:'register',email:'Alice@example.com',display:'Alice',pw,organization:'Example',access:{sample:'admin'},role:'admin'}
  await call('',{...applicant,pw:'short'},400)
  await call('',{...applicant,email:'invalid'},400)
  await call('',applicant)
  await call('',{...applicant,email:'alice@example.com'},409)
  const alice=await login('ALICE@example.com')
  assert.deepEqual((await call(alice)).projects,[])
  await call(alice,'?img=feedback01&pid=sample',403)
  await call(alice,'?inbox=1',403)
  await call(alice,{op:'project',title:'x',url:''},403)
  const inbox=(await call(admin,'?inbox=1')).requests
  assert.equal(inbox.length,1)
  assert.equal(inbox[0].email,'alice@example.com')
  assert(!('hash' in inbox[0]))
  const approval={op:'approve',uid:inbox[0].id,assignments:[{pid,role:'viewer'},{pid:p2.id,role:'team'}]}
  await call(team,approval,403)
  await call(admin,{...approval,assignments:[{pid,role:'admin'}]},400)
  await call(admin,{...approval,assignments:[]},400)
  await call(admin,approval)
  await call(admin,approval,409)
  assert.equal((await call(admin,'?inbox=1')).requests.length,0)
  assert.equal((await call(alice,'?pid=sample')).role,'viewer')
  assert.equal((await call(alice,'?pid='+p2.id)).role,'team')
  await call(alice,{op:'comment',item:'P01',rev:8,note:'test'},403)
  await call('',{...applicant,email:'other@example.com'})
  const rejectId=(await call(admin)).requests[0].id
  await call(admin,{op:'reject',uid:rejectId})
  const rejected=await login('other@example.com')
  assert.equal((await call(rejected)).registration,'rejected')
  await call(rejected,'?pid=sample',403)
  const sharing={op:'share',password:uid(),round:''}
  await call(viewer,sharing,403)
  await call(team,{...sharing,password:''},400)
  const before=Date.now()
  const share=await call(team,{...sharing,history:false})
  assert(share.until>=before+72*3600000&&share.until<=Date.now()+72*3600000)
  const url='?share='+share.id
  const guest=async(id,password,expected=200)=>{
    const r=await handler(new Request('https://test/api?share='+id,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'unlock',password})}),db,auth)
    assert.equal(r.status,expected)
    return r.headers.get('set-cookie')?.split(';')[0]
  }
  assert.equal((await call('',url,401)).state,'locked')
  await call(admin,url+'&img=feedback01',401)
  await guest(share.id,'no',403)
  const key=await guest(share.id,sharing.password)
  const page=await call(key,url)
  assert.equal(page.items.length,19)
  assert(!page.items.some(t=>t.events.length))
  assert(!page.users&&!page.projects&&!page.actor&&!page.shares)
  assert.deepEqual(await call(key,url+'&img=feedback01'),pic)
  await call(key,url+'&img='+image,403)
  await call(key,'?pid=sample',401)
  await call(key,{op:'pass',item:'P02',rev:3},401)
  const batch=await call(team,{...sharing,history:true,round:saved.releases[0].id})
  const batchURL='?share='+batch.id
  await call(key,batchURL,401)
  const key2=await guest(batch.id,sharing.password)
  assert.equal((await call(key2,batchURL)).items.length,1)
  await call(key2,batchURL+'&img=feedback02',403)
  assert.deepEqual(await call(key2,batchURL+'&img='+image),pic)
  await call(admin,{op:'unshare',shareId:batch.id})
  assert.equal((await call(key2,batchURL,410)).state,'revoked')
  await call(key2,batchURL+'&img='+image,410)
  await call(admin,{op:'invite',name:'developer',pw,role:'developer'})
  await call(admin,{op:'invite',name:'buyer',pw,role:'client'})
  const dev=await login('developer'),buyer=await login('buyer')
  const devId=(await call(dev)).actor
  const scope={op:'shareScope',shareId:share.id,history:true}
  await call(dev,sharing,403)
  await call(buyer,scope,403)
  await call(team,scope)
  assert.deepEqual(await call(key,url+'&img='+image),pic)
  await call(team,{...scope,history:false})
  await call(key,url+'&img='+image,403)
  const link=await call(team,sharing)
  const cookie=await guest(link.id,sharing.password)
  const readonly='?share='+link.id
  const shared=await call(cookie,readonly)
  assert(shared.history&&shared.items[0].events.length)
  assert(!shared.items[0].events[0].by&&!shared.items[0].events[0].actor)
  const item='P02'
  const task=async()=> (await call(dev)).board.items.find(t=>t.id===item)
  const rev=async()=>{const t=await task();return t.events.length+(t.changes||0)}
  await call(dev,{op:'pass',item,rev:await rev()},403)
  await call(dev,{op:'signoff'},403)
  await call(dev,{op:'release',selection},403)
  const assign={op:'assign',owner:devId,item,due:'2026-12-23',rev:await rev()}
  await call(buyer,assign,403)
  await call(dev,{...assign,owner:'admin'},403)
  await call(team,{...assign,due:'2026-02-30'},400)
  await call(team,assign)
  assert.equal((await task()).assignment.id,devId)
  await call(dev,{op:'start',item,rev:await rev()})
  await call(dev,{op:'comment',item,rev:await rev(),note:'original',pics:issue.pics})
  const record=(await task()).events.at(-1),index=(await task()).events.length-1
  const change={op:'editEvent',item,rev:await rev(),index,note:'edited',keep:[],pics:issue.pics}
  await call(team,change,403)
  await call(viewer,change,403)
  await call(dev,{...change,keep:[image]},400)
  await call(dev,change)
  await call(dev,change,409)
  await call(dev,'?img='+record.pics[0],403)
  assert.equal(await db.get('pictures/'+pid+'/'+record.pics[0]),null)
  const edited=(await task()).events.at(-1)
  assert.equal(edited.note,'edited')
  assert(edited.editedAt&&edited.pics[0]!==record.pics[0])
  const mark=(await call(cookie,readonly+'&ping=1')).marker
  assert.deepEqual(await call(cookie,readonly+'&img='+edited.pics[0]),pic)
  await call(dev,{op:'deleteEvent',item,index,rev:await rev()})
  await call(cookie,readonly+'&img='+edited.pics[0],403)
  assert.notEqual((await call(cookie,readonly+'&ping=1')).marker,mark)
  assert.equal((await task()).events.at(-1).note,'')
  const feedback=await call(buyer,{op:'create',note:'first',title:'title',pics:issue.pics})
  await call(buyer,{op:'editEvent',item:feedback.item,rev:1,index:0,note:'second',title:'changed',priority:'high'})
  assert.equal((await call(buyer)).board.items.at(-1).steps,'second')
  await call(buyer,{op:'deleteEvent',item:feedback.item,rev:2,index:0})
  const fresh=await call(buyer,{op:'create',note:'new',title:'title'})
  assert.notEqual(fresh.item,feedback.item)
  await call(buyer,{op:'issue',item:'P03',note:'wrong item',rev:1})
  await call(buyer,{op:'deleteEvent',item:'P03',rev:2,index:1})
  assert.equal((await call(buyer)).board.items[2].events.at(-1).status,'passed')
  console.log('PASS: scoped sharing, developer assignment, author-only edits, screenshot purge, stale writes, safe withdrawal and IDs.')
  const fileData=Buffer.from('修改完成。'.repeat(150000))
  const size=fileData.length,name='修改说明.txt'
  const part={op:'filePart',name,size,index:0,bytes:fileData.subarray(0,2097152).toString('base64')}
  await call(buyer,part,403)
  await call(dev,{...part,name:'x.exe'},400)
  await call(dev,{...part,size:27*1024*1024},400)
  const orphan='documents/sample/'+(Date.now()-2*3600000)+'-'+uid()
  await db.set(orphan,Buffer.from('abandoned'))
  const parts=[await call(dev,part),await call(dev,{...part,index:1,bytes:fileData.subarray(2097152).toString('base64')})]
  assert.equal(await db.get(orphan),null)
  const file={name,size,parts}
  const submit={...release,file,selection:[{id:item,rev:await rev()},{id:fresh.item,rev:1}]}
  await call(dev,submit,403)
  await call(team,submit,400)
  await call(dev,{...submit,file:{...file,parts:parts.slice(1)}},400)
  await call(dev,{...submit,file:{...file,name:'new.txt'}},400)
  await call(dev,{op:'assign',item:fresh.item,owner:devId,rev:1})
  submit.selection[1].rev=2
  const released=await call(dev,submit)
  const batchInfo=(await call(buyer)).board.releases.at(-1)
  const query='&file='+released.release+'&v='+batchInfo.fileVersion+'&part='
  const member='?pid=sample'+query
  assert.equal((await task()).events.at(-1).status,'retest')
  assert.deepEqual(Buffer.concat([await call(buyer,member+0),await call(buyer,member+1)]),fileData)
  await call(cookie,readonly+query+0,403)
  const allowed=await call(team,{...sharing,round:released.release,files:true})
  const tokenForFiles=await guest(allowed.id,sharing.password)
  const fileURL='?share='+allowed.id+query
  assert.deepEqual(await call(tokenForFiles,fileURL+1),fileData.subarray(2097152))
  const del={op:'deleteEvent',item,index:(await task()).events.length-1,rev:await rev()}
  await call(team,del,403)
  await call(dev,del)
  await call(buyer,member+0,403)
  await call(tokenForFiles,fileURL+0,403)
  assert.equal((await task()).events.at(-1).status,'retest')
  console.log('PASS: multi-part report, file ownership, batch scope, opt-in guest download, removal and preserved retest.')
  // V1.4: exercise both client outcomes against all persisted states, including old discussions.
  const qa=await call(admin,{op:'project',title:'Acceptance matrix',url:''})
  const qaId=qa.id
  const reviewer=(await call(buyer)).actor
  await call(admin,{op:'grant',pid:qaId,uid:reviewer,role:'client'})
  const matrix={items:[],releases:[],signoffs:[],revision:0}
  for(const status of ['pending','blocked','doing','issue','ready','retest','passed']){
    for(const op of ['pass','issue']){
      matrix.items.push({id:status+op,title:status,events:[{by:'legacy',role:'team',time:Date.now(),action:status==='blocked'?'block':'start',status,version:2,note:'',pics:[]}]})
    }
  }
  await db.setJSON('boards/'+qaId,matrix)
  for(const row of matrix.items){
    const op=row.id.endsWith('pass')?'pass':'issue'
    await call(buyer,{pid:qaId,item:row.id,op,rev:1,note:'feedback'})
  }
  for(const row of (await call(buyer,'?pid='+qaId)).board.items){
    assert.equal(row.events.at(-1).status,row.id.endsWith('pass')?'passed':'issue')
    assert.equal(row.events.at(-1).version,2)
  }
  assert.equal((await call(await login('AdMiN'))).admin,true)
  assert.equal((await call(await login('TEam'))).role,'team')
  await call(admin,{op:'invite',name:'LowerUpper',pw:'12345',role:'team'},400)
  await call(admin,{op:'invite',name:'LowerUpper',pw:'123456',role:'team'})
  await call(admin,{op:'invite',name:'lowerupper',pw:'abc123',role:'team'},400)
  const oldUser=await call('',{op:'login',name:'LOWERupper',pw:'123456'})
  const person=(await call(oldUser)).actor
  await call(admin,{op:'reset',uid:person,pw:'abcde'},400)
  await call(admin,{op:'reset',uid:person,pw:'Aa1234'})
  await call(oldUser,'',401)
  await call('',{op:'login',name:'lowerUPPER',pw:'aa1234'},401)
  const writer=await call('',{op:'login',name:'lowerUPPER',pw:'Aa1234'})
  await call(writer,{op:'share',password:'12345'},400)
  const doc=await call(writer,{op:'share',password:'123456'})
  const access=await guest(doc.id,'123456')
  const readURL='?share='+doc.id
  const postNote=async (author,note,fields={},code=200)=>call(author,{op:'comment',item,note,rev:await rev(),...fields},code)
  const rootIndex=(await task()).events.length
  await postNote(writer,'question')
  await postNote(buyer,'bad',{replyTo:-1},400)
  await postNote(buyer,'bad',{replyTo:rootIndex+1},409)
  await postNote(viewer,'readonly',{replyTo:rootIndex},403)
  await postNote(buyer,'private-content',{replyTo:rootIndex,pics:issue.pics})
  const attachmentID=(await task()).events.at(-1).pics[0]
  await postNote(dev,'nested',{replyTo:rootIndex+1})
  // Read receipts are private and do not change collaboration or acceptance revisions.
  const recipient=(await call(writer)).actor
  const noticeKey=item+'.'+(rootIndex+1)
  const ack={op:'markReplies',actor:recipient,keys:[noticeKey],read:true}
  const beforeMarks=await call(writer)
  assert.equal((await task()).events.at(-1).notifiable,true)
  await call('',ack,401)
  await call(writer,{...ack,actor:'admin'},409)
  await call(writer,{...ack,pid:'unknown'},403)
  await call(writer,{...ack,keys:[item+'.'+rootIndex]},409)
  await call(writer,{...ack,keys:['bad']},409)
  await call(writer,{...ack,keys:[]},400)
  const marked=await call(writer,ack)
  assert.equal(marked.marks[noticeKey],true)
  assert.equal((await call(writer)).receipts.marks[noticeKey],true)
  assert.equal((await call(dev)).receipts.marks[noticeKey],undefined)
  assert.equal((await call(writer)).board.revision,beforeMarks.board.revision)
  const pollUrl='?pid=sample&updates=1&since='+beforeMarks.board.revision+'&readVersion='+marked.version
  assert.equal((await call(writer,pollUrl)).board,undefined)
  assert.equal((await call(writer,pollUrl)).receipts,undefined)
  await call(writer,{...ack,read:false})
  assert.equal((await call(writer,pollUrl)).receipts.marks[noticeKey],undefined)
  assert.equal((await call(writer,'?pid=sample&updates=1&since=0')).board.revision,beforeMarks.board.revision)
  const observer=(await call(viewer)).actor
  assert.equal((await call(viewer,{...ack,actor:observer})).marks[noticeKey],true)
  assert.equal((await call(writer)).receipts.marks[noticeKey],undefined)
  assert.equal((await call(access,readURL)).receipts,undefined)
  const threadState=async (who,resolved,code=200)=>call(who,{op:'discussion',item,rev:await rev(),index:rootIndex,resolved},code)
  await threadState(buyer,true,403)
  await threadState(writer,true)
  await postNote(dev,'late',{replyTo:rootIndex+2},409)
  await threadState(admin,false)
  assert.equal((await task()).events.at(-1).status,'retest')
  const threadView=(await call(access,readURL)).items.find(t=>t.id===item)
  assert.equal(threadView.events.at(-1).replyTo,rootIndex+1)
  assert(!threadView.events.at(-1).actor&&!threadView.events.at(-1).by)
  const mod={op:'deleteEvent',item,index:rootIndex+1,rev:await rev()}
  await call(team,mod,403)
  await call(admin,{...mod,op:'editEvent',note:'rewrite'},403)
  await call(admin,mod)
  await call(writer,ack,409)
  await call(access,readURL+'&img='+attachmentID,403)
  await call(writer,'?img='+attachmentID,403)
  await postNote(writer,'reply to deleted',{replyTo:rootIndex+1},409)
  await postNote(buyer,'survives',{replyTo:rootIndex+2})
  const publicData=JSON.stringify(await call(access,readURL))
  assert(!publicData.includes('private-content')&&publicData.includes('nested'))
  assert.equal((await task()).events.at(-1).status,'retest')
  const delUser={op:'deleteUser',uid:person,account:'LowerUpper'}
  await call(writer,delUser,403)
  await call(admin,{...delUser,uid:'admin',account:'admin'},403)
  await call(admin,{...delUser,account:'wrong'},409)
  await call(admin,delUser)
  await call(writer,'',401)
  await call(access,readURL,410)
  await call('',{op:'login',name:'LowerUpper',pw:'Aa1234'},401)
  await call(admin,{op:'invite',name:'LowerUpper',pw:'123456',role:'team'})
  const replacement=await call('',{op:'login',name:'lowerupper',pw:'123456'})
  assert.notEqual((await call(replacement)).actor,person)
  await call(replacement,{op:'deleteEvent',item,index:rootIndex,rev:await rev()},403)
  await call('',{...applicant,email:'repeat@example.com',pw:'123456'})
  const applicantId=(await call(admin,'?inbox=1')).requests[0].id
  await call(admin,{op:'deleteUser',uid:applicantId,account:'repeat@example.com'})
  await call('',{...applicant,email:'repeat@example.com',pw:'abcdef'})
  const applicantSession=await call('',{op:'login',name:'REPEAT@EXAMPLE.COM',pw:'abcdef'})
  assert.equal((await call(applicantSession)).projects.length,0)
  console.log('PASS: all 14 decisions, case-folded accounts, six-character passwords, nested replies, resolution, moderation, account deletion and re-registration.')
  const updatePassword=(currentPassword,newPassword)=>({op:'changePassword',currentPassword,newPassword})
  const nextPassword='123456'
  const update=updatePassword(pw,nextPassword)
  await call('',update,401)
  await call(team,{...update,uid:account},403)
  await call(team,{...update,actor:devId},409)
  await call(team,updatePassword('incorrect',nextPassword),400)
  await call(team,updatePassword(pw,pw),400)
  for(const invalid of ['12345','      ','X'.repeat(129),null])await call(team,updatePassword(pw,invalid),400)
  const second=await login('TeAm')
  const authorId=(await call(team)).actor
  const freshTeam=await call(team,update)
  assert.notEqual(freshTeam,team)
  await call(team,'',401)
  await call(second,'',401)
  await call('',{op:'login',name:'team',pw},401)
  assert.equal((await call(freshTeam)).actor,authorId)
  assert.equal((await call(freshTeam)).role,'team')
  assert.equal((await call(key,url)).state,'open')
  const again=await call('',{op:'login',name:'team',pw:nextPassword})
  assert.equal((await call(again)).actor,authorId)
  const pendingSession=await call(applicantSession,updatePassword('abcdef','ABC123'))
  await call(applicantSession,'',401)
  assert.equal((await call(pendingSession)).registration,'pending')
  assert.deepEqual((await call(pendingSession)).projects,[])
  const viewSession=await call(viewer,update)
  assert.equal((await call(viewSession)).role,'viewer')
  await call(viewSession,{op:'pass',item,rev:await rev()},403)
  for(let i=0;i<5;i++)await call(dev,updatePassword('incorrect',nextPassword),400)
  await call(dev,update,429)
  const newAdminPW=uid()
  const rotatedAdmin=await call(admin,updatePassword(pw,newAdminPW))
  await call(admin,'',401)
  assert.equal((await call(rotatedAdmin)).admin,true)
  await call('',{op:'login',name:'ADMIN',pw},401)
  const signedIn=await call('',{op:'login',name:'ADMIN',pw:newAdminPW})
  const view=await call(signedIn)
  assert(view.admin&&!view.adminLogin&&!JSON.stringify(view).includes(newAdminPW))
  assert.equal((await call(again)).role,'team')
  const savedWorkspace=await db.get('workspace',{type:'json'})
  assert(!JSON.stringify(savedWorkspace).includes(newAdminPW))
  const recoverySecret=uid()
  const recovered=await handler(loginReq(recoverySecret),db,{key:recoverySecret,password:recoverySecret})
  assert.equal(recovered.status,200)
  assert.equal((await handler(loginReq(newAdminPW),db,{key:recoverySecret,password:recoverySecret})).status,401)
  // Exercise an environment-initialized admin independently of the bootstrap fixture.
  const deployedChange=await api(new Request('https://unit.test/api',{method:'POST',headers:{'Content-Type':'application/json',cookie:session},body:JSON.stringify(update)}),{ip:'127.0.0.1'})
  assert.equal(deployedChange.status,200)
  assert.match(deployedChange.headers.get('set-cookie'),/HttpOnly; Secure/)
  assert.equal((await api(loginReq(nextPassword),{ip:'127.0.0.1'})).status,200)
  assert.equal((await api(loginReq(pw),{ip:'127.0.0.1'})).status,401)
  console.log('PASS: current password required, self-only changes, session rotation, roles/shares retained, throttling, bootstrap and environment admin recovery.')
  const space=await call(rotatedAdmin,{op:'tenantCreate',title:'Project Studio'})
  const tenantId=space.tenantId
  const tenantCall=(cookie,op,values={},code=200)=>call(cookie,{tenantId,op,...values},code)
  const spaces=async c=>(await tenantCall(c,'tenantList')).tenants
  const freshSpace=async c=>(await spaces(c)).find(t=>t.id===tenantId)
  await tenantCall(freshTeam,'tenantList',{},403)
  await tenantCall(rotatedAdmin,'tenantMember',{uid:authorId,role:'manager'})
  assert.equal((await spaces(freshTeam)).length,1)
  assert.equal((await freshSpace(freshTeam)).members.length,1)
  await tenantCall(freshTeam,'tenantMember',{uid:devId,role:'member'},403)
  await tenantCall(freshTeam,'tenantStatus',{active:false},403)
  await tenantCall(freshTeam,'tenantProject',{title:'hidden',tenantId:'main'},403)
  await tenantCall(freshTeam,'tenantProject',{title:'Studio Review',url:'https://project.test/'})
  const sub=(await freshSpace(freshTeam)).projects[0].id
  const privateQuery='?pid='+sub
  assert.equal((await call(freshTeam,privateQuery)).role,'team')
  await call(buyer,privateQuery,403)
  await call(buyer,{op:'create',pid:sub,title:'No'},403)
  assert(!(await call(buyer)).tenants.some(t=>t.id===tenantId))
  await tenantCall(freshTeam,'tenantGrant',{uid:authorId,role:'client',projectId:sub},403)
  await tenantCall(freshTeam,'tenantGrant',{uid:devId,role:'team',projectId:sub},403)
  await tenantCall(freshTeam,'tenantInvite',{enabled:true})
  const invitation=(await freshSpace(freshTeam)).invite
  const invited={...applicant,invite:invitation.code,email:'invited@example.test'}
  await call('',invited)
  const applicants=(await freshSpace(freshTeam)).requests
  assert.equal(applicants.length,1)
  await tenantCall(freshTeam,'tenantReview',{uid:applicants[0].id,approve:true,role:'client',projectId:'sample'},400)
  await tenantCall(freshTeam,'tenantReview',{uid:applicants[0].id,approve:true,role:'client',projectId:sub})
  const invitedToken=await login(invited.email)
  assert.equal((await call(invitedToken)).projects.length,1)
  await call(invitedToken,'?pid=sample&img=feedback01',403)
  await call(invitedToken,{op:'profile',display:'Reviewer',position:'Lead',motion:false,notify:false,contact:'me@studio.test'})
  assert.equal((await call(invitedToken)).profile.motion,false)
  assert.equal((await call(invitedToken)).name,'Reviewer')
  const issueRow=await call(invitedToken,{op:'create',pid:sub,title:'Only in tenant',pics:issue.pics})
  const restricted=(await call(invitedToken)).board.items[0].events[0].pics[0]
  await call(buyer,privateQuery+'&img='+restricted,403)
  const scoped=await call(freshTeam,{...sharing,pid:sub})
  const scopedKey=await guest(scoped.id,sharing.password)
  const viewLink='?share='+scoped.id
  assert.equal((await call(scopedKey,viewLink)).items.length,1)
  await tenantCall(rotatedAdmin,'tenantStatus',{active:false})
  await call(scopedKey,viewLink,410)
  await call(invitedToken,privateQuery,403)
  await call(invitedToken,privateQuery+'&img='+restricted,403)
  await tenantCall(freshTeam,'tenantList',{},403)
  await tenantCall(rotatedAdmin,'tenantStatus',{active:true})
  await call(scopedKey,viewLink,410)
  await call('',{...invited,email:'again@example.test'},400)
  await tenantCall(rotatedAdmin,'tenantEdit',{title:'Studio Updated',allowShares:false})
  await call(freshTeam,{...sharing,pid:sub},403)
  await tenantCall(freshTeam,'tenantMember',{uid:applicants[0].id,role:'remove'})
  await call(invitedToken,privateQuery,403)
  const empty=(await call(rotatedAdmin,{op:'tenantCreate',title:'Target'})).tenantId
  await tenantCall(freshTeam,'tenantMove',{destination:empty,projectId:sub,title:'Studio Review'},403)
  await tenantCall(rotatedAdmin,'tenantMove',{destination:empty,projectId:sub,title:'Studio Review'})
  await call(freshTeam,privateQuery,403)
  assert.equal((await call(rotatedAdmin,privateQuery)).board.items[0].id,issueRow.item)
  await tenantCall(rotatedAdmin,'tenantDelete',{title:'Studio Updated'},400)
  await tenantCall(rotatedAdmin,'tenantMember',{uid:authorId,role:'remove'})
  await tenantCall(rotatedAdmin,'tenantDelete',{title:'Studio Updated'})
  assert.equal((await call(freshTeam)).project.id,'sample')
  console.log('PASS: tenant isolation, profiles, approvals, manager boundaries, tenant suspension and restore, share revocation, transfer and empty deletion.')
  {
    const group=(await call(rotatedAdmin,{op:'groupCreate',tenantId:'main',title:'Partner'})).id
    const prospective={op:'provision',tenantId:'main',group,account:'QAUser@company.test',display:'Customer A',
      grants:[{pid:'sample',role:'client'},{pid:sub,role:'viewer'}]}
    await call(freshTeam,prospective,403)
    const entry=await call(rotatedAdmin,prospective)
    await call(rotatedAdmin,prospective,409)
    const listing=await call(rotatedAdmin,{op:'tenantList'})
    assert(!JSON.stringify(listing).includes(entry.password)&&!JSON.stringify(listing).includes(entry.code))
    assert(listing.tenants.find(t=>t.id==='main').groups[0].ids.includes(entry.uid))
    const activate={op:'acceptInvitation',code:entry.code,password:entry.password}
    const asNew={op:'login',name:entry.account.toLowerCase(),pw:entry.password}
    await call('',asNew,400)
    await call('',{...activate,password:'typo'},400)
    await call('',{...activate,op:'checkInvitation'})
    const restricted=await call('',activate)
    await call('',activate,410)
    assert((await call(restricted)).setupRequired)
    await call(restricted,'?pid=sample&img=feedback01',403)
    await call(restricted,{op:'dashboard',projectId:'sample'},403)
    await call(restricted,{op:'tenantList'},403)
    const setup={op:'finishSetup',actor:entry.uid,newPassword:'123456'}
    await call(restricted,{...setup,newPassword:entry.password},400)
    const ready=await call(restricted,setup)
    await call(restricted,'',401)
    await call('',asNew,401)
    assert.equal((await call(ready)).projects.length,2)
    const dash=await call(ready,{op:'dashboard',projectId:sub})
    assert.equal(dash.total,1)
    assert(!dash.roster.some(x=>x.id||x.account))
    await call(freshTeam,{op:'dashboard',projectId:sub},403)
    await call(rotatedAdmin,{op:'reissue',uid:entry.uid},403)
    const apply={op:'groupGrant',group,tenantId:'main',projectId:'sample',role:'viewer',selected:[{id:entry.uid,previous:'client'}]}
    await call(ready,apply,403)
    await call(rotatedAdmin,apply)
    assert.equal((await call(ready)).role,'viewer')
    await call(rotatedAdmin,apply,409)
    await call(rotatedAdmin,{op:'groupDelete',group,tenantId:'main',title:'Partner'})
    assert.equal((await call(ready)).role,'viewer')
    const another=await call(rotatedAdmin,{...prospective,account:'pending-invite',group:''})
    const replaced=await call(rotatedAdmin,{op:'reissue',uid:another.uid})
    await call('',{op:'checkInvitation',code:another.code},410)
    const clock=Date.now
    try{
      Date.now=()=>replaced.until
      await call('',{op:'checkInvitation',code:replaced.code},410)
    }finally{Date.now=clock}
    await call(rotatedAdmin,{op:'revokeInvitation',uid:another.uid})
    await call('',{op:'checkInvitation',code:replaced.code},410)
    console.log('PASS: admin provisioning, single-use invitation, expiration/reissue/revocation, setup gate, dashboard and group assignments.')
  }
  {
    const pid=(await call(rotatedAdmin,{op:'project',title:'Mentions test',url:''})).id
    for(const role of ['client','developer','team','viewer'])await call(rotatedAdmin,{op:'invite',pid,role,name:'ping-'+role,pw})
    const author=await login('ping-client'),dev=await login('ping-developer'),team=await login('ping-team'),observer=await login('ping-viewer')
    const view=who=>call(who,'?pid='+pid)
    const info=await view(author),members=info.people
    assert.equal(members.length,4)
    assert(!members.some(x=>x.account||x.email||x.contact||x.id===info.actor))
    assert.equal((await view(observer)).people,undefined)
    const target=members.find(m=>m.role==='developer').id
    const item=(await call(author,{pid,op:'create',title:'Check audience',note:'Need a change'})).item
    const cmd={pid,item,op:'comment',rev:1,nudge:'fix',mentions:[target],note:'please revise'}
    await call(author,{...cmd,mentions:[info.actor]},403)
    await call(author,{...cmd,mentions:[account]},403)
    await call(author,{...cmd,nudge:'review'},403)
    await call(observer,cmd,403)
    await call(author,{...cmd,mentions:[target,target]},400)
    await call(author,{...cmd,mentions:[]},400)
    await call(author,cmd)
    await call(author,{...cmd,rev:2},429)
    const entry=(await view(dev)).board.items[0].events.at(-1)
    assert.equal(entry.status,'issue')
    assert.equal(entry.mentions[0].name,'ping-developer')
    const ack={op:'markReplies',pid,read:true,keys:[item+'.1']}
    await call(team,{...ack,actor:(await view(team)).actor},409)
    await call(dev,{...ack,actor:target})
    await call(dev,{...cmd,rev:2,nudge:'review',mentions:[info.actor]})
    await call(author,{...ack,actor:info.actor,keys:[item+'.2']})
    const link=await call(author,{...sharing,pid})
    const guestView=await call(await guest(link.id,sharing.password),'?share='+link.id)
    assert(!JSON.stringify(guestView).includes(target)&&!JSON.stringify(guestView).includes('ping-developer'))
    await call(author,{...cmd,rev:3,nudge:undefined,mentions:[target,(await view(team)).actor]})
    await call(author,{op:'editEvent',pid,item,rev:4,index:3,note:'new',mentions:[(await view(observer)).actor]})
    const edited=(await view(observer)).board.items[0].events[3]
    assert(edited.mentions[0].added)
    await call(observer,{...ack,actor:(await view(observer)).actor,keys:[item+'.3.'+edited.mentions[0].added]})
    await call(rotatedAdmin,{op:'grant',pid,uid:target,role:'none'})
    await call(author,{...cmd,rev:5,nudge:undefined},403)
    await call(author,{op:'pass',pid,item,rev:5})
    await call(team,{...cmd,rev:6,nudge:'review',mentions:[info.actor]},400)
    console.log('PASS: mentions, project isolation, counterpart roles, nudge cooldown, read receipts, guest redaction and edits.')
  }
  const realClock=Date.now
  try{
    Date.now=()=>share.until
    assert.equal((await call(key,url,410)).state,'expired')
    await call(key,url+'&img=feedback01',410)
    await guest(share.id,sharing.password,410)
  }finally{Date.now=realClock}
  console.log('PASS: email registration, pending, rejection, multi-project approval, readonly links, password, scope, expiry and revocation.')
  console.log('PASS: Netlify Blobs, source images, role checks, private uploads, review rounds, concurrent writes, revoked access.')
}finally{
  await server.stop()
  rmSync(dir,{recursive:true,force:true})
}
