<script setup lang="ts">
import { AppWindow, Plus, ArrowLeft, Play, Square, ExternalLink, Terminal, Settings2, FolderOpen, Check, Radio, Server, CircleAlert } from "@lucide/vue"
import { onMounted,onUnmounted,ref } from 'vue'
type Service = {id:string,name:string,command:string,cwd:string,url:string,status:string,ready:boolean}
const api = (window as any).trayApi
const services = ref<Service[]>([])
const blank = () => ({id:'',name:'',command:'',cwd:'',url:''})
const draft = ref(blank()), editing = ref(false), selected = ref(''), output = ref(''), error = ref('')
let timer: ReturnType<typeof setInterval>, refreshing=false
async function refresh(){
  if(refreshing) return
  refreshing=true
  try {
    services.value=await api.list()
    const id=selected.value
    if(id){const value=await api.logs(id); if(id===selected.value) output.value=value}
  }finally{refreshing=false}
}
async function act(fn:()=>Promise<unknown>){
  error.value=''
  try{await fn();await refresh()}catch(e){error.value=String(e)}
}
function edit(s?:Service){draft.value=s?{...s}:blank();editing.value=true;error.value=''}
function save(){return act(async()=>{await api.save({...draft.value});editing.value=false})}
function logs(id:string){output.value='';selected.value=selected.value===id?'':id;void refresh()}
onMounted(()=>{void refresh();timer=setInterval(refresh,750)})
onUnmounted(()=>clearInterval(timer))
</script>
<template>
<main>
<header><div class="brand"><span class="mark"><Terminal/></span>DevTray</div><span class="count"><Radio/> {{services.filter(s=>s.status==='运行中').length}} 运行中</span></header>
<div class="heading"><h1>{{ editing ? (draft.id?'编辑服务':'添加服务') : '本地服务' }}</h1>
<button v-if="editing" title="返回列表" aria-label="返回列表" @click="editing=false"><ArrowLeft/></button>
<button v-else class="primary" title="添加服务" aria-label="添加服务" @click="edit()"><Plus/></button></div>
<p v-if="error" role="alert"><CircleAlert/>{{error}}</p>
<form v-if="editing" @submit.prevent="save">
<label>服务名称<input autofocus required v-model.trim="draft.name" placeholder="pi-web"></label>
<label>启动命令<input class="mono" required v-model.trim="draft.command" placeholder="npm run dev"></label>
<label>工作目录<span class="field"><input class="mono" required v-model.trim="draft.cwd"><button type="button" title="选择目录" aria-label="选择目录" @click="act(async()=>{draft.cwd=await api.folder()||draft.cwd})"><FolderOpen/></button></span></label>
<label>网页地址 <small>可选</small><input class="mono" type="url" v-model.trim="draft.url" placeholder="http://localhost:3000"></label>
<button class="save primary"><Check/>保存</button>
</form>
<template v-else>
<div v-if="!services.length" class="empty"><AppWindow/><h2>还没有服务</h2><p>保存常用的启动命令，随时从托盘打开。</p><button class="add" @click="edit()"><Plus/>添加服务</button></div>
<article v-for="s in services" :key="s.id">
<div class="row"><div class="service-icon"><Server/><i :class="{live:s.status==='运行中',bad:s.status==='异常退出'}"/></div>
<div class="identity"><strong :title="s.name">{{s.name}}</strong><code :title="s.command">{{s.command}}</code><small>{{s.status}}</small></div>
<nav><button :title="s.status==='运行中'?'停止':'启动'" :aria-label="s.status==='运行中'?'停止':'启动'" :disabled="s.status==='停止中'" @click="act(()=>s.status==='运行中'?api.stop(s.id):api.start(s.id))"><component :is="s.status==='运行中'?Square:Play"/></button>
<button v-if="s.url" :title="s.url" aria-label="打开网页" :disabled="!s.ready" @click="act(()=>api.open(s.id))"><ExternalLink/></button>
<button title="日志" aria-label="日志" :aria-expanded="selected===s.id" @click="logs(s.id)"><Terminal/></button>
<button title="编辑服务" aria-label="编辑服务" :disabled="['运行中','停止中'].includes(s.status)" @click="edit(s)"><Settings2/></button></nav></div>
<pre v-if="selected===s.id">{{output||'暂无输出'}}</pre>
</article></template>
</main></template>
<style>
:root{font:14px "Segoe UI","Microsoft YaHei",sans-serif;color:#202b3c;background:#f6f7f9}*{box-sizing:border-box}main{padding:0 18px 18px}header,.brand,.count,.heading,.row,nav,.field,button{display:flex;align-items:center}header,.heading{justify-content:space-between}header{height:55px;border-bottom:1px solid #d6dce4}.brand{gap:9px;font-size:18px;font-weight:650;letter-spacing:-.6px}.mark,.service-icon{display:grid;place-items:center}.mark{background:#223b52;color:#b2efc8;width:27px;height:27px;border-radius:7px}.count{gap:6px;color:#516476;font-size:12px}.count svg{width:14px}.heading{margin:17px 0 13px}h1{font-size:17px;margin:0}svg{width:17px;height:17px;stroke-width:1.8}button{justify-content:center;gap:6px;height:30px;min-width:30px;border:0;border-radius:6px;background:transparent;color:#49596a;cursor:pointer}button:hover:enabled,button[aria-expanded=true]{background:#e4edf1;color:#143e56}button:disabled{opacity:.32;cursor:default}button:focus-visible,input:focus-visible{outline:2px solid #307a89;outline-offset:2px}.primary,.add{background:#25465b;color:white}.primary:hover:enabled,.add:hover:enabled{background:#315e75;color:white}
article,form,.empty{background:#fff;border:1px solid #dbe0e6;border-radius:9px}article{margin-bottom:6px}.row{padding:11px 9px;gap:9px}.service-icon{position:relative;width:32px;height:32px;border-radius:7px;background:#eef1f4;color:#516377;flex:none}.service-icon i{position:absolute;width:10px;height:10px;border:2px solid white;border-radius:50%;background:#8290a0;bottom:-1px;right:-1px}.service-icon .live{background:#258458}.service-icon .bad{background:#c6463d}.identity{flex:1;min-width:0;display:grid;gap:2px}.identity strong,code{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.identity small,small{font-size:11px;color:#667383}code,.mono,pre{font-family:Consolas,monospace}code{font-size:12px;color:#5c697a}nav{gap:1px}pre{background:#202b38;color:#e5edf6;margin:0;border-radius:0 0 8px 8px;padding:12px;max-height:170px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere}.empty{text-align:center;padding:28px 12px}.empty>svg{width:32px;height:32px;color:#58748b}h2{font-size:16px;margin:12px 0 5px}.empty p{color:#657282;margin:0 0 16px}.add{margin:auto;padding:0 12px}form{padding:16px}label{display:block;font-weight:550;margin-bottom:13px}.field{gap:4px}input{width:100%;display:block;min-width:0;margin-top:5px;padding:8px;border:1px solid #c7cfd8;border-radius:5px;font:inherit}.save{margin-left:auto;padding:0 12px}[role=alert]{color:#9b352c;overflow-wrap:anywhere}[role=alert] svg{vertical-align:middle;margin-right:6px}
</style>
