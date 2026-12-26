const $ = s => document.querySelector(s)
const menu = $('details')
document.addEventListener('click', e => {
  if (!e.target.closest('summary')) menu.open = false
})
document.addEventListener('keydown', e => { if(e.key==='Escape') menu.open=false })
for(const b of document.querySelectorAll('[data-pending]')){
  b.title = 'Link pending'
  b.onclick=()=> { $('#notice').textContent = b.dataset.pending+' link pending.' }
}
const teaser=$('.teaser video'), motion=$('#motion')
let animate=!matchMedia('(prefers-reduced-motion: reduce)').matches
function updateMotion(){
  if (animate) teaser.play().catch(()=>{motion.textContent='Play'})
  else teaser.pause()
  motion.textContent=animate?'Pause':'Play'
}
motion.onclick=()=>{animate=teaser.paused;updateMotion()}
const cases=[
 ['WR04','Battle Bug'],['WR08','Intermittent Piston'],['WR25','Stirling Engine'],
 ['WR30','Coffee Grinder'],['WR31','Camera'],['WR43','Forklift'],
 ['WR53','WALL·E'],['WR55','Gaming Chair'],['WR60','Go2 Robot Dog'],['WR62','Quadcopter']
]
const video=$('#film video'), choices=$('#choices'), speed=$('#speed')
let index=0, interactive=false, visible=false, revision=0, resume=animate
const start=()=>video.play().catch(()=>{})
video.onplay=()=>{resume=true}
video.onpause=()=>{if(visible && !interactive && video.readyState>0) resume=false}
video.onloadedmetadata=()=>{video.playbackRate=+speed.value}
speed.onchange=()=>{video.playbackRate=+speed.value}
video.onerror=()=>{$('#hint').textContent='Playback unavailable. Download the MP4 to view this comparison.'}
let frameRequest
function count(){
  cancelAnimationFrame(frameRequest)
  const n=Math.min(49,1+Math.floor(video.currentTime*10))
  $('#number').value=String(n).padStart(2,'0')+' / 49'
  if(!video.paused)frameRequest=requestAnimationFrame(count)
}
video.addEventListener('play',count)
video.addEventListener('seeked',()=>{if(video.paused)count()})
function step(d){
  video.pause()
  video.currentTime=((Math.floor(video.currentTime*10)+d+49)%49+.5)/10
}
$('#back').onclick=()=>step(-1)
$('#forward').onclick=()=>step(1)
let lightweight=location.protocol==='file:'
const compat=$('#compat')
const stage=$('#stage')
compat.hidden=location.protocol==='file:'
function modeLabel(){
  compat.setAttribute('aria-pressed',String(lightweight))
  compat.textContent=lightweight?'Try full 3D':'Lightweight mode'
  stage.dataset.mode=lightweight?'software':'webgl'
}
compat.onclick=()=>{lightweight=!lightweight;show()}
window.addEventListener('wrcontextlost',()=>{
  lightweight=true
  if(interactive)show()
})
async function load3D(code,rev){
  const active=()=>rev===revision
  const status=$('#stage span')
  status.textContent='Loading '+code+'…'
  const old=stage.querySelector('canvas')
  if(old)old.hidden=true
  if(!lightweight){
    let timeout,expired=false
    try{
      const full=async()=>{
        const viewer=await import('./viewer.js?v=5')
        if(!active()||expired)return
        viewer.mount()
        await viewer.load(code,()=>active()&&!expired)
      }
      await Promise.race([full(),new Promise((_,reject)=>{
        timeout=setTimeout(()=>reject(Error('3D load timeout')),20000)
      })])
    }catch(e){
      if(!active())return
      expired=true
      lightweight=true
      console.warn('Switching to lightweight 3D:',e.message)
    }finally{clearTimeout(timeout)}
  }
  if(!active())return
  modeLabel()
  if(lightweight){
    try{await window.softwareViewer.load(code,active)}
    catch(e){
      if(active())status.textContent='Model unavailable. Select the model to retry or use Video comparison.'
      return
    }
  }
  if(!active())return
  const canvas=stage.querySelector('canvas')
  canvas.hidden=false
  status.textContent=''
  if(lightweight)$('#hint').textContent='Lightweight 3D · Drag to rotate, scroll or pinch to zoom. All assembly triangles are retained.'
}
async function show(){
  const rev=++revision, [code,name]=cases[index]
  $('#selection').textContent=code+' · '+name
  Array.from(choices.children).forEach((b,i)=>b.setAttribute('aria-current',i===index))
  const b=choices.children[index]
  choices.scrollLeft+=b.getBoundingClientRect().left-choices.getBoundingClientRect().left-(choices.clientWidth-b.clientWidth)/2
  $('#model').hidden=!interactive
  $('#film').hidden=interactive
  $('#compare').setAttribute('aria-pressed',!interactive)
  $('#inspect').setAttribute('aria-pressed',interactive)
  if(interactive){
    video.pause()
    $('#hint').textContent='Drag to rotate and scroll or pinch to zoom. Exploded views illustrate part placement, not assembly motion.'
    await load3D(code,rev)
  }else{
    $('#hint').textContent='Select a model above. Use the arrows beside the view number to inspect one angle at a time.'
    const url='assets/videos/'+code+'.mp4'
    $('#download').href=url
    video.setAttribute('aria-label',name+' digital model and physical print')
    if(video.getAttribute('src')!==url){
      video.poster=index?'':'assets/images/comparison.jpg'
      video.src=url
      video.playbackRate=+speed.value
      $('#number').value='01 / 49'
    }
    if(visible && resume)start()
  }
}
function choose(i){
  index=(i+cases.length)%cases.length
  resume=true
  show()
}
cases.forEach(([code,name],i)=>{
  const b=document.createElement('button'), img=new Image()
  img.src='assets/images/'+code+'.jpg'
  img.alt=''
  b.title=name
  b.setAttribute('aria-label',code+' '+name)
  b.append(img,code)
  b.onclick=()=>choose(i)
  choices.append(b)
})
$('#prev').onclick=()=>choose(index-1)
$('#next').onclick=()=>choose(index+1)
$('#compare').onclick=()=>{interactive=false;show()}
$('#inspect').onclick=()=>{interactive=true;show()}
show()
const observer=new IntersectionObserver(entries=>{
  for(const {target,isIntersecting} of entries){
    if(target===teaser){
      if(isIntersecting)updateMotion()
      else teaser.pause()
    }else{
      visible=isIntersecting
      if(!visible)video.pause()
      else if(!interactive && resume)start()
    }
  }
})
observer.observe(teaser)
observer.observe($('#interactive'))
