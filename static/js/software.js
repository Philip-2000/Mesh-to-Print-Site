// A small depth-buffered mesh viewer for browsers without WebGL 2.
window.wrMeshes = Object.create(null)
window.softwareViewer = (() => {
  const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d')
  const stage=document.querySelector('#stage'), slide=document.querySelector('#explode')
  const pending=new Map(), pointers=new Map()
  let meshes=[], yaw=0, pitch=.38, zoom=1, radius=1, queued=0
  let pixels, z, rgba, w, h
  function getParts(code){
    if(window.wrMeshes[code])return Promise.resolve(window.wrMeshes[code])
    if(pending.has(code))return pending.get(code)
    const task=new Promise((resolve,reject)=>{
      const script=document.createElement('script')
      script.src='assets/models/lite/'+code+'.js?v=5'
      script.onload=()=>resolve(window.wrMeshes[code])
      script.onerror=()=>reject(Error('Missing lightweight mesh '+code))
      document.head.append(script)
    }).finally(()=>pending.delete(code))
    pending.set(code,task)
    return task
  }
  function decode(s,Type){
    if(Uint8Array.fromBase64)return new Type(Uint8Array.fromBase64(s).buffer)
    const raw=atob(s), bytes=new Uint8Array(raw.length)
    for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)
    return new Type(bytes.buffer)
  }
  function part([color,vertices,indices,bits]){
    const v=decode(vertices,Int16Array), f=decode(indices,bits===32?Uint32Array:Uint16Array)
    const lo=[Infinity,Infinity,Infinity], hi=lo.map(x=>-x)
    for(let i=0;i<v.length;i++){
      const k=i%3
      lo[k]=Math.min(lo[k],v[i])
      hi[k]=Math.max(hi[k],v[i])
    }
    return {v,f,color,pos:new Float32Array(v.length),center:lo.map((x,k)=>(x+hi[k])/2)}
  }
  function draw(){
    queued=0
    if(!canvas.clientWidth||!canvas.clientHeight||!meshes.length)return
    const d=Math.min(1.5,devicePixelRatio,1200/canvas.clientWidth)
    const width=Math.round(canvas.clientWidth*d),height=Math.round(canvas.clientHeight*d)
    if(w!==width||h!==height){
      w=canvas.width=width;h=canvas.height=height
      pixels=ctx.createImageData(w,h)
      rgba=new Uint32Array(pixels.data.buffer)
      z=new Float32Array(w*h)
    }
    rgba.fill(0xffffffff)
    z.fill(-Infinity)
    const a=Math.cos(yaw),b=Math.sin(yaw),c=Math.cos(pitch),s=Math.sin(pitch)
    const e=slide.valueAsNumber/100, scale=Math.min(w,h)*.47*zoom/radius
    for(const {v,f,color,pos,center} of meshes){
      const dx=e*center[0],dy=e*center[1],dz=e*center[2]
      for(let i=0;i<v.length;i+=3){
        const x=v[i]+dx,y=v[i+1]+dy,t=v[i+2]+dz,q=t*a-x*b
        pos[i]=w/2+scale*(x*a+t*b)
        pos[i+1]=h/2-scale*(c*y-s*q)
        pos[i+2]=scale*(s*y+c*q)
      }
      for(let i=0;i<f.length;i+=3){
        const l=f[i]*3,m=f[i+1]*3,n=f[i+2]*3
        const x=pos[l],y=pos[l+1],t=pos[l+2]
        const ax=pos[m]-x,ay=pos[m+1]-y,az=pos[m+2]-t
        const bx=pos[n]-x,by=pos[n+1]-y,bz=pos[n+2]-t
        const det=ax*by-ay*bx
        if(Math.abs(det)<.0001)continue
        const x0=Math.max(0,Math.ceil(x+Math.min(0,ax,bx))),x1=Math.min(w-1,Math.floor(x+Math.max(0,ax,bx)))
        const y0=Math.max(0,Math.ceil(y+Math.min(0,ay,by))),y1=Math.min(h-1,Math.floor(y+Math.max(0,ay,by)))
        if(x1<x0||y1<y0)continue
        const nx=ay*bz-az*by,ny=az*bx-ax*bz
        const light=.66+.4*Math.max(0,Math.sign(det)*(-.45*nx-.72*ny+.53*det)/Math.sqrt(nx*nx+ny*ny+det*det))
        const rgb=0xff000000|Math.min(255,color[0]*light)|(Math.min(255,color[1]*light)<<8)|(Math.min(255,color[2]*light)<<16)
        for(let py=y0;py<=y1;py++){
          let u=((x0-x)*by-(py-y)*bx)/det,vv=(ax*(py-y)-ay*(x0-x))/det
          for(let px=x0,k=w*py+px;px<=x1;px++,k++,u+=by/det,vv-=ay/det){
            if(u<0||vv<0||u+vv>1)continue
            const depth=t+u*az+vv*bz
            if(depth>z[k]){z[k]=depth;rgba[k]=rgb}
          }
        }
      }
    }
    ctx.putImageData(pixels,0,0)
  }
  function request(){if(!queued)queued=requestAnimationFrame(draw)}
  const clamp=n=>Math.min(5,Math.max(.45,n))
  const distance=()=>{const [a,b]=pointers.values();return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))}
  canvas.style.touchAction='none'
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,e)}
  canvas.onlostpointercapture=canvas.onpointercancel=canvas.onpointerup=e=>pointers.delete(e.pointerId)
  canvas.onpointermove=e=>{
    const prev=pointers.get(e.pointerId)
    if(!prev)return
    const dist=pointers.size===2?distance():0
    pointers.set(e.pointerId,e)
    if(dist)zoom=clamp(zoom*distance()/dist)
    else{yaw+=(e.x-prev.x)*.009;pitch=Math.max(-1.57,Math.min(1.57,pitch+(e.y-prev.y)*.009))}
    request()
  }
  canvas.onwheel=e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(-e.deltaY*.001));request()}
  function reset(){yaw=0;pitch=.38;zoom=1;slide.value=0;request()}
  new ResizeObserver(request).observe(stage)
  return {async load(code,active){
    const parts=await getParts(code)
    if(!active())return
    meshes=parts.map(part)
    delete window.wrMeshes[code]
    radius=1
    for(const {v} of meshes)for(let i=0;i<v.length;i+=3)
      radius=Math.max(radius,Math.hypot(v[i],v[i+1],v[i+2]))
    stage.querySelector('canvas')?.remove()
    stage.append(canvas)
    slide.oninput=request
    document.querySelector('#reset').onclick=reset
    reset()
  }}
})()
