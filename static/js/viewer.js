import * as THREE from './vendor/three.module.min.js'
import {OrbitControls} from './vendor/controls/OrbitControls.js'
import {GLTFLoader} from './vendor/loaders/GLTFLoader.js'

const stage=document.querySelector('#stage'), slider=document.querySelector('#explode')
const renderer=new THREE.WebGLRenderer({antialias:true})
renderer.setPixelRatio(Math.min(2,devicePixelRatio))
renderer.setClearColor(0xffffff)
export function mount(){
  const old=stage.querySelector('canvas')
  if(old!==renderer.domElement){
    old?.remove()
    stage.append(renderer.domElement)
  }
  if(renderer.getContext().isContextLost())throw Error('WebGL context lost')
  slider.oninput=spread
  document.querySelector('#reset').onclick=reset
}
const scene=new THREE.Scene(), camera=new THREE.PerspectiveCamera(32,1,.01,100)
const controls=new OrbitControls(camera,renderer.domElement)
controls.enablePan=false
controls.minDistance=.55
controls.maxDistance=8
const light=new THREE.DirectionalLight(0xffffff,1.95)
light.position.set(-3,5,4)
const fill=new THREE.DirectionalLight(0xf0f6ff,.85)
fill.position.set(4,2,-2)
scene.add(new THREE.HemisphereLight(0xffffff,0xd4d8e4,1.36),light,fill)
const draw=()=>renderer.render(scene,camera)
controls.addEventListener('change',draw)
renderer.domElement.addEventListener('webglcontextlost',()=>window.dispatchEvent(new Event('wrcontextlost')))
let root, pieces=[], radius=1
function resize(){
  const w=stage.clientWidth,h=stage.clientHeight
  if(!w||!h)return
  camera.aspect=w/h
  camera.updateProjectionMatrix()
  renderer.setSize(w,h,false)
  draw()
}
new ResizeObserver(resize).observe(stage)
function spread(){
  const amount=slider.valueAsNumber/100
  for(const {node,origin,offset} of pieces)node.position.copy(origin).addScaledVector(offset,amount)
  draw()
}
function reset(){
  resize()
  camera.position.set(0,.42,1).normalize().multiplyScalar(radius*3.85/Math.min(1,camera.aspect))
  controls.target.set(0,0,0)
  controls.update()
  slider.value=0
  spread()
}
function dispose(object){
  object.traverse(o=>{if(o.isMesh){o.geometry.dispose();o.material.dispose()}})
}
export async function load(code,active){
  if(root){scene.remove(root);dispose(root);root=null;pieces=[];draw()}
  const {scene:object}=await new GLTFLoader().loadAsync('assets/models/'+code+'.glb?v=7')
  if(!active()){dispose(object);return}
  root=object
  const box=new THREE.Box3().setFromObject(root)
  const center=box.getCenter(new THREE.Vector3())
  radius=0
  root.traverse(node=>{
    if(!node.isMesh)return
    const p=node.geometry.attributes.position, v=new THREE.Vector3()
    let extent=0
    for(let i=0;i<p.count;i++)extent=Math.max(extent,v.fromBufferAttribute(p,i).distanceTo(center))
    radius=Math.max(radius,extent)
    const offset=new THREE.Box3().setFromObject(node).getCenter(new THREE.Vector3()).sub(center)
    pieces.push({node,origin:node.position.clone(),offset})
  })
  root.position.sub(center)
  scene.add(root)
  reset()
}
