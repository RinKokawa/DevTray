<script setup lang="ts">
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
<header><div><small>DevTray</small><h1>{{editing?'服务设置':'本地服务'}}</h1></div><button v-if="!editing" @click="edit()">＋ 添加服务</button></header>
<p v-if="error" role="alert">{{error}}</p>
<form v-if="editing" @submit.prevent="save">
<label>服务名称<input required v-model.trim="draft.name" placeholder="pi-web"></label>
<label>启动命令<input required v-model.trim="draft.command" placeholder="npm run dev"></label>
<label>工作目录<span><input required v-model.trim="draft.cwd"><button type="button" @click="act(async()=>{draft.cwd=await api.folder()||draft.cwd})">浏览</button></span></label>
<label>网页地址（可选）<input type="url" v-model.trim="draft.url" placeholder="http://localhost:3000"></label>
<footer><button type="button" @click="editing=false">取消</button><button class="accent">保存</button></footer>
</form>
<template v-else>
<p v-if="!services.length">还没有服务。添加常用的启动命令，就能在这里管理。</p>
<article v-for="s in services" :key="s.id">
<section><strong>{{s.name}}</strong><small :class="{live:s.status==='运行中'}">{{s.status}}</small></section>
<code :title="s.command">{{s.command}}</code>
<nav><button :disabled="s.status==='停止中'" @click="act(()=>s.status==='运行中'?api.stop(s.id):api.start(s.id))">{{s.status==='运行中'?'停止':'启动'}}</button>
<button v-if="s.url" :disabled="!s.ready" @click="act(()=>api.open(s.id))">打开网页</button>
<button @click="logs(s.id)">日志</button><button :disabled="['运行中','停止中'].includes(s.status)" @click="edit(s)">编辑</button></nav>
<pre v-if="selected===s.id">{{output||'暂无输出'}}</pre>
</article></template>
</main></template>
<style>
*{box-sizing:border-box}body{font:14px "Segoe UI","Microsoft YaHei",sans-serif;color:#25354a;background:#f7f8fa}main{padding:22px}header,section,nav,footer,label span{display:flex;align-items:center;gap:8px}header,section{justify-content:space-between}header{margin-bottom:18px}h1{font-size:22px;margin:2px 0}small,code{color:#59687c}article,form{background:white;border:1px solid #d8dfe7;border-radius:8px;padding:14px;margin-bottom:8px}strong{overflow-wrap:anywhere}.live{color:#167145}button,input{font:inherit;border:1px solid #c5ced8;border-radius:5px;padding:5px 10px;background:white}button{cursor:pointer}button:hover:enabled,.accent{background:#e7eff9}button:disabled{opacity:.45;cursor:default}code{display:block;margin:6px 0 12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}label{display:grid;gap:4px;margin-bottom:12px}input{width:100%;min-width:0}footer{justify-content:flex-end}pre{background:#1b2837;color:#e1e9f3;padding:10px;max-height:200px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere}p[role=alert]{color:#9f382c;overflow-wrap:anywhere}
</style>
