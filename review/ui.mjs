import http from 'node:http'
import {readFileSync,mkdtempSync,rmSync,realpathSync} from 'node:fs'
import {join,isAbsolute,basename} from 'node:path'
import {tmpdir} from 'node:os'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {fileURLToPath} from 'node:url'
import {loadRules,summarize,reviewBatches} from './review.mjs'
import {folderPlan,focus} from './folder.mjs'
import {deliver} from './delivery.mjs'
import {configure} from './pipeline.mjs'
import {environment,executable} from './environment.mjs'
import {plan,execute} from './local-ci.mjs'
import {randomUUID} from 'node:crypto'

const run=promisify(execFile)
const desktop=process.argv.includes('--desktop')
let origin
const script=fileURLToPath(new URL('review.mjs',import.meta.url))
const samples=[
  ['correctness','COR-01','src/cart/total.ts',42,'订单金额为零时错误地返回默认价格','改用空值合并运算符，保留合法的零金额。','return total || 99','return total ?? 99'],
  ['testing','QA-01','tests/cart.test.ts',28,'缺少优惠券全额抵扣的回归测试','添加抵扣后应付金额为 0 的断言。'],
  ['testing','QA-01','src/cart/discount.ts',16,'折扣计算缺少小数舍入边界用例','对 19.99 元打九折的结果按分断言。']
]
function demo(){
  const results={correctness:{findings:[]},security:{findings:[]},testing:{findings:[]}}
  const files=new Map()
  for(const [role,rule,path,line,risk,fix,before,after] of samples){
    files.set(path,new Set([line]))
    results[role].findings.push({rule,path,line,risk,fix,before,after})
  }
  return {demo:true,name:'shop-service',base:'main',head:'feature/cart-discount',...summarize(loadRules(),files,results)}
}
let busy=false
let job,artifact,preview
let folderId,folderJob,transferring=false
async function review({repo,base,head,scope}){
  if(scope==='latest'){base='HEAD~1';head='HEAD'}
  if(scope==='all'){base='全部已提交文件';head='HEAD'}
  if(!isAbsolute(repo)||!base||!head||[base,head].some(x=>typeof x!=='string'||x.startsWith('-')||/\s/.test(x))) throw Error('请输入绝对路径和有效的 Git 版本')
  let cwd
  try{cwd=realpathSync(repo)}catch{throw Error('找不到仓库目录，请检查路径和读取权限。')}
  const dir=mkdtempSync(join(tmpdir(),'review-ui-'))
  try{
    const git=async (...args)=>(await run(executable('git'),args,{cwd,timeout:10000,windowsHide:true})).stdout.trim()
    const ref=x=>git('rev-parse','--verify','--end-of-options',x+'^{commit}')
    const end=await ref(head).catch(()=>{throw Error('未找到待审提交，请确认已安装 Git，并已在仓库中提交代码。')})
    const start=scope==='all'?'--snapshot':await ref(base).then(x=>git('merge-base',x,end)).catch(()=>{
      throw Error(scope==='latest'?'最近一次改动需要至少两次提交。首次提交可选“全部已提交文件”。':'找不到对比版本或共同祖先，请检查分支。')
    })
    if(start===end) throw Error('没有新增提交，请检查对比版本。')
    try{
      await run(process.execPath,[script,start,end],{cwd:dir,windowsHide:true,timeout:330000,env:{...process.env,AICR_REPO:cwd}})
    }catch(e){if(e.code!==1) throw Error(e.stderr?.trim()||'评审执行失败')}
    const report=JSON.parse(readFileSync(join(dir,'.aicr/report.json'),'utf8'))
    if(!Number.isInteger(report.score)) throw Error('报告不完整，请检查 Codex CLI')
    return {...report,name:basename(cwd),base,head}
  }finally{rmSync(dir,{recursive:true,force:true})}
}
const server=http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'")
  if('http://'+req.headers.host!==origin){res.writeHead(403).end();return}
  const send=(code,data)=>res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'}).end(JSON.stringify(data))
  try{
    if(req.url==='/product.css'&&req.method==='GET')return res.writeHead(200,{'Content-Type':'text/css; charset=utf-8'}).end(readFileSync(new URL('product.css',import.meta.url)))
    if(req.url==='/'&&req.method==='GET') return res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(readFileSync(new URL('index.html',import.meta.url)))
    if(req.url==='/pipeline.js'&&req.method==='GET')return res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'}).end(readFileSync(new URL('pipeline.js',import.meta.url)))
    if(req.url==='/init')return send(200,{rules:loadRules(),demo:demo(),cwd:desktop?'':process.cwd(),picker:process.platform==='win32'})
    if(req.url==='/workspace.js'&&req.method==='GET')return res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'}).end(readFileSync(new URL('workspace.js',import.meta.url)))
    if(req.method!=='POST'||req.headers.origin!==origin)return send(403,{error:'请求无效'})
    if(req.url==='/deliver'&&req.headers['content-type']==='application/octet-stream'){
      if(transferring)return send(409,{error:'正在交付其他文件'})
      transferring=true
      try{
        const options=JSON.parse(decodeURIComponent(req.headers['x-aicr-target']))
        let length=0
        const chunks=[]
        for await(const part of req){
          length+=part.length
          if(length>100*1024*1024)throw Error('文件超过 100 MB')
          chunks.push(part)
        }
        return send(200,await deliver(options,Buffer.concat(chunks)))
      }finally{transferring=false}
    }
    if(!['/environment','/run','/pipeline','/folder','/plan','/start','/status','/package','/scan','/review-folder','/progress'].includes(req.url)||req.headers['content-type']!=='application/json')return send(403,{error:'请求无效'})
    if(req.url==='/environment')return send(200,await environment())
    let body=''
    for await(const chunk of req.setEncoding('utf8')){body+=chunk;if(body.length>1024*1024)throw Error('请求过长')}
    if(req.url==='/progress'){
      if(!folderJob||JSON.parse(body).token!==folderJob.token)return send(404,{error:'任务已失效'})
      return send(200,folderJob)
    }
    if(req.url==='/scan'||req.url==='/review-folder'){
      if(busy)return send(409,{error:'已有任务运行中'})
      const input=JSON.parse(body)
      const {info,batches}=folderPlan(input)
      if(req.url==='/scan'){folderId=info.id;return send(200,info)}
      if(input.consent!==true||input.id!==folderId||input.id!==info.id)throw Error('内容或范围已变化，请重新扫描')
      if(!info.count||info.count>8)throw Error('请选择 1 至 8 批源码')
      folderId=null;busy=true
      const state=folderJob={token:randomUUID(),done:false,current:0}
      send(200,{token:state.token})
      reviewBatches(batches,i=>{state.current=i},focus(info.profile))
        .then(report=>{state.report={...report,name:info.name,head:'文件夹快照',base:info.label,profile:info.profile,files:info.names,range:['folder',info.id]}})
        .catch(e=>{state.error=e.message}).finally(()=>{state.done=true;busy=false})
      return
    }
    if(req.url==='/status'||req.url==='/package'){
      if(!job||JSON.parse(body).token!==job.token)return send(404,{error:'本次任务已失效'})
      if(req.url==='/status')return send(200,job)
      if(!artifact)return send(404,{error:'尚无可用产物'})
      return res.writeHead(200,{'Content-Type':'application/octet-stream'}).end(artifact.data)
    }
    if(req.url==='/plan'||req.url==='/start'){
      if(busy)return send(409,{error:'已有任务运行中'})
      const {repo,id,consent}=JSON.parse(body)
      const p=plan(repo)
      if(req.url==='/plan'){
        preview=p.info.id
        return send(200,{...p.info,files:[...p.files.keys()]})
      }
      if(consent!==true||preview!==id||p.info.id!==id)throw Error('项目已变化，请重新检测并确认范围')
      preview=null;busy=true;artifact=null
      job={token:randomUUID(),status:Array(4).fill('waiting'),logs:Array(4).fill(''),done:false}
      send(200,{token:job.token})
      execute(p,job).then(out=>{artifact=out;job.download=out.name})
        .catch(e=>{job.error=e.message}).finally(()=>{job.done=true;busy=false})
      return
    }
    if(req.url==='/pipeline')return send(200,configure(JSON.parse(body)))
    if(req.url==='/folder'){
      if(process.platform!=='win32')throw Error('请粘贴项目绝对路径')
      const command='[Console]::OutputEncoding=[Text.Encoding]::UTF8; Add-Type -AssemblyName System.Windows.Forms; $d=New-Object System.Windows.Forms.FolderBrowserDialog; $d.ShowNewFolderButton=$false; if($d.ShowDialog() -eq "OK"){[Console]::Write($d.SelectedPath)}'
      const result=await run(join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe'),['-NoProfile','-STA','-Command',command],{windowsHide:true,timeout:120000})
      return send(200,{path:result.stdout.trim()})
    }
    if(busy)return send(409,{error:'已有评审运行中'})
    busy=true
    try{send(200,await review(JSON.parse(body)))}finally{busy=false}
  }catch(e){send(400,{error:e.message.slice(0,500)})}
})
server.listen(desktop?0:4317,'127.0.0.1',()=>{
  origin='http://127.0.0.1:'+server.address().port
  console.log(origin)
})
if(desktop) process.stdin.resume().on('end',()=>process.exit())
