const {app, BrowserWindow, Tray, Menu, nativeImage, ipcMain, shell, dialog, screen} = require('electron')
const {spawn, execFile} = require('node:child_process')
const {promisify} = require('node:util')
const fs = require('node:fs')
const path = require('node:path')
const net = require('node:net')
const {randomUUID} = require('node:crypto')
const run = promisify(execFile)
const sessions = new Map()
let choosingFolder = false
let services = [], win, tray, quitting = false, file

function lookup(id) {
  const service = services.find(s => s.id === id)
  if (!service) throw Error('服务不存在')
  return service
}
function persist(next) {
  fs.writeFileSync(file + '.tmp', JSON.stringify(next, null, 2))
  fs.renameSync(file + '.tmp', file)
  services = next
}
function save(input) {
  if (input.id) lookup(input.id)
  if (sessions.get(input.id)?.child) throw Error('请先停止服务')
  const {name, command, cwd, url} = input
  if (!name.trim() || !command.trim() || !fs.statSync(cwd).isDirectory()) throw Error('请填写名称、命令和有效目录')
  if (url && !['http:', 'https:'].includes(new URL(url).protocol)) throw Error('地址须为 HTTP 或 HTTPS')
  const service = {id: input.id || randomUUID(), name, command, cwd, url}
  persist(input.id ? services.map(s => s.id === input.id ? service : s) : [...services, service])
}
function start(id) {
  const s = lookup(id)
  if (quitting || sessions.get(id)?.child) return
  const child = spawn(s.command, {cwd:s.cwd, shell:true, windowsHide:true, stdio:['ignore','pipe','pipe']})
  const state = {child, status:'运行中', output:'', ready:false, stopping:false}
  sessions.set(id,state)
  const append = chunk => { state.output = (state.output + chunk).slice(-65536) }
  for (const stream of [child.stdout,child.stderr]) stream.setEncoding('utf8').on('data',append)
  child.on('error', e => append('\n' + e.message))
  child.once('close', code => {
    state.status = state.stopping || code === 0 ? '已停止' : '异常退出'
    state.child = null
    state.ready = false
    append('\n[退出码 ' + code + ']\n')
  })
}
async function stop(id) {
  const state = sessions.get(id)
  if (!state?.child) return
  if (state.pending) return state.pending
  state.stopping = true
  state.status = '停止中'
  state.pending = run('taskkill.exe',['/pid',String(state.child.pid),'/t','/f'],{windowsHide:true})
    .catch(err => {
      if (state.child) {
        state.stopping = false
        state.status = '运行中'
        throw err
      }
    }).finally(() => { state.pending = null })
  return state.pending
}
function probe(s) {
  const state = sessions.get(s.id)
  if (!s.url || !state?.child || state.probing) return
  const u = new URL(s.url)
  state.probing = true
  const socket = net.connect({host:u.hostname.replace(/^\[|\]$/g,''),port:Number(u.port || (u.protocol === 'https:' ? 443 : 80))})
  socket.setTimeout(900)
  const finish = ok => {state.ready = Boolean(state.child && ok); socket.destroy()}
  socket.once('connect',()=>finish(true)).once('error',()=>finish(false)).once('timeout',()=>finish(false))
  socket.once('close',()=>{state.probing=false})
}
async function quit() {
  if (quitting) return
  quitting = true
  try { await Promise.all([...sessions.keys()].map(stop)); app.exit(0) }
  catch (e) {quitting=false; dialog.showErrorBox('无法停止服务',e.message)}
}
function show() {
  if (!win) return
  const {workArea:a} = screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
  const [w,h] = win.getSize()
  win.setPosition(a.x+a.width-w-8,a.y+a.height-h-8)
  win.show()
  win.focus()
}
if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance',show)
  app.whenReady().then(async () => {
    file = path.join(app.getPath('userData'),'services.json')
    if (fs.existsSync(file)) services = JSON.parse(fs.readFileSync(file,'utf8'))
    const handlers = {
      list:()=>services.map(s=>({...s,status:sessions.get(s.id)?.status || '已停止',ready:!!sessions.get(s.id)?.ready})),
      save, start, stop,
      remove:id=>{lookup(id); if(sessions.get(id)?.child) throw Error('请先停止服务'); persist(services.filter(s=>s.id!==id)); sessions.delete(id)},
      logs:id=>sessions.get(id)?.output || '',
      open:id=>{const s=lookup(id); if(s.url && sessions.get(id)?.ready) return shell.openExternal(s.url)},
      folder:async()=> {
        choosingFolder=true
        try { return (await dialog.showOpenDialog(win,{properties:['openDirectory']})).filePaths[0] }
        finally { choosingFolder=false }
      }
    }
    for(const [key,fn] of Object.entries(handlers)) ipcMain.handle(key,(_, ...args)=>fn(...args))
    win = new BrowserWindow({width:500,height:550,minWidth:420,minHeight:360,show:false,autoHideMenuBar:true,skipTaskbar:true,webPreferences:{preload:path.join(__dirname,'preload.cjs'),sandbox:true}})
    win.on('close',e=>{if(!quitting){e.preventDefault();win.hide()}})
    win.on('blur',()=>{if(!choosingFolder) win.hide()})
    win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
    win.webContents.on('will-navigate',e=>e.preventDefault())
    const icon=nativeImage.createFromPath(path.join(__dirname,'tray.png'))
    tray=new Tray(icon)
    tray.setToolTip('DevTray · 本地服务')
    tray.on('click',()=>win.isVisible()?win.hide():show())
    tray.setContextMenu(Menu.buildFromTemplate([{label:'服务列表',click:show},{label:'停止服务并退出',click:quit}]))
    setInterval(()=>services.forEach(probe),1200).unref()
    await win.loadFile(path.join(__dirname,'../dist/index.html'))
    show()
  }).catch(e=>{dialog.showErrorBox('DevTray 启动失败',e.message);app.exit(1)})
  app.on('before-quit',e=>{if(!quitting && win){e.preventDefault();void quit()}})
}
