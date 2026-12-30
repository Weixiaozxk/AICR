import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync,execFileSync} from 'node:child_process'
import {mkdtempSync,readFileSync,rmSync,existsSync,writeFileSync,mkdirSync,symlinkSync} from 'node:fs'
import {workflow,configure} from './pipeline.mjs'
import {plan,execute} from './local-ci.mjs'
import {environment,locate} from './environment.mjs'
import {folderPlan,focus} from './folder.mjs'
import {remoteCommand,deliver} from './delivery.mjs'

test('独立文件夹识别 Linux 与 MCU，排除隐藏、二进制及未勾选文件',t=>{
  const repo=mkdtempSync(join(tmpdir(),'no-git-'))
  t.after(()=>rmSync(repo,{recursive:true,force:true}))
  writeFileSync(join(repo,'led.c'),'#include <linux/module.h>')
  writeFileSync(join(repo,'startup_board.S'),'reset_handler:')
  writeFileSync(join(repo,'.private.h'),'hidden')
  writeFileSync(join(repo,'invalid.c'),Buffer.from([255]))
  const full=folderPlan({repo})
  assert.equal(full.info.profile,'both')
  assert.equal(full.info.all.length,2)
  assert.deepEqual(full.info.skipped,['invalid.c'])
  const part=folderPlan({repo,selected:['led.c']})
  assert.equal(part.info.profile,'linux')
  assert.ok(!part.batches.join('').includes('reset_handler'))
  assert.match(focus('both'),/DMA/)
  assert.match(focus('both'),/RTOS/)
  assert.equal(folderPlan({repo,selected:['startup_board.S']}).info.profile,'mcu')
  assert.notEqual(part.info.id,folderPlan({repo,mode:'mcu',selected:['led.c']}).info.id)
  writeFileSync(join(repo,'led.c'),'changed')
  assert.notEqual(full.info.id,folderPlan({repo}).info.id)
})

test('大文件按行分批并保留原始位置',t=>{
  const repo=mkdtempSync(join(tmpdir(),'chunks-'))
  t.after(()=>rmSync(repo,{recursive:true,force:true}))
  writeFileSync(join(repo,'驱动.c'),'int value;\n'.repeat(17000))
  const {batches}=folderPlan({repo})
  assert.ok(batches.length>1)
  let next=1
  for(const b of batches){
    assert.ok(Buffer.byteLength(b)<=80000)
    for(const line of anchors(b).get('驱动.c'))assert.equal(line,next++)
  }
  assert.equal(next,17001)
})

test('交付拒绝未确认、路径穿越和无效目标，临时文件及时清理',async()=>{
  const input={target:'github',name:'app.zip',repo:'example/app',tag:'v1'}
  const data=Buffer.from('test')
  await assert.rejects(deliver(input,data),/确认/)
  assert.throws(()=>remoteCommand({...input,name:'../app.zip'}))
  assert.throws(()=>remoteCommand({...input,tag:'--help'}))
  assert.throws(()=>remoteCommand({...input,target:'ssh',host:'-o',dir:'/tmp'}))
  const [exe,args]=remoteCommand({...input,target:'server',host:'user@dev',dir:'/srv/files'})
  assert.equal(exe,'scp')
  assert.match(args.at(-1),/^user@dev:\/srv\/files\/.*-app.zip$/)
  assert.ok(args.includes('StrictHostKeyChecking=yes'))
  let staging
  await deliver({...input,confirm:true},data,async(tool,argv,{cwd})=>{
    staging=cwd
    assert.equal(tool,'gh')
    assert.equal(argv.includes('--clobber'),false)
    assert.deepEqual(readFileSync(join(cwd,input.name)),data)
  })
  assert.ok(staging&&!existsSync(staging))
})

test('缺少 CLI 时只报告未找到，不尝试安装或登录',async()=>{
  const env=await environment(()=>undefined,()=>assert.fail('不应执行命令'))
  assert.equal(env.codex.state,'missing')
  assert.equal(env.git.state,'missing')
})
test('环境检查只执行版本和登录状态查询，不返回原始输出',async()=>{
  for(const [ok,text,expected] of [[true,'Logged in using ChatGPT','ready'],[false,'Not logged in','signedOut'],[false,'Could not find home directory','unknown']]){
    const calls=[]
    const env=await environment(name=>name,async (name,args)=>{
      calls.push([name,...args].join(' '))
      if(args[0]==='--version')return {ok:true,text:name==='git'?'git version 2.50.0.windows.1':'codex-cli 0.123.0'}
      return {ok,text:text+'\nprivate-output'}
    })
    assert.deepEqual(calls.sort(),['codex --version','codex login status','git --version'])
    assert.equal(env.codex.login,expected)
    assert.equal(JSON.stringify(env).includes('private-output'),false)
  }
})
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {loadRules,anchors,summarize} from './review.mjs'

const rules=loadRules()
function localFixture(t,body=''){
  const dir=mkdtempSync(join(tmpdir(),'local-ci-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  writeFileSync(join(dir,'sum.test.js'),'require("node:test")("sum",()=>{'+body+'})')
  writeFileSync(join(dir,'.env'),'test-only')
  return {dir,state:{status:[],logs:['','','','']}}
}
test('本地 CI 不需要 Git，排除隐藏文件并生成 ZIP',async t=>{
  const {dir,state}=localFixture(t)
  const p=plan(dir)
  assert.deepEqual([...p.files.keys()],['sum.test.js'])
  writeFileSync(join(dir,'extra.js'),'// changed')
  assert.notEqual(plan(dir).info.id,p.info.id)
  const out=await execute(p,state,async()=>({score:100,pass:true}))
  assert.equal(out.data.readUInt32LE(),0x04034b50)
  assert.equal(out.data.includes('.env'),false)
  assert.deepEqual(state.status,['pass','pass','pass','pass'])
})
test('测试失败则不调用 AI，不打包',async t=>{
  const {dir,state}=localFixture(t,'throw Error("failure")')
  await assert.rejects(execute(plan(dir),state,()=>assert.fail()))
  assert.deepEqual(state.status,['pass','fail','skipped','skipped'])
})
test('AI 拒绝或执行失败均阻断打包',async t=>{
  for(const review of [async()=>({pass:false,score:70}),async()=>{throw Error('not logged in')}]){
    const {dir,state}=localFixture(t)
    await assert.rejects(execute(plan(dir),state,review))
    assert.deepEqual(state.status,['pass','pass','fail','skipped'])
  }
})
test('本地 CI 预览识别 Python 与 npm 项目',t=>{
  const {dir}=localFixture(t)
  writeFileSync(join(dir,'test_price.py'),'def test_zero(): assert 0 == 0')
  assert.ok(plan(dir).py)
  writeFileSync(join(dir,'package.json'),'{"scripts":{"build":"node build.js","test":"node --test"}}')
  assert.ok(plan(dir).build)
})
function fixture(t){
  const repo=mkdtempSync(join(tmpdir(),'aicr-project-'))
  t.after(()=>rmSync(repo,{recursive:true,force:true}))
  execFileSync('git',['init','-q'],{cwd:repo})
  return repo
}
test('检测仓库并预览配置，写入时不覆盖原文件',t=>{
  const repo=fixture(t)
  execFileSync('git',['remote','add','origin','git@github.com:example/shop.git'],{cwd:repo})
  writeFileSync(join(repo,'package.json'),'{}')
  writeFileSync(join(repo,'package-lock.json'),'{}')
  const preview=configure({repo})
  assert.equal(preview.slug,'example/shop')
  assert.equal(preview.type,'npm')
  assert.ok(!existsSync(join(repo,'.github')))
  const result=configure({repo,delivery:true,install:true})
  const file=join(repo,'.github/workflows/aicr-checks.yml')
  assert.equal(readFileSync(file,'utf8'),result.yaml)
  assert.throws(()=>configure({repo,install:true}),/已存在/)
  assert.equal(readFileSync(file,'utf8'),result.yaml)
})
test('拒绝跨目录写入配置',t=>{
  const repo=fixture(t)
  const target=join(repo,'other')
  mkdirSync(target)
  symlinkSync(target,join(repo,'.github'),process.platform==='win32'?'junction':'dir')
  assert.throws(()=>configure({repo,install:true}),/普通目录/)
  assert.ok(!existsSync(join(target,'workflows')))
})
test('各模板使用只读权限，交付仅按需启用',()=>{
  for(const type of ['npm','python','node','basic']){
    assert.match(workflow(type),/contents: read/)
    assert.doesNotMatch(workflow(type),/upload-artifact|secrets\./)
  }
  assert.match(workflow('python',true),/--wheel/)
  assert.match(workflow('npm',true),/npm run build/)
  assert.throws(()=>workflow('basic',true))
  assert.throws(()=>workflow('unknown'))
})
const files=anchors('diff --git a/a b/a\n--- a/a\n+++ b/a\n@@ -1 +1,3 @@\n x\n+y\n+z')
const issue={rule:'QA-01',path:'a',line:1,risk:'缺回归测试',fix:'覆盖零值'}
function run(...findings){
  return summarize(rules,files,{correctness:{findings:[]},security:{findings:[]},testing:{findings}})
}
test('空结果与缺席角色分开处理',()=>{
  assert.equal(run().score,100)
  assert.throws(()=>summarize(rules,files,{}))
})
test('相同规则同一行只扣一次',()=>assert.equal(run(issue,issue).score,90))
test('80 分通过，70 分阻断',()=>{
  const second={...issue,line:2}
  assert.equal(run(issue,second).pass,true)
  assert.equal(run(issue,second,{...issue,line:3}).pass,false)
})
test('越界或跨角色引用规则均阻断',()=>{
  assert.throws(()=>run({...issue,line:4}))
  assert.throws(()=>run({...issue,rule:'SEC-01'}))
})
test('拒绝无文本块的补丁',()=>assert.throws(()=>anchors('diff --git a/a b/a\nBinary files differ')))
test('删除文件保留原路径',()=>{
  assert.ok(anchors('diff --git a/a b/a\n--- a/a\n+++ /dev/null\n@@ -1 +0,0 @@\n-x').get('a').has(1))
})

test('离线命令阻断 P1 并生成行号标注',t=>{
  const cwd=mkdtempSync(join(tmpdir(),'aicr-cli-'))
  t.after(()=>rmSync(cwd,{recursive:true,force:true}))
  const script=fileURLToPath(new URL('./review.mjs',import.meta.url))
  const result=spawnSync(process.execPath,[script,'--demo'],{cwd,encoding:'utf8',timeout:60000})
  assert.ifError(result.error)
  assert.equal(result.status,1,result.stderr)
  const read=name=>JSON.parse(readFileSync(join(cwd,'.aicr',name),'utf8'))
  assert.equal(read('report.json').score,70)
  assert.equal(read('quality.json')[0].location.lines.begin,1)
})

test('中英文 README 能互相切换，命令一致且本地链接有效',()=>{
  const root=new URL('../',import.meta.url)
  const files=['README.md','README.en.md']
  const blocks=files.map((name,i)=>{
    const md=readFileSync(new URL(name,root),'utf8')
    assert.ok(md.slice(0,150).includes(']('+files[1-i]+')'))
    for(const [,path] of md.matchAll(/\]\(([^)]+)\)/g)){
      if(!/^https?:/.test(path))assert.ok(existsSync(new URL(path,root)),path)
    }
    return md.match(/```sh[\s\S]*?```/g)
  })
  assert.equal(blocks[0].length,2)
  assert.deepEqual(blocks[0],blocks[1])
})

test('Windows 双击启动时回退到桌面工具，忽略失效目录且优先使用 PATH',t=>{
  const root=mkdtempSync(join(tmpdir(),'tool path-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  const env={LOCALAPPDATA:root,USERPROFILE:root,PATH:'.'}
  const bin=join(root,'OpenAI','Codex','bin')
  function file(dir,name){
    mkdirSync(dir,{recursive:true})
    const path=join(dir,name+'.exe')
    writeFileSync(path,'',{mode:0o755})
    return path
  }
  file(join(bin,'other'),'codex')
  mkdirSync(join(bin,'0123456789abcdef'))
  assert.equal(locate('codex',env,true),undefined)
  const codex=file(join(bin,'abcdef1234567890'),'codex')
  const git=file(join(root,'.cache','codex-runtimes','codex-primary-runtime','dependencies','native','git','cmd'),'git')
  assert.equal(locate('codex',env,true),codex)
  assert.equal(locate('git',env,true),git)
  env.PATH=root
  const first=file(root,'codex')
  assert.equal(locate('codex',env,true),first)
})
