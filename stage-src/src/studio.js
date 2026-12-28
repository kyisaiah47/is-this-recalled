import * as T from 'three'
import {box,mesh,add} from './models.js'

function texture(n,fn,srgb=false){
 let seed=771
 const data=new Uint8ClampedArray(n*n*4)
 const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 for(let y=0;y<n;y++)for(let x=0;x<n;x++)data.set(fn(x,y,rand),4*(y*n+x))
 const t=new T.DataTexture(new Uint8Array(data.buffer),n,n)
 t.wrapS=t.wrapT=T.RepeatWrapping;t.generateMipmaps=true
 if(srgb)t.colorSpace=T.SRGBColorSpace
 t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.needsUpdate=true
 return t
}

// Reflection cards, black flags and a warm floor in latitude/longitude.
// Three prefilters this panorama for each material roughness.
function surround(){
 const env=new Float32Array(512*256*4)
 for(let j=0;j<256;j++)for(let i=0;i<512;i++){
  const u=i/512,v=j/256
  const panel=(x,y,w,h)=>Math.max(0,Math.min(1,10*(1-Math.max(Math.abs((u-x)/w),Math.abs((v-y)/h)))))
  const a=.53+.09*v+2.18*panel(.862,.66,.073,.16)
   +1.75*panel(.586,.575,.023,.19)+1.32*panel(.25,.74,.14,.10)
   -.5*panel(.785,.53,.018,.2)-.48*panel(.63,.53,.019,.19)
   -.36*panel(.26,.46,.19,.03)
  const bounce=Math.max(0,Math.min(1,(.46-v)*4))
  env.set([a+.055*bounce,a*1.005,a*1.043-.112*bounce,1],4*(512*j+i))
 }
 const t=new T.DataTexture(env,512,256,T.RGBAFormat,T.FloatType)
 t.mapping=T.EquirectangularReflectionMapping;t.needsUpdate=true
 return t
}

// A periodic pebbled height field. Store tangent normals and cavity
// depth together so the rubber needs only one filtered sample per pixel.
function grain(low){
 const n=low?384:768, h=new Float32Array(n*n)
 let seed=178
 const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
 for(let i=0;i<h.length;i++)h[i]=rand()
 const height=(x,y)=>h[(x&(n-1))+n*(y&(n-1))]
 const map=texture(n,(x,y)=>{
  const a=.52*(height(x-1,y)-height(x+1,y))+.2*(height(x-2,y)-height(x+2,y))
  const b=.52*(height(x,y-1)-height(x,y+1))+.2*(height(x,y-2)-height(x,y+2))
  const z=127/Math.hypot(a,b,1)
  return [128+a*z,128+b*z,128+z,255*height(x,y)]
 })
 map.anisotropy=low?2:8
 return map
}

export function rubberColor(x,f){
 const fall=.5+.5*Math.tanh((x+.52)*1.45)
 const center=Math.sin(Math.PI*f)
 const lit=.12+.56*fall+.32*center
 return new T.Color(0x27405f).lerp(new T.Color(0x3a5a86),lit)
  .multiplyScalar(1-.30*Math.exp(-center*11))
}

function conveyor(belt,low){
 const weave=grain(low)
 const g=new T.PlaneGeometry(14,1,84,64),colors=[]
 for(let j=0;j<=64;j++)for(let i=0;i<=84;i++)
  colors.push(...rubberColor(i/6-7,j/64).toArray())
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 const rubber=new T.MeshBasicMaterial({map:weave,vertexColors:true})
 rubber.onBeforeCompile=s=>{
  s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
   vec4 grain = texture2D(map,vMapUv);
   vec3 n = grain.xyz * 2.0 - 1.0;
   diffuseColor.rgb *= 1.0 + dot(n.xy,vec2(-0.39,0.51)) + (grain.a-0.5)*0.26;
  `)
 }
 mesh(belt,g,rubber).rotation.x=-Math.PI/2

 // Each cross section follows the bent lip up onto the rolled shoulder.
 // The bright window breaks along the rail, independently of the brushing.
 const rows=[]
 const brush=texture(256,(x,y,r)=>{
  if(!x)rows[y]=r()*36
  const v=228+rows[y]+8*(r()-.5)+2*Math.sin(x*Math.PI/32+y)
  return [v,v,v,255]
 },true)
 brush.anisotropy=low?2:8
 const steel=new T.MeshBasicMaterial({map:brush,vertexColors:true,side:T.DoubleSide})
 const profile=[
  [-.027,-.015,0x524c4b],[-.027,.028,0x766e6c],[-.026,.032,0xeae2de],
  [-.024,.033,0xfdfbf6],[-.021,.033,0xa49c99],[.019,.033,0xb8afab],
  [.024,.033,0xeae4de],[.027,.031,0xfffcf9],[.027,.026,0x908987],
  [.027,.004,0x77716e],[.027,-.011,0x605854],[.025,-.015,0x453d38]]
 const rails=add(belt,new T.Group())
 for(const side of [-1,1]){
  const geometry=new T.PlaneGeometry(14,1,196,profile.length-1)
  const {position,uv}=geometry.attributes,colors=[]
  profile.forEach(([z,y,tint],j)=>{
   for(let i=0;i<=196;i++){
    const k=j*197+i,x=i/14-7
    position.setXYZ(k,x,y,z*side)
    uv.setXY(k,x*.56,j*.115)
    const u=x+side*.68
    const window=.5+.36*Math.sin(u*3.5)+.14*Math.cos(u*2.2)
    const strength=[0,0,.02,.09,.21,.32,.56,.91,.08,.08,.04,0][j]
    const col=new T.Color(tint).lerp(new T.Color(0xfdfcff),strength*window)
    colors.push(...col.multiplyScalar(1.018+.072*window).toArray())
   }
  })
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const rail=mesh(rails,geometry,steel,0,0,.526*side)
  rail.userData.side=side
 }
 box(belt,new T.MeshBasicMaterial({color:0xdc3015}),14,.002,.024,.001,0,-.004,.591)
 return {weave,rails}
}

// Bake a brushed frame, recessed gasket and reflected window in
// local coordinates. The plane and the moving light share the deck pitch.
function scannerPlate(deck,low){
 const scanner=add(deck,new T.Group())
 scanner.name='scanner'
 const n=low?384:768
 let row
 const map=texture(n,(i,j,r)=>{
  if(i===0)row=20*(r()-.5)
  const x=(i+.5)/n-.5,y=(j+.5)/n-.5
  const u=Math.abs(x),v=Math.abs(y)
  const dx=3*(u-.44),dy=v-.32
  const d=Math.hypot(Math.max(0,dx),Math.max(0,dy))+Math.min(0,Math.max(dx,dy))-.18
  const a=255*Math.min(1,Math.max(0,-d*n*.4))
  const gx=3*(u-.356),gy=v-.237
  const inset=Math.hypot(Math.max(0,gx),Math.max(0,gy))+Math.min(0,Math.max(gx,gy))-.105
  if(inset>0){
   const streak=51*Math.exp(-150*(x-.31+.1*y)**2)+37*Math.exp(-200*(x+.33+.1*y)**2)
   const c=d>-.014?57:d>-.04?103:d>-.053?236:inset<.019?49:inset<.029?223:151+row+14*(r()-.5)+streak-19*Math.sin(14*x+3*y)
   return [c+6,c,c-2,a]
  }
  const band=x-.22*y+.14
  const shine=35*Math.exp(-55*band*band)+11*Math.exp(-155*(band-.21)**2)
  return [52+shine+20*y,46+shine+15*y,44+shine*.93+9*y,a]
 },true)
 map.anisotropy=low?2:8
 const frame=mesh(scanner,new T.PlaneGeometry(),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}))
 frame.rotation.x=-Math.PI/2;frame.renderOrder=-6
 const line=mesh(scanner,new T.PlaneGeometry(.722,.27),new T.MeshBasicMaterial({transparent:true,depthWrite:false,map:texture(64,(x,y)=>{
  const d=Math.abs(y-31.5)
  return [255,30+127*Math.exp(-d*d/2),22+66*Math.exp(-d*d/2),255*Math.min(1,1.35*Math.exp(-d*d/2)+.46*Math.exp(-d*d/118))]
 },true)}),0,.01,0)
 line.rotation.x=-Math.PI/2;line.renderOrder=-1
 return {scanner,line}
}

export function studio(scene,low){
 scene.background=new T.Color(0xffd23f)
 scene.environment=surround();scene.environmentIntensity=.88
 add(scene,new T.HemisphereLight(0xf5f8ff,0xffe4b0,.19),0,1,0)
 const light=add(scene,new T.DirectionalLight(0xfff8ee,1.23),-900,2400,1600)
 add(scene,new T.DirectionalLight(0xe3edff,.49),1100,900,-500)
 const deck=add(scene,new T.Group()),belt=add(deck,new T.Group())
 const {weave,rails}=conveyor(belt,low)
 belt.name='belt'
 const {scanner,line}=scannerPlate(deck,low)
 const shadow=texture(128,(x,y)=>{
  const d=((x-64)**2+(y-64)**2)/4096
  return [255,255,255,255*(.68*Math.exp(-42*d*d)+.32*Math.exp(-d*4.8))]
 })
 const soft=texture(128,(x,y)=>{
  const d=((x-64)**2+(y-64)**2)/4096
  return [255,255,255,255*Math.exp(-5.8*d)]
 })
 const contacts=[2,6].map(power=>texture(128,(x,y)=>{
  const d=(Math.abs((x-64)/64)**power+Math.abs((y-64)/64)**power)**(1/power)
  return [255,255,255,255*Math.exp(-(Math.max(0,d-.56)**2)*42)]
 }))
 function blob(parent=deck,map=shadow){
  const b=mesh(parent,new T.PlaneGeometry(),new T.MeshBasicMaterial({map,color:0x091329,transparent:true,depthWrite:false}))
  b.rotation.x=-Math.PI/2;return b
 }
 function footprint(square,tint){
  const group=add(deck,new T.Group())
  function patch(map,color,opacity,x,z,w,d,order){
   const b=blob(group,map)
   b.material.color.set(color);b.material.opacity=opacity
   b.position.set(x,.001,z);b.scale.set(w,d,1);b.renderOrder=order
   return b
  }
  const reflection=low?null:patch(soft,tint,.135,0,.69,1.78,1.65,-4)
  const cast=patch(soft,0x09182d,.61,.31,-.19,2.95,2.28,-3)
  const tight=patch(contacts[+square],0x14243c,.74,.018,-.012,1.79,1.79,-2)
  return {group,cast,tight,reflection}
 }
 // Match the same vertical studio wash across the landscape note mask.
 function wash(front){
  const g=new T.PlaneGeometry(1,1,2,2),colors=[]
  for(const tint of [0xffd526,0xffcf19,0xffd324]){
   const color=new T.Color(tint)
   for(let i=0;i<3;i++)colors.push(...color.toArray(),front&&i===2?0:1)
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,4))
  const o=mesh(scene,g,new T.MeshBasicMaterial({vertexColors:true,transparent:front,depthWrite:!front}))
  o.renderOrder=5
  return o
 }
 const wall=wash(false),mask=wash(true)
 function backdrop(w,h,left){
  wall.position.z=-9800;wall.scale.set(w,h,1)
  mask.visible=left>0
  if(mask.visible){
   mask.position.set((left+10-w)/2,0,w*.9)
   mask.scale.set(left+10,h,1)
   const pos=mask.geometry.attributes.position
   for(let i=1;i<9;i+=3)pos.setX(i,left/(left+10)-.5)
   pos.needsUpdate=true
  }
 }
 return {deck,belt,rails,scanner,line,weave,blob,footprint,light,backdrop}
}
