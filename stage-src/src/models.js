import * as T from 'three'
import {finish} from './finish.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
export const V=T.Vector3, Q=T.Quaternion
export const mat=(color,roughness=.29,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness})
export function add(parent,obj,x=0,y=0,z=0){
 parent.add(obj); obj.position.set(x,y,z); return obj
}
export function mesh(p,g,m,...xyz){return add(p,new T.Mesh(g,m),...xyz)}
export const box=(p,m,w,h,d,r,...xyz)=>mesh(p,new RoundedBoxGeometry(w,h,d,2,r),m,...xyz)
function standin(id){
 const p=new T.Group(), white=mat(0xf5f4f6), steel=mat(0xd4d0ca,.28,.77),red=mat(0xe32112,.21), black=mat(0x201c20)
 const cyl=(m,a,b,h,y,z=0)=>mesh(p,new T.CylinderGeometry(a,b,h,48),m,0,y,z)
 const marker=(name,...pos)=>{const o=add(p,new T.Group(),...pos);o.name=name;return o}
 if(id==='printer'){
  box(p,white,1,.78,.84,.18,0,.43,0)
  box(p,white,.95,.1,.78,.045,0,.09,0)
  box(p,black,.92,.085,.035,.016,0,.45,.42)
  cyl(red,.061,.067,.03,.827,.15).position.x=.26
  marker('slot',0,.45,.44);marker('slotR',.45,.45,.44)
 }else if(id==='stamper'){
  box(p,black,1,.09,.55,.025,0,.045,0).name='foot'
  box(p,white,1.06,.19,.6,.055,0,.18,0)
  cyl(steel,.17,.31,.14,.34)
  cyl(red,.14,.19,.47,.62)
  mesh(p,new T.SphereGeometry(.29,40,24),red,0,.96,0)
 }else if(id==='steamer'){
  const glass=mat(0xadc1d2,.09);glass.name="clear"
  Object.assign(glass,{transparent:true,opacity:.32,depthWrite:false,side:T.DoubleSide})
  cyl(glass,.158,.18,.22,.13)
  cyl(white,.018,.019,.23,.135)
  cyl(steel,.177,.174,.016,.019)
  cyl(white,.18,.17,.019,.01)
  cyl(steel,.162,.162,.012,.24)
  mesh(p,new T.LatheGeometry([[.163,.246],[.16,.28],[.116,.46],[.098,.58],[.098,.66],[.11,.703],[.162,.76]].map(a=>new T.Vector2(...a)),56),white)
  box(p,white,.4,.235,.48,.113,0,.82,.075)
  box(p,steel,.365,.202,.055,.027,0,.82,.307)
  for(let i=-2;i<=2;i++) mesh(p,new T.SphereGeometry(.015,20,12),black,i*.055,.83,.332)
  box(p,white,.077,.134,.046,.022,0,.568,.106)
  const l=mesh(p,new T.CircleGeometry(.137,48),mat(0xf2f1ed),0,-.001,0)
  l.rotation.x=Math.PI/2;l.name='label';l.userData={w:.19,h:.19}
 }else if(id.startsWith('bank-')){
  box(p,mat(id==='bank-pink'?0xeb9ea7:0xa6c8eb),.55,1,.14,.067,0,.5,0)
  box(p,black,.145,.012,.054,.005,0,1,0)
 }else if(id==='serum'){
  cyl(white,.142,.142,.56,.28)
  cyl(mat(0x132545),.144,.144,.41,.26)
  cyl(white,.099,.14,.08,.6)
  cyl(white,.105,.105,.13,.705)
  cyl(white,.029,.067,.21,.875)
  cyl(black,.01,.01,.003,.98)
 }else if(id==='spray'){
  cyl(mat(0xd02918,.3,.45),.14,.14,.86,.43);cyl(steel,.099,.14,.05,.885);cyl(black,.085,.085,.09,.95)
 }else box(p,white,.68,1,.5,.13,0,.5,0)
 return p
}
// All catalog models are rigid. Batch repeated parts without losing interactive nodes.
function batch(root){
 root.updateMatrixWorld(true)
 const groups=new Map()
 root.traverse(obj=>{
  if(!obj.isMesh||obj.children.length||obj.name==='label'||/rubber.face/i.test(obj.name)||obj.material.transparent)return
  const key=[obj.material.uuid,!!obj.geometry.index,...Object.keys(obj.geometry.attributes).sort()].join()
  if(!groups.has(key))groups.set(key,[])
  groups.get(key).push(obj)
 })
 const inv=root.matrixWorld.clone().invert()
 for(const parts of groups.values()){
  if(parts.length<2)continue
  const geometries=parts.map(o=>o.geometry.clone().applyMatrix4(inv.clone().multiply(o.matrixWorld)))
  const g=mergeGeometries(geometries)
  if(!g)continue
  parts.forEach(o=>o.removeFromParent())
  mesh(root,g,parts[0].material)
 }
}
export function describe(root){
 root.updateMatrixWorld(true)
 const bounds=new T.Box3().setFromObject(root,true),center=bounds.getCenter(new V()), size=bounds.getSize(new V())
 let radius=0
 const points=[]
 root.traverse(o=>{
  if(!o.isMesh)return
  o.castShadow=!o.material.transparent;o.receiveShadow=true
  const v=new V(),pos=o.geometry.attributes.position
  for(let i=0;i<pos.count;i++){
   v.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld).sub(center)
   radius=Math.max(radius,v.length())
   points.push(v.x,v.y,v.z)
  }
 })
 const l=root.getObjectByName('label'), label=l&&{q:l.getWorldQuaternion(new Q()),p:l.getWorldPosition(new V()).sub(center),
 w:+l.userData.w||radius*.4,h:+l.userData.h||radius*.3}
 root.position.sub(center)
 const pivot=new T.Group();pivot.add(root)
 return {pivot,label,size,radius,center,points:new Float32Array(points)}
}
// Local +Z is the outside of the label. Keep the ink inside the recessed
// base and preserve the original node for hit testing and projection.
function sticker(root,id){
 const l=root.getObjectByName('label')
 if(!l)return
 const {w,h}=l.userData,bank=id.startsWith('bank-')
 const round=['steamer','spray','serum'].includes(id)
 // The bank marker is recessed in the shell. Retain its transform for
 // picking but print directly on the housing, just clear of its surface.
 if(bank){
  l.translateZ(.00053)
  if(l.isMesh)l.geometry.setDrawRange(0,0)
 }
 const ink=new T.MeshBasicMaterial({color:bank?0x686d78:0x858587})
 if(round){
  const r=w*.49
  mesh(l,new T.RingGeometry(r*.97,r,80),new T.MeshBasicMaterial({color:0xa4a19a}),0,0,.008*r)
  mesh(l,new T.CircleGeometry(.971*r,80),new T.MeshBasicMaterial({color:0xfffcf0}),0,0,.008*r)
 }
 const lines=round?[.43,.58,.64,.48,.62,.62,.34,.46]:[.57,.84,.73,.81,.49,.68,.36]
 const rows=id==='lounger'?4:lines.length
 for(let i=0;i<rows;i++){
  const width=lines[i]*w,step=h*(round?.077:.78/rows)
  mesh(l,new T.PlaneGeometry(width,step*(i===0?.54:.31)),ink,
   round&&!i?0:width/2-w*(round?.31:.42),step*((rows-1)/2-i),.006*w)
 }
}
export function library(base,low){
 const cache=new Map(),maps=new Map(),loader=new GLTFLoader()
 const url=file=>new URL(file,base).href
 const extras=fetch(url('materials.json')).then(r=>r.ok?r.json():{}).catch(()=>({}))
 async function read(id){
  const r=await fetch(url(id+'.glb')).catch(()=>null)
  let root
  if(r?.ok){
   const buf=await r.arrayBuffer()
   if(new DataView(buf).getUint32(0)===0x676c5446)root=(await loader.parseAsync(buf,base.href)).scene
  }
  if(root&&id==='printer'){
   root.traverse(o=>{
    // Shape the feet in world space before batching.
    if(o.isMesh&&o.material.name==='rubber_black'){
     o.updateWorldMatrix(true,false)
     const pos=o.geometry.attributes.position,point=new V(),inv=o.matrixWorld.clone().invert()
     for(let j=0;j<pos.count;j++){
      point.fromBufferAttribute(pos,j).applyMatrix4(o.matrixWorld)
      if(point.y<.01){
       point.x*=1.12
       point.z*=1.13
       point.y=point.y*1.85-.004
       point.applyMatrix4(inv)
       pos.setXYZ(j,point.x,point.y,point.z)
      }
     }
     o.geometry.computeBoundingSphere()
    }
    if(o.name==='Shell_1'||o.name==='Tray')o.material.userData.housing=true
    // Widen the slot and taper back to the shell outline.
    if(o.name==='slotR')o.position.x*=1.275
    if(!o.isMesh||!/^Shell|^Guide/.test(o.name))return
    const g=o.geometry,p=g.attributes.position
    for(let i=0;i<p.count;i++){
     const x=p.getX(i)
     p.setX(i,x+Math.sign(x)*.275*Math.min(Math.abs(x),.049*Math.max(0,(.070-Math.abs(x))/.021)))
    }
    g.computeBoundingBox();g.computeBoundingSphere()
   })
  }
  if(!root)root=standin(id)
  // The flat exports rest on their broad back. Define the broad face as
  // front for play. The cover lays the bank back down on the conveyor.
  if(id.startsWith('bank-')||id==='lounger'){
   const size=new T.Box3().setFromObject(root,true).getSize(new V())
   if(size.z>size.y){
    const upright=new T.Group()
    upright.add(root)
    root.rotation.x+=Math.PI/2
    root=upright
   }
  }
  const data=await extras, jobs=[],seen=new Set()
  root.traverse(o=>{
   if(!o.isMesh)return
   const m=o.material
   if(seen.has(m))return
   seen.add(m)
   finish(m,low)
   if(m.transparent)m.depthWrite=false
   const spec=(data.materials||data)[m.name]
   for(const [key,path] of Object.entries(typeof spec==='string'?{map:spec}:spec||{})){
    if(typeof path!=='string'||!['map','normalMap','alphaMap','roughnessMap','aoMap'].includes(key))continue
    const repeat=spec.repeat??1
    const cacheKey=JSON.stringify([key,path,repeat])
    if(!maps.has(cacheKey))maps.set(cacheKey,new T.TextureLoader().loadAsync(url(path)))
    jobs.push(maps.get(cacheKey).then(t=>{
     t.repeat.set(...(Array.isArray(repeat)?repeat:[repeat,repeat]))
     t.flipY=false;t.wrapS=t.wrapT=T.RepeatWrapping
     if(key==='map')t.colorSpace=T.SRGBColorSpace
     m[key]=t;if(key==='alphaMap')m.alphaTest=.45
    }).catch(()=>{}))
   }
  })
  await Promise.all(jobs)
  sticker(root,id)
  batch(root)
  return {id,...describe(root),steamer:id==='steamer'}
 }
 return {get(id){if(!cache.has(id))cache.set(id,read(id));return cache.get(id)},cache}
}
