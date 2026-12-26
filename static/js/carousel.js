;(()=>{
 const wheel=$('.wheel'), strip=$('.medallions'), toggle=$('#motion')
 const count=cases.length, wrap=n=>(n%count+count)%count
 const icon=d=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+d+'"/></svg>'
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
 let first=0, playing=!reduced, visible=false, dragging=false, steps=0, frame=0, nextTime=0, revision=0
 let hover, lastPoint, busy=false
 const active=()=>[items[first],items[wrap(first+1)]]
 function paint(item){
   const {ctx,bitmap,poster,range}=item
   const source=bitmap||poster
   if(!bitmap && !poster.naturalWidth)return
   const x=Math.round(544*range.value/100)
   if(x)ctx.drawImage(source,0,0,x,510,0,0,x,510)
   if(x<544)ctx.drawImage(source,544+x,0,544-x,510,x,0,544-x,510)
 }
 // Both halves come from one GIF frame. Each indexed frame has its own palette.
 async function load(item){
   if(!item.data){
     const get=async ext=>{
       const r=await fetch(item.url+ext+'?v=7')
       if(!r.ok)throw Error(r.statusText)
       return ext==='.json'?r.json():r.arrayBuffer()
     }
     item.data=Promise.all([get('.gif'),get('.json')]).catch(e=>{item.data=null;throw e})
   }
   return item.data
 }
 async function decode(item,k){
   const [gif,offsets]=await load(item)
   const still=new Blob([gif.slice(0,13),gif.slice(offsets[k],offsets[k+1]),';'],{type:'image/gif'})
   return createImageBitmap(still)
 }
 async function tick(now){
   requestAnimationFrame(tick)
   if(!playing||!visible||document.hidden||busy||now<nextTime)return
   if(steps>=144&&!dragging){select(first+2);return}
   const token=revision, pair=active(), k=frame
   busy=true
   nextTime=(now-nextTime>60 ? now : nextTime)+100
   try{
     const results=await Promise.all(pair.map(item=>decode(item,k)))
     if(token!==revision||!playing){results.forEach(b=>b.close());return}
     pair.forEach((item,i)=>{
       item.bitmap?.close()
       item.bitmap=results[i]
       paint(item)
     })
     frame=(k+1)%48
     if(!dragging)steps++
     if(nextTime<performance.now())nextTime=performance.now()+100
     if(steps===118)for(const n of [2,3])load(items[wrap(first+n)]).catch(()=>{})
   }catch(e){console.warn('Retrying paired GIF playback',e);nextTime=performance.now()+1800}
   finally{if(token===revision)busy=false}
 }
 function reset(){steps=0}
 function select(n,initial=false){
   clearTimeout(hover)
   reset()
   const delta=wrap(n-first+5)-5
   if(!delta&&!initial)return
   first=wrap(n)
   frame=0;revision++;nextTime=0;busy=false
   items.forEach((item,i)=>{
     const pos=wrap(i-first+4)-4, front=pos===0||pos===1
     const {el,thumb,range}=item
     el.style.setProperty('--x',(pos<0?-145+92*(pos+1):pos>1?145+92*(pos-2):pos===0?-52.5:52.5)+'%')
     // Wrap outside the viewport instead of flying through the middle.
     if(item.pos!==undefined&&Math.abs(pos-item.pos)>5){
       el.style.transition='none'
       el.getBoundingClientRect()
     }
     el.classList.toggle('front',front)
     el.classList.toggle('side',pos===-1||pos===2)
     el.setAttribute('aria-hidden',!front)
     range.disabled=!front
     if(el.style.transition){el.getBoundingClientRect();el.style.transition=''}
     item.pos=pos
     thumb.setAttribute('aria-pressed',front)
     if(item.bitmap){item.bitmap.close();item.bitmap=null}
     paint(item)
   })
   // Animate the outgoing edge through the seam while its real button enters opposite.
   strip.querySelectorAll('.seam').forEach(node=>node.remove())
   if(!initial&&!reduced){
     for(let k=0;k<Math.abs(delta);k++){
       const pos=delta>0?k:9-k
       const copy=document.createElement('span')
       copy.innerHTML=items[wrap(first-delta+pos-4)].thumb.innerHTML
       copy.className='seam'
       copy.inert=true
       copy.setAttribute('aria-hidden','true')
       copy.style.left=pos*10+'%'
       strip.append(copy)
       const a=copy.animate([{transform:'translateX(0)'},{transform:'translateX('+(-delta*100)+'%)'}],{duration:520,easing:'cubic-bezier(.22,.75,.22,1)'})
       a.onfinish=()=>copy.remove()
     }
   }
   for(let i=-4;i<=5;i++){
     const {thumb}=items[wrap(first+i)]
     strip.append(thumb)
     thumb.getAnimations().forEach(a=>a.cancel())
     if(!initial&&!reduced)thumb.animate([{transform:'translateX('+delta*100+'%)'},{transform:'translateX(0)'}],{duration:520,easing:'cubic-bezier(.22,.75,.22,1)'})
   }
 }
 function choose(item){
   if(item.pos<0)select(first+item.pos)
   else if(item.pos>1)select(first+item.pos-1)
   else reset()
 }
 const items=cases.map(([code,name],i)=>{
   const url='assets/carousel-hq/'+code
   const el=document.createElement('div')
   el.className='twin'
   el.innerHTML='<div class="pair"><canvas width="544" height="510"></canvas><div class="divider"><span class="grab">'+icon('M9 7l-5 5 5 5 M15 7l5 5-5 5')+'</span></div><input type="range" min="0" max="100" value="50" aria-label="'+name+' digital model coverage"></div><strong>'+name+'</strong>'
   const thumb=document.createElement('button')
   thumb.innerHTML='<img alt="" src="'+url+'-thumb.jpg">'
   thumb.setAttribute('aria-label',name)
   thumb.title=name
   const range=el.querySelector('input'), poster=new Image()
   const item={el,thumb,poster,range,url,ctx:el.querySelector('canvas').getContext('2d')}
   poster.onload=()=>paint(item)
   poster.src=url+'.jpg?v=7'
   range.oninput=()=>{
     el.style.setProperty('--split',range.value+'%')
     paint(item);reset()
   }
   range.onpointerdown=()=>{dragging=true;reset()}
   el.onclick=()=>{if(el.classList.contains('side'))choose(item)}
   thumb.onclick=()=>choose(item)
   thumb.onpointermove=e=>{
     if(e.pointerType!=='mouse'||dragging)return
     if(lastPoint && Math.hypot(lastPoint.x-e.clientX,lastPoint.y-e.clientY)<3)return
     lastPoint={x:e.clientX,y:e.clientY}
     clearTimeout(hover)
     hover=setTimeout(()=>choose(item),145)
   }
   thumb.onpointerleave=()=>clearTimeout(hover)
   $('.slides').append(el)
   return item
 })
 for(const type of ['pointerup','pointercancel'])window.addEventListener(type,()=>{if(dragging){dragging=false;reset()}})
 for(const [cls,d,path] of [['back',-2,'M15 5l-7 7 7 7'],['ahead',2,'M9 5l7 7-7 7']]){
   const btn=$('.turn.'+cls)
   btn.innerHTML=icon(path)
   btn.onclick=()=>select(first+d)
 }
 function label(){
   toggle.innerHTML=icon(playing?'M9 6v12 M15 6v12':'M8 5l11 7-11 7Z')
   toggle.setAttribute('aria-label',playing?'Pause rotation':'Play rotation')
 }
 toggle.onclick=()=>{playing=!playing;reset();label()}
 label()
 select(0,true)
 new IntersectionObserver(([e])=>{visible=e.isIntersecting}).observe(wheel)
 requestAnimationFrame(tick)
})()
