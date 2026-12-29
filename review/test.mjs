import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdtempSync,readFileSync,rmSync,existsSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {loadRules,anchors,summarize} from './review.mjs'

const rules=loadRules()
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
