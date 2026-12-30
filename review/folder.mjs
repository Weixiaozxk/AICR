import {isAbsolute,dirname,basename,join} from 'node:path'
import {realpathSync,readdirSync,readFileSync,statSync} from 'node:fs'
import {createHash} from 'node:crypto'

const ignore=/^(?:\.|node_modules$|__pycache__$|venv$|dist$|coverage$|build$|target$|out$|secrets?(?:\.|$)|credentials?(?:\.|$))/i
const code=/^(?:Makefile|Kconfig|Kbuild|CMakeLists\.txt)$|\.(?:c|h|cc|cpp|hpp|cxx|hxx|inc|inl|s|asm|ld|lds|sct|dts|dtsi|overlay|sh|bash|mk|cmake|rs|go|java|kt|swift|v|sv|vh|svh|vhd|vhdl|[cm]?[jt]sx?|py|vue|svelte|html|css|ps1|cs|rb|php|lua|sql)$/i

export const profiles={
  general:'通用代码',
  linux:'Linux 系统与驱动',
  mcu:'MCU 与 RTOS',
  both:'Linux + MCU'
}
export function focus(mode){
  if(!Object.hasOwn(profiles,mode))throw Error('评审模式无效')
  const parts=['评审完整文件快照或其分段，行号使用 @@ 新版绝对位置。不限于新增缺陷。仅按本角色规则报告，不能假定缺少上下文等于缺陷。']
  if(mode==='linux'||mode==='both')parts.push('Linux 专项：检查进程与线程同步、文件描述符与错误路径，驱动 probe/remove 和卸载时回收、IRQ 上下文睡眠、锁顺序、DMA 映射与释放、用户指针及长度校验、设备树和电源管理。测试关注并发卸载、失败注入和挂起恢复。')
  if(mode==='mcu'||mode==='both')parts.push('MCU 专项：检查寄存器读改写与位操作、ISR 和主循环共享状态、原子性、RTOS 中断 API 与任务阻塞、计数器回绕、看门狗、Flash 掉电恢复、栈与缓冲区边界。测试关注超时、掉电和中断重入。')
  parts.push('不得推测寄存器语义、硬件时序、芯片参数或缺失手册，不宣称实际编译、运行或符合标准。')
  return parts.join('\n')
}

export function folderPlan({repo,mode='auto',selected}){
  if(typeof repo!=='string'||!isAbsolute(repo)||repo.startsWith('\\\\'))throw Error('请选择本机源码目录')
  const root=realpathSync(repo)
  if(dirname(root)===root)throw Error('请选择项目子目录')
  const all=[], skipped=[]
  const wanted=selected===undefined?null:new Set(selected)
  const hash=createHash('sha256').update(root)
  let linux=false,mcu=false,chunk='',total=0
  const batches=[],names=[]
  function append(part){
    if(Buffer.byteLength(part)>80000)throw Error('存在过长的单行源码，请排除该文件')
    if(Buffer.byteLength(chunk)+Buffer.byteLength(part)>80000){
      batches.push(chunk);chunk=''
    }
    chunk+=part
  }
  function walk(dir,prefix){
    for(const entry of readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){
      const name=prefix+entry.name,path=join(dir,entry.name)
      if(entry.isSymbolicLink()||ignore.test(entry.name)||/[\x00-\x1f\\]/.test(name))continue
      if(entry.isDirectory()){walk(path,name+'/');continue}
      if(!entry.isFile()||!code.test(entry.name))continue
      if(all.length+skipped.length>=5000)throw Error('超过 5000 个文件，请选择子目录')
      const size=statSync(path).size
      if(!size||size>2000000){skipped.push(name);continue}
      if((total+=size)>50000000)throw Error('源码超过 50 MB，请缩小目录')
      let text
      try{text=new TextDecoder('utf8',{fatal:true}).decode(readFileSync(path))}
      catch(e){if(e.code!=='ERR_ENCODING_INVALID_ENCODED_DATA')throw e;skipped.push(name);continue}
      if(text.includes('\0')||Buffer.byteLength(name)>1024){skipped.push(name);continue}
      const lines=text.replace(/\r?\n$/,'').split(/\r?\n/)
      if(lines.some(line=>Buffer.byteLength(line)>74000)){skipped.push(name);continue}
      all.push(name)
      if(wanted&&!wanted.has(name))continue
      names.push(name)
      linux ||= /(?:^|\/)(Kbuild|Kconfig|drivers\/|kernel\/)|\.dtsi?$/i.test(name)||/#\s*include\s*[<"]linux\/|module_init\s*\(|\bepoll_wait\s*\(/.test(text)
      mcu ||= /(?:stm32|freertos|cmsis|startup_|\.sct$|\.ld$)/i.test(name)||/\b(?:HAL_Init|xTaskCreate|__disable_irq|[A-Za-z0-9_]+_IRQHandler)\b/.test(text)
      hash.update(JSON.stringify([name,text]))
      let block='',start=1,count=0,bytes=0
      function flush(){
        append('diff --git a/'+name+' b/'+name+'\n--- /dev/null\n+++ b/'+name+'\n@@ -0,0 +'+start+','+count+' @@\n'+block)
        start+=count;block='';count=0;bytes=0
      }
      for(const line of lines){
        const len=Buffer.byteLength(line)+2
        if(count&&bytes+len>74500){flush();batches.push(chunk);chunk=''}
        bytes+=len;block+='+'+line+'\n';count++
      }
      if(count)flush()
    }
  }
  walk(root,'')
  if(chunk)batches.push(chunk)
  const profile=mode==='auto'?(linux?(mcu?'both':'linux'):mcu?'mcu':'general'):mode
  focus(profile)
  const id=hash.update(profile).digest('hex')
  return {batches,info:{id,name:basename(root),all,names,skipped,profile,label:profiles[profile],count:batches.length}}
}
