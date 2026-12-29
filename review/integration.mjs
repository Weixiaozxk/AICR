import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,writeFileSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {execute,plan} from './local-ci.mjs'

async function example(t,files){
  const root=mkdtempSync(join(tmpdir(),'aicr-integration-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  for(const [name,content] of Object.entries(files))writeFileSync(join(root,name),content)
  const state={logs:['','','',''],status:[]}
  try{
    const out=await execute(plan(root),state,async batches=>{
      assert.ok(batches.length)
      return {score:100,pass:true,findings:[]}
    })
    assert.equal(existsSync(join(root,'dist')),false)
    assert.equal(out.data.readUInt32LE(),0x04034b50)
    return out
  }catch(e){t.diagnostic(JSON.stringify(state.logs));throw e}
}

test('npm build → npm test → ZIP',async t=>{
  const out=await example(t,{
    'package.json':JSON.stringify({scripts:{build:'node build.js',test:'node --test'}}),
    'build.js':"const fs=require('fs');fs.mkdirSync('dist');fs.writeFileSync('dist/main.js','module.exports=42')",
    'main.test.js':"require('node:test')('main',()=>require('node:assert').equal(require('./dist/main'),42))"
  })
  assert.equal(out.name,'build.zip')
  assert.ok(out.data.includes('main.js'))
})

test('Python compileall → pytest → wheel',async t=>{
  const out=await example(t,{
    'pyproject.toml':'[build-system]\nrequires=["setuptools>=68"]\nbuild-backend="setuptools.build_meta"\n[project]\nname="aicr-sample"\nversion="1.0.0"\n[tool.setuptools]\npy-modules=["sample"]\n',
    'sample.py':'def price(): return 42',
    'test_sample.py':'from sample import price\ndef test_price(): assert price()==42'
  })
  assert.match(out.name,/\.whl$/)
  assert.ok(out.data.includes('sample.py'))
})
