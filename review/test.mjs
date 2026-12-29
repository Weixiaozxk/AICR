import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync,execFileSync} from 'node:child_process'
import {mkdtempSync,readFileSync,rmSync,existsSync,writeFileSync,mkdirSync,symlinkSync} from 'node:fs'
import {workflow,configure} from './pipeline.mjs'
import {plan,execute} from './local-ci.mjs'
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
