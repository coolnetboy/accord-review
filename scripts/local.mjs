// Loopback-only disposable demonstration. This file is not a Netlify function.
import './sample-images.mjs'
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {extname} from 'node:path'
import {handler,uid,hash,initial} from '../server/core.mjs'
import {memoryStore} from './store.mjs'
import {spawn} from 'node:child_process'
const db=memoryStore(),secret=uid(),auth={key:uid(),password:secret}
const roles={developer:'开发同事',client:'甲方代表',team:'交付同事',viewer:'项目观察员',admin:'admin'}
const users=['client','developer','team','viewer'].map(role=>{
  const id=uid()
  return {id,name:roles[role],active:true,version:uid(),access:{sample:role},hash:hash(secret,id)}
})
await db.setJSON('workspace',{projects:[initial],users})
const types={'.js':'text/javascript','.html':'text/html','.css':'text/css','.svg':'image/svg+xml'}
let port=Number(process.env.REVIEW_PORT)||4382
let host='127.0.0.1:'+port
const server=createServer(async (req,res)=>{
  try{
    if(req.headers.host!==host||req.headers.origin&&req.headers.origin!=='http://'+host){
      res.writeHead(403).end();return
    }
    const url=new URL(req.url,'http://'+host)
    if(url.pathname==='/.netlify/functions/api'){
      const input=[]
      let size=0
      for await(const chunk of req){size+=chunk.length;if(size>5200000){res.writeHead(413).end();return}input.push(chunk)}
      let body
      if(req.method==='POST'){
        body=Buffer.concat(input).toString()
        const q=JSON.parse(body)
        if(q.op==='login'&&q.demo&&Object.hasOwn(roles,q.name))body=JSON.stringify({op:'login',name:roles[q.name],pw:secret})
      }
      const out=await handler(new Request(url,{method:req.method,body,headers:req.headers}),db,auth,{demo:true})
      const headers=Object.fromEntries(out.headers)
      if(headers['set-cookie'])headers['set-cookie']=headers['set-cookie'].replace('; Secure','')
      res.writeHead(out.status,headers);res.end(Buffer.from(await out.arrayBuffer()));return
    }
    const file=url.pathname==='/'?'/index.html':url.pathname
    if(!/^\/[a-z]+\.(js|css|html|svg)$/.test(file)){res.writeHead(404).end();return}
    const bytes=readFileSync('public'+file)
    res.writeHead(200,{'Content-Type':types[extname(file)]+'; charset=utf-8','Cache-Control':'no-store','X-Frame-Options':'DENY'});res.end(bytes)
  }catch(e){res.writeHead(400).end('Bad request')}
})
server.on('error',error=>{
  if(error.code==='EADDRINUSE'&&!process.env.REVIEW_PORT&&port<4399){
    port+=1;host='127.0.0.1:'+port;server.listen(port,'127.0.0.1');return
  }
  console.error('Cannot start preview:',error.message)
  process.exitCode=1
})
server.on('listening',()=>{
  console.log('Preview only. Data is in memory. Ctrl+C stops the server.\nhttp://'+host)
  if(process.stdout.isTTY)console.log('本机体验账号本次启动的临时密码（仅供本地试用） '+secret)
  if(process.argv.includes('--open')&&process.platform==='win32')spawn('explorer.exe',['http://'+host],{windowsHide:true})
})
server.listen(port,'127.0.0.1')
