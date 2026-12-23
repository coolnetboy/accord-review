import {writeFileSync,existsSync,readFileSync,cpSync,mkdtempSync,realpathSync} from 'node:fs'
import {rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join,dirname,basename} from 'node:path'
import {randomBytes} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import {createInterface} from 'node:readline/promises'
import {bootstrap} from './first-run.mjs'
import './check.mjs'

const input=createInterface({input:process.stdin,output:process.stdout})
const file='private/bootstrap.json'
const exists=existsSync(file)
const old=exists?JSON.parse(readFileSync(file,'utf8')):null
const target=old?.target||'acceptance-'+randomBytes(7).toString('hex')
if(!/^acceptance-[0-9a-f]{14}$/.test(target))throw Error('未识别的部署目标')
const reset=process.argv.includes('--reset')
const linked=old?.deployed===true
const dry=process.argv.includes('--dry-run')
const preflight=process.argv.includes('--preflight')
const [major,minor]=process.versions.node.split('.').map(Number)
if(major<22||(major===22&&minor<13))throw Error('请安装 Node.js 22.13 或更高版本')
if(!preflight&&!dry)console.log('\n本次将在 Netlify '+(linked?'更新验收站点':'创建独立验收站点')+' '+target)
if(!preflight&&!dry)console.log('不会发布到原演示项目。验收资料将随函数打包上传。')
if(dry){console.log('Dry run: no changes.');input.close();process.exit(0)}
if(!preflight&&(await input.question('要继续，请输入 YES 后按回车  ')).trim()!=='YES'){input.close();process.exit(0)}
if(!preflight&&(!exists||reset)){
  const {logins,config}=bootstrap(target,old)
  console.log('请分别保存以下账号，客户只需要甲方验收账号。不要转发整个窗口的截图。')
  for(const [role,name,pw] of logins)console.log(role+'    账号 '+name+'    密码 '+pw)
  console.log('关闭窗口后不再显示。可用管理员账号在用户管理中重置其他账号的密码。')
  await input.question('保存好密码后按回车继续  ')
  writeFileSync(file,JSON.stringify(config),{mode:0o600})
}
input.close()
// Use a clean directory: an unrelated .netlify/state.json in a parent must not redirect a deploy.
const baseTemp=realpathSync(tmpdir())
const staging=mkdtempSync(join(baseTemp,'review-deploy-'))
function run(program,args){
  const env={...process.env}
  delete env.NETLIFY_SITE_ID
  if(program==='node')program=process.execPath
  if(process.platform==='win32'&&['npm','npx'].includes(program)){
    const cli=join(dirname(process.execPath),'node_modules','npm','bin',program+'-cli.js')
    if(!existsSync(cli))throw Error('未找到 npm。请使用 Node.js 官方安装包安装 Node.js 24 LTS。')
    args=[cli,...args]
    program=process.execPath
  }
  const result=spawnSync(program,args,{cwd:staging,stdio:'inherit',env})
  if(result.error)throw result.error
  if(result.status!==0)throw Error('命令未完成，请查看上方提示。')
}
try{
  for(const path of ['package.json','package-lock.json','netlify.toml','netlify','private','public','server','console','samples','scripts/sample-images.mjs','scripts/bundle.mjs','scripts/check.mjs','scripts/first-run.mjs','test.mjs']){
    cpSync(path,join(staging,path),{recursive:true})
  }
  run('npm',['ci','--no-audit','--no-fund'])
  run('npm',['run','build'])
  run('node',['test.mjs'])
  const cli=['--yes','--package=netlify-cli@27.33.0','--','netlify']
  if(preflight){
    run('npx',[...cli,'--version'])
    console.log('预检完成。未创建账号、未登录、未发布。')
  }else{
  run('npx',[...cli,'login'])
  run('npx',[...cli,'deploy','--prod','--no-build','--dir','public','--functions','netlify/functions',linked?'--site':'--site-name',target])
  const config=JSON.parse(readFileSync(file,'utf8'))
  writeFileSync(file,JSON.stringify({...config,deployed:true}),{mode:0o600})
  console.log('部署结束。请保留此目录，后续更新在同一目录运行。')
  const base='https://'+target+'.netlify.app'
  console.log('请以上方 Production URL 为准。预期地址 '+base)
  let ok=false
  for(let i=0;i<4&&!ok;i++){
    try{
      const res=await fetch(base+'/.netlify/functions/api',{redirect:'error',signal:AbortSignal.timeout(6000)})
      const result=await res.json()
      const page=await fetch(base,{redirect:'error',signal:AbortSignal.timeout(6000)})
      const image=await fetch(base+'/.netlify/functions/api?pid=sample&img=feedback01',{redirect:'error',signal:AbortSignal.timeout(6000)})
      ok=res.status===401&&result.demo===false&&image.status===401&&page.ok&&(await page.text()).includes('data-app-id="accord-review"')
    }catch{}
    if(!ok)await new Promise(r=>setTimeout(r,2500))
  }
  console.log(ok?'已验证首页可用，未登录不能读取清单和原图。请登录后再把地址发给客户。':'线上检查未通过，请核对 Production URL 和函数日志，先不要发给客户。')
  }
}finally{
  // An npm or CLI helper can briefly hold the directory open on Windows.
  try{
    if(realpathSync(staging)!==staging||dirname(staging)!==baseTemp||!/^review-deploy-[a-zA-Z0-9]{6}$/.test(basename(staging)))throw Error('unexpected staging path')
    await rm(join(staging,file),{force:true})
    if(process.platform==='win32')await new Promise(resolve=>setTimeout(resolve,900))
    await rm(staging,{recursive:true,force:true,maxRetries:8,retryDelay:250})
  }catch(err){
    console.warn('临时目录未完全清除，请在文件释放后清理该目录。'+staging+' ('+(err.code||err.message)+')')
  }
}
