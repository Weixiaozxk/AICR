import {executable} from './environment.mjs'
import {isAbsolute,join} from 'node:path'
import {lstatSync,realpathSync,mkdirSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'

const filename='aicr-checks.yml'
const tasks={
  npm:`      - uses: actions/setup-node@v4
        with:
          node-version: 24
      - run: npm ci
      - run: npm test`,
  python:`      - uses: actions/setup-python@v5
        with:
          python-version: '3.12'
      - run: |
          if [ -f requirements.txt ]; then python -m pip install -r requirements.txt; fi
          python -m pip install pytest
      - run: python -m pytest`,
  node:`      - uses: actions/setup-node@v4
        with:
          node-version: 24
      - run: node --test`,
  basic:`      - name: Check for unresolved merge markers
        run: |
          if git grep -nE '^(<<<<<<< |>>>>>>> )' -- .; then
            exit 1
          else
            test "$?" = 1
          fi`
}

export function workflow(type,delivery=false){
  if(!Object.hasOwn(tasks,type))throw Error('请选择有效模板')
  if(delivery && !['npm','python'].includes(type))throw Error('此模板仅支持检查')
  const build=type==='npm'?'npm run build':'python -m pip install build && python -m build --wheel'
  return `name: AICR checks
on:
  push:
  pull_request:
  workflow_dispatch:
permissions:
  contents: read
jobs:
  verify:
    runs-on: ubuntu-latest
    timeout-minutes: 20
    steps:
      - uses: actions/checkout@v4
        with:
          persist-credentials: false
${tasks[type]}
`+(delivery?`      - name: Build
        run: ${build}
      - uses: actions/upload-artifact@v4
        if: github.event_name != 'pull_request'
        with:
          name: build
          path: dist/
          if-no-files-found: error
          retention-days: 7
`:'')
}

export function inspect(repo){
  if(typeof repo!=='string'||!isAbsolute(repo)||repo.startsWith('\\\\'))throw Error('请选择本机项目的绝对路径')
  let root
  try{root=realpathSync(repo)}catch{throw Error('未找到项目目录')}
  const git=(...args)=>execFileSync(executable('git'),args,{cwd:root,encoding:'utf8',windowsHide:true,timeout:6000,stdio:['ignore','pipe','ignore']}).trim()
  try{
    if(git('rev-parse','--show-prefix') || git('rev-parse','--is-inside-work-tree')!=='true')throw Error()
  }catch{throw Error('请选择 Git 仓库根目录，并确认已安装 Git')}
  let slug=''
  try{
    const remote=git('config','--get','remote.origin.url')
    slug=remote.match(/^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([\w.-]+\/[\w.-]+?)\/?$/i)?.[1].replace(/\.git$/i,'')||''
    if(slug.split('/').some(p=>p==='.'||p==='..'))slug=''
  }catch{}
  const file=name=>lstatSync(join(root,name),{throwIfNoEntry:false})?.isFile()
  const type=file('package-lock.json')&&file('package.json')?'npm':
    ['requirements.txt','pyproject.toml','pytest.ini','setup.py'].some(file)?'python':'basic'
  return {root,slug,type}
}

export function configure({repo,type,delivery,install=false}){
  const project=inspect(repo)
  const yaml=workflow(type||project.type,delivery)
  let parent=project.root
  for(const part of ['.github','workflows']){
    parent=join(parent,part)
    if(install){
      try{mkdirSync(parent)}catch(e){if(e.code!=='EEXIST')throw e}
    }
    const stat=lstatSync(parent,{throwIfNoEntry:false})
    if(stat && (!stat.isDirectory()||stat.isSymbolicLink()))throw Error('配置目录不是普通目录，请手动检查')
  }
  const path=join(parent,filename)
  const exists=!!lstatSync(path,{throwIfNoEntry:false})
  if(install){
    if(exists)throw Error('配置已存在，已保留原文件')
    writeFileSync(path,yaml,{flag:'wx'})
  }
  return {...project,type:type||project.type,yaml,exists:exists||install}
}
