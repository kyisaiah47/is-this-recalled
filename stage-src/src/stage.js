import {waiting} from './line.js'
import * as T from 'three'
import {library,V,Q,mesh} from './models.js'
import {fit,outline,rot,smooth,mix,clamp,timeline} from './motion.js'
import {receipt} from './paper.js'
import {tag,tagWidth} from './tag.js'
import {studio} from './studio.js'

export async function createStage(canvas,options={}){
 const {low=false,still=false,assets='./models/'}=options
 const gl=canvas.getContext('webgl2',{antialias:!low,alpha:false})
 if(!gl||gl.isContextLost())throw Error('WebGL 2 unavailable')
 const renderer=new T.WebGLRenderer({canvas,context:gl,antialias:!low})
 const base=new URL(assets,document.baseURI)
 if(!base.pathname.endsWith('/'))base.pathname+='/'
 const models=library(base,low)
 const [printer,stampModel,steamer,bank,spray,serum]=await Promise.all(['printer','stamper','steamer','bank-blue','spray','serum'].map(models.get))
 return setup(canvas,options,renderer,models,printer,stampModel,[steamer,bank,spray,serum])
}

export function setup(canvas,options,renderer,models,printer,stampModel,covers){
 const {low=false,still=false}=options
 const scene=new T.Scene(), camera=new T.OrthographicCamera(-1,1,1,-1,.1,50000)
 camera.position.z=25000
 const {deck,belt,scanner,line,weave,rails,backdrop,blob,footprint,light}=studio(scene,low)
 const shadow=footprint(false,0xdce1ec),printShadow=footprint(true,0xf3f2f0)
 const feet=[-1,1].flatMap(x=>[-1,1].map(z=>{
  const foot=blob(printShadow.group)
  foot.position.set(.343*x,.002,.333*z)
  foot.scale.set(.27,.29,1)
  return foot
 }))
 const display=covers.map(({pivot,...rest},i)=>({pivot:pivot.clone(),shadow:footprint(i===1,[0xefedeb,0xc4dbf3,0xeb3527,0x303451][i]),...rest}))
 const press=stampModel.pivot
 scene.add(printer.pivot,press,...display.map(a=>a.pivot))
 const slotNode=printer.pivot.getObjectByName('slot'),end=printer.pivot.getObjectByName('slotR')
 const slotLocal=slotNode.getWorldPosition(new V())
 const opening=end?end.getWorldPosition(new V()).distanceTo(slotLocal)*2:printer.size.x*.66
 const streak=new T.DataTexture(Uint8Array.from({length:256},(_,i)=>i%4===3?255*Math.sin(Math.PI*Math.floor(i/4)/63)**2:255),64,1)
 streak.needsUpdate=true
 const shine=mesh(scene,new T.PlaneGeometry(),new T.MeshBasicMaterial({map:streak,transparent:true,opacity:0,depthWrite:false}))
 const events=new Map(),metrics={fps:0,ms:0,triangles:0,calls:0}
 function on(key,fn){
  if(!events.has(key))events.set(key,new Set())
  events.get(key).add(fn);return ()=>events.get(key).delete(fn)
 }
 function emit(key,...args){events.get(key)?.forEach(fn=>fn(...args))}
 let paused=false,disposed=false,raf=0,last=0
 let W,H,X,Y,rect,custom,product,version=0,cover=1,scanOn=false,glowing=false
 const pose={lift:0,slide:0,rock:0,inspect:0,zoom:0,back:0,bin:0,belt:0,q:new Q()}
 const clock=timeline(still,wake),slip=receipt(scene,clock,still,low)
 const lineUp=waiting(deck,models,footprint,low,clock,wake)
 const tagger=tag(scene,clock,press,stampModel,blob,still,kind=>{
  emit('hit',kind);emit('onhit',kind)
 })
 function wake(){
  if(!paused&&!disposed&&!raf)raf=requestAnimationFrame(loop)
 }
 function loop(now){
  raf=0
  const delta=last?Math.max(0,(now-last)/1000):0
  last=now
  if(delta)metrics.fps=Math.round(1/delta)
  clock.tick(clock.time+delta)
  draw()
  if(clock.busy||(!still&&((scanOn&&scanner.visible)||(glowing&&label()?.facing>.65))))wake()
  else last=0
 }
 function resize(){
  const r=canvas.getBoundingClientRect()
  W=Math.max(1,r.width);H=Math.max(1,r.height);X=r.left;Y=r.top
  if(!custom)rect={x:X+.19*W,y:Y+.12*H,w:.47*W,h:.55*H,paper:{x:X+.74*W,y:Y+.22*H,w:.21*W,h:.61*H}}
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,low?1.25:2,Math.max(1,Math.sqrt(2700000/(W*H)))))
  renderer.setSize(Math.round(W),Math.round(H),false)
  Object.assign(camera,{left:-W/2,right:W/2,top:H/2,bottom:-H/2})
  camera.updateProjectionMatrix()
  const s=Math.max(W,H)*.88
  light.position.set(-.63,1.5,1.2).multiplyScalar(s)
  wake()
 }
 const screen=(x,y,z=0)=>new V(x-X-W/2,H/2-y+Y,z)
 const project=v=>({x:X+W/2+v.x,y:Y+H/2-v.y})
 function label(){
  if(!product?.label||cover===1)return null
  const {label:l,pivot:o}=product
  const q=o.quaternion.clone().multiply(l.q),p=l.p.clone().multiplyScalar(o.scale.x).applyQuaternion(o.quaternion).add(o.position)
  const u=new V(1,0,0).applyQuaternion(q),v=new V(0,1,0).applyQuaternion(q)
  return {...project(p),facing:clamp(new V(0,0,1).applyQuaternion(q).z),
   w:l.w*o.scale.x*Math.hypot(u.x,u.y),h:l.h*o.scale.x*Math.hypot(v.x,v.y),angle:Math.atan2(-u.y,u.x)}
 }
 function hit(x,y){
  if(!product||cover===1)return null
  const ray=new T.Raycaster(screen(x,y,25000),new V(0,0,-1))
  product.pivot.updateMatrixWorld()
  const first=ray.intersectObject(product.pivot).find(i=>!i.object.material.transparent||i.object.material.opacity>.4)
  const l=label()
  if(l?.facing>.05){
   const a=x-l.x,b=y-l.y,c=Math.cos(l.angle),s=Math.sin(l.angle)
   if(first?.object.name==='label'||(Math.abs(a*c+b*s)<l.w/2&&Math.abs(b*c-a*s)<l.h/2))return 'label'
  }
  return first?'product':null
 }
 function draw(){
  if(disposed)return
  const start=performance.now(),c=cover
  const floor=Math.min(rect.floor??Y+H,Y+H)
  const r={...rect,h:Math.max(1,Math.min(rect.h,floor-rect.y))}
  const p={...r.paper,h:Math.max(1,Math.min(r.paper.h,floor-r.paper.y))}
  const mid=r.x+r.w/2,unit=Math.max(W,H)
  // The whole cover uses one scale, one ground plane and one shared
  // vanishing direction, even on a tall portrait canvas.
  const portrait=smooth(clamp((1.25-W/H)/.52))
  const G=Math.min(W*mix(.675,.995,portrait),H*mix(1.07,.54,portrait))
  const objectScale=G*(1+.179*portrait)
  const left=W-G+W*mix(.001,-.0025,portrait)
  const baseY=Math.max(H-G*mix(.378,.415,portrait),H*mix(.36,.645,portrait)+.344*objectScale)
  const pitch=.36,sine=Math.sin(pitch),cos=Math.cos(pitch)
  const yaw=mix(Math.atan(.226/sine),Math.atan(.38/Math.sin(.36)),c)
  const ax=mix(mid-X,left+G,c)
  const upright=W<H,compact=W/H>1.94
  const slope=Math.tan(yaw)*sine
  const boundary=upright?0:compact?W*248/844:W*354/1440
  const band=Math.min(H*(upright?.20:.26),W*.45)
  const ay=mix(floor-Y-4-(mid-X-boundary)*.226-band*.61,baseY-G*.071,c)
  const depth=mix(band*Math.cos(yaw)/sine,G*(.80+.07*portrait),c)
  backdrop(W,H,0,floor-Y,c)
  deck.rotation.x=pitch;deck.position.set(ax-W/2,H/2-ay,0)
  belt.rotation.y=yaw;belt.scale.set(Math.max(depth,(W+H)/5),depth,depth)
  const railWidth=1
  for(const rail of rails.children){
   rail.scale.set(1,railWidth,railWidth)
   rail.position.z=(.499+.027*railWidth)*rail.userData.side
  }
  const tile=low?310:516
  weave.repeat.set(14*belt.scale.x/tile,depth/tile)
  weave.offset.x=-pose.belt*(W+r.w)/(tile*Math.cos(yaw))
  const ground=(x,y)=>new V(x-ax,0,(y-ay)/sine)
  const axis=new V(1,0,0)
  const world=a=>a.clone().applyAxisAngle(axis,pitch).add(deck.position)
  function shade({group,cast,tight,reflection},pos,w,d,opacity=1,angle=0){
   group.visible=opacity>.001
   group.position.copy(pos);group.position.y=.45
   group.rotation.y=angle
   group.scale.set(w,1,d)
   // Keep the key light direction fixed even when the footprint rotates.
   const offset=new V(.31*w,0,-.22*d).applyAxisAngle(new V(0,1,0),-angle)
   cast.position.set(offset.x/w,.001,offset.z/d)
   cast.material.opacity=.64*opacity
   tight.material.opacity=.74*opacity
   if(reflection)reflection.material.opacity=.135*opacity
  }

  // Shear the glass in the deck plane. Its long edges follow the rails
  // while its short edges leave the entire queue lane clear.
  const glassW=r.w*(upright?.58:compact?.48:.74),lean=glassW*(upright?.24:.19),span=band*(upright?.46:.52)
  scanner.matrixAutoUpdate=false
  scanner.matrix.set(glassW,0,lean,0, 0,1,0,.32, -glassW*slope/sine,0,(span-lean*slope)/sine,0, 0,0,0,1)
  scanner.matrixWorldNeedsUpdate=true
  scanner.visible=c<.05
  if(product)glow(+scanOn*(1-c))
  line.visible=true
  line.material.opacity=scanOn?1:.84
  line.position.z=still||!scanOn?0:.205*Math.sin(clock.time*4)
  lineUp.draw(ax,ay,sine,slope,band,ax-(glassW+lean)/2-W*(upright?.007:compact?.014:.074),
   H*(upright?.209:compact?.30:.302),r.y-Y,c<.05,compact||upright?0:boundary+3,H*400/900+3,upright)

  const angle=mix(-.31,-.365,c),pr=printer.pivot
  const px=mix(p.x-X+p.w/2,left+G*mix(.842,.833,portrait),c)
  const py=mix(ay-(px-ax)*slope+band*(compact?.49:.09),baseY,c)
  const body=outline(printer,rot(pitch,angle))
  const ps=mix(Math.min(.977*p.w/body.w,(py-p.y+Y-2)/(body.top+printer.size.y*cos*.5)),.219*objectScale/printer.size.x,c)
  const psx=ps
  const spot=ground(px,py)
  shade(printShadow,spot,printer.size.x*psx,printer.size.z*ps,1,angle)
  printShadow.tight.material.opacity=.9
  printShadow.cast.position.set(.22,.001,.22)
  printShadow.cast.material.opacity=.78
  for(const foot of feet)foot.material.opacity=.94
  spot.y=ps*printer.size.y*.5
  pr.quaternion.copy(rot(pitch,angle))
  pr.scale.set(psx,ps,ps)
  pr.position.copy(world(spot))
  const slot=slotLocal.clone().multiply(pr.scale).applyQuaternion(pr.quaternion).add(pr.position)
  const available=p.y+p.h-project(slot).y
  slip.draw(slot,opening*psx*.968*mix(1,.784314,c),p.w*.79,available,c,G,H,pitch,angle,spot.y+slotLocal.y*ps,px-W/2-.072*p.w)

  display.forEach(({pivot:o,shadow:b,size},i)=>{
   o.visible=b.group.visible=c>0
   if(!o.visible)return
   const x=left+[.603-.027*portrait,.279-.012*portrait,mix(.088,.072,portrait),.441-.018*portrait][i]*G+(1-c)*W
   const y=baseY+[-.005-.014*portrait,.056-.023*portrait,.088-.009*portrait,.004-.017*portrait][i]*G
   const a=ground(x,y)
   const flat=i===1&&size.y>size.z
   const scale=objectScale*[.345,.133,.34,.276][i]/(i===1?size.x:size.y)
   const angle=[-.51,-.39,.28,-.17][i]
   o.quaternion.copy(rot(pitch,angle)).multiply(rot(flat?-Math.PI/2:0))
   o.scale.setScalar(scale)
   shade(b,a,scale*size.x*(i===0?.88:1),scale*(flat?size.y:i===0?size.x*.88:size.z),.98,angle)
   b.tight.material.color.set(0x0a182e)
   b.tight.material.opacity=.94
   b.cast.material.opacity=.83
   b.cast.position.z+=.35
   a.y=scale*(flat?size.z:size.y)/2
   o.position.copy(world(a))
  })

  const back=tagger.draw(r,p,screen,unit*6)
  shadow.group.visible=shine.visible=false
  if(product){
   const {pivot:o,size,label:l}=product,t=pose.lift
   o.visible=c<1&&pose.zoom<1
   fade(c>0||!o.visible?1:1-pose.zoom)
   const flat=product.id.startsWith('bank-')
   const rest=rot(pitch,flat?-.42:-.29,pose.rock)
   if(flat)rest.multiply(rot(-Math.PI/2))
   const height=flat?size.z:size.y,baseDepth=flat?size.y:size.z
   const footprint=outline(product,rest)
   const projectedDepth=baseDepth*Math.abs(Math.cos((flat?.42:.29)+yaw))+size.x*Math.abs(Math.sin((flat?.42:.29)+yaw))
   const arrival=lineUp.arrival,ride=Math.max(0,-pose.slide)*(1-pose.bin)
   const scale=mix(Math.min(r.w*.88/footprint.w,r.h*.60/footprint.h,
    (ay-r.y+Y-band*.14)/(height*cos*.5+footprint.top),.89*depth/projectedDepth)*(1-.34*pose.back),arrival?.scale||0,arrival?ride:0)
   // Centre the projected silhouette at rest, including asymmetric products.
   const travel=pose.slide*(arrival&&pose.slide<0?ax-arrival.x:W+r.w)
   const dx=travel-scale*(footprint.left+footprint.right)*.5*(arrival?1-ride:1)
   const footY=ay+(arrival?arrival.offset*ride:0)-pose.back*band*.28-Math.max(0,pose.slide)*band*.25
   const a=ground(ax+dx,footY)
   a.z-=travel*Math.tan(yaw)
   const visible=(1-c)*(1-pose.zoom)
   shade(shadow,a,scale*size.x,scale*(product.steamer?size.x:baseDepth),(1-t)*visible,flat?-.42:-.29)
   // Lifting separates the tight contact from a diffuse pool of shade.
   shadow.group.visible=visible>.001
   shadow.cast.material.opacity=mix(.72,.39,t)*visible
   shadow.cast.position.x=mix(shadow.cast.position.x,0,t)
   shadow.cast.position.z=mix(.15,0,t)
   shadow.cast.scale.set(2.95+t,2.28+.72*t,1)
   const hover=Math.max(0,Math.min(ay-r.y+Y-2-scale*(height*cos*.5+footprint.top),band*.19+scale*(-footprint.bottom-height*cos*.5)))
   a.y=scale*(arrival?mix(height*.5,-arrival.b.bottom,ride):height*.5)
   if(arrival&&flat&&ride)rest.slerp(rot(pitch).multiply(arrival.q),ride)
   a.z-=hover*sine*(1-ride)
   a.y+=hover*cos*(1-ride)
   shadow.tight.material.opacity=.53*(1-t)*visible
   shadow.tight.position.z=-.10
   shadow.tight.scale.set(1.31,1.18,1)
   shadow.tight.material.color.setHex(0x1a1412)
   shadow.cast.material.color.setHex(0x19151a)
   shadow.cast.material.opacity=mix(.47,.33,t)*visible
   shadow.cast.position.x=.035
   if(shadow.reflection){
    shadow.reflection.position.z=.36
    shadow.reflection.material.opacity=.23*(1-t)*visible
   }
   // Leave room beside the tag in wide layouts and above it elsewhere.
   const wide=r.w>r.h*1.35,tw=tagWidth(r),turn=Math.min(1,back)
   const target=product.id==='lounger'
    ? rot(.24,-.15,upright ? 1.38 : wide ? -.32 : -.1)
    : rot(.17,-.38,-.035)
   const facing=turn?pose.q.clone().slerp(target,turn):pose.q
   const f=fit(r,product,facing,pose.zoom,pose.inspect)
   let retreat=Math.min((wide?.78*r.h:r.h-.52*tw-.033*r.h)/(f.above+f.below),wide?.52/.92:1)
   let shrink=mix(1,retreat,back)
   if(wide&&turn){
    const bounds=outline(product,facing)
    retreat=Math.min(.78*r.h/bounds.h,(product.id==='lounger'?.55:.51)*r.w/bounds.w)/f.scale
    shrink=mix(1,retreat,back)
   }
   o.scale.setScalar(mix(scale,f.scale*shrink,t))
   o.position.copy(world(a)).lerp(screen(
    mix(f.x,mid+(f.x-mid)*retreat-(wide?(product.id==='lounger'?.191:.209)*r.w:0),back),
    mix(f.y,r.y+r.h-(wide?.13*r.h:.52*tw)-f.below*retreat,back),unit*2+f.z),t)
   o.position.y+=Math.sin(t*Math.PI)*r.h*.025
   if(pose.bin){
    o.scale.multiplyScalar(1-pose.bin)
    o.position.y+=band*.48*pose.bin
    o.position.x-=glassW*.34*pose.bin
   }
   o.quaternion.copy(rest).slerp(facing,t)
   if(!pose.zoom&&l&&glowing&&!still&&label()?.facing>.65){
    const u=(clock.time%3.8)/.86
    if(u<1){
     shine.visible=true
     shine.quaternion.copy(o.quaternion).multiply(l.q)
     shine.position.copy(l.p).multiplyScalar(o.scale.x).applyQuaternion(o.quaternion).add(o.position)
     shine.translateX((u-.5)*l.w*o.scale.x*.82);shine.translateZ(.6)
     shine.scale.set(l.w*o.scale.x*.17,l.h*o.scale.x*.86,1)
     shine.material.opacity=.19*Math.sin(Math.PI*u)
    }
   }
  }
  renderer.render(scene,camera)
  Object.assign(metrics,{ms:performance.now()-start,triangles:renderer.info.render.triangles,calls:renderer.info.render.calls})
 }
 function glow(value){
  if(product.scan===value)return
  product.scan=value
  product.pivot.traverse(o=>{if(o.material?.userData.scan)o.material.userData.scan.value=value})
 }
 function cancel(){
  version++
  clock.stop('product')
 }
 function move(duration,target,extra){
  cancel()
  if(!product)return Promise.resolve()
  const from={...pose,q:pose.q.clone()}
  return clock.run('product',duration,(u,dt)=>{
   const t=smooth(u)
   for(const [k,v] of Object.entries(target)){
    if(k==='q')pose.q.slerpQuaternions(from.q,v,t)
    else pose[k]=mix(from[k],v,t)
   }
   extra?.(u,dt,from)
  })
 }
 async function deal(id){
  tagger.leave()
  cancel()
  const key=version,m=await models.get(id)
  if(key!==version||disposed)return
  if(product){
   fade(1)
   scene.remove(product.pivot)
  }
  lineUp.take(id)
  if(product)glow(0)
  product=m;scene.add(m.pivot)
  Object.assign(pose,{slide:-1,bin:0,lift:0,back:0,zoom:0,rock:0,inspect:0,q:new Q()})
  return move(1.14,{},(u,dt,a)=>{
   const t=smooth(clamp((u-.065)/.705))
   pose.slide=t-1;pose.belt=a.belt+t
   const v=clamp((u-.72)/.28)
   pose.rock=-.095*Math.sin(8*v)*(1-v)**2
  })
 }
 const held={slide:0,bin:0,lift:1,back:0,rock:0,inspect:0,zoom:0}
 function pick(){
  return move(.63,{...held,q:rot(.08,-.23,-.035)},u=>{
   pose.q.multiply(rot(0,0,.09*Math.sin(Math.PI*u)))
  })
 }
 function orientation(side){
  const a=Math.PI/2
  return ({front:new Q(),back:rot(0,Math.PI),left:rot(0,a),right:rot(0,-a),top:rot(a),bottom:rot(-a),
   label:new Q()})[side]||new Q()
 }
 function face(side){
  if(product?.label&&['label','bottom','back'].includes(side)){
   // Bottom normal is -Y. Roll around the viewing axis after pitching
   // so the base stays readable even on the diagonal bottles.
   const id=product.id
   let q=rot(-.946)
   if(id==='serum'||id==='spray')q.premultiply(rot(0,0,-.53))
   if(id==='steamer')q.multiply(rot(0,-.48)).premultiply(rot(0,0,-.19))
   if(id==='lounger')q=rot(-.83,0,-.075)
   if(id==='cleaner')q.multiply(rot(0,-.38))
   if(id.startsWith('bank-'))q=rot(.15,Math.PI-.55,-.07)
   return move(.46,{...held,q,inspect:1})
  }
  return move(.46,{...held,q:orientation(side)})
 }
 // Remember original glass opacity and restore shared cover materials
 // when the inspection ends, including interrupted transitions.
 let alpha=1
 const original=new Map()
 function fade(value){
  if(alpha===value)return
  alpha=value
  if(!original.size)product.pivot.traverse(o=>{
   if(o.isMesh)original.set(o.material,{opacity:o.material.opacity,transparent:o.material.transparent,forceSinglePass:o.material.forceSinglePass})
  })
  for(const [m,state] of original){
   const transparent=value<1||state.transparent
   if(m.transparent!==transparent){m.transparent=transparent;m.needsUpdate=true}
   m.forceSinglePass=value<1||state.forceSinglePass
   m.opacity=state.opacity*value
  }
  if(value===1)original.clear()
 }
 function zoom(on){
  return move(on?.22:.25,{...held,inspect:pose.inspect,zoom:+on})
 }
 function drag(q,dx,dy){
  const sensitivity=Math.PI/Math.min(rect.w,rect.h)
  return rot(Math.max(-1.38,Math.min(1.38,dy*sensitivity)),dx*sensitivity).multiply(q)
 }
 function turn(dx,dy){
  cancel()
  if(!product)return
  if(pose.lift<1)pose.q.copy(product.pivot.quaternion)
  Object.assign(pose,held,{inspect:pose.inspect,q:drag(pose.q,dx,dy)})
  wake()
 }
 function release(vx=0,vy=0){
  if(still||!product)return
  const gain=Math.min(145,.28*Math.min(rect.w,rect.h)/(Math.hypot(vx,vy)||1))
  return move(.64,{...held,inspect:pose.inspect},(u,dt,a)=>{
   const d=gain*(1-Math.exp(-6*u))
   pose.q.copy(drag(a.q,d*vx,d*vy))
  })
 }
 function clear(way){
  const back=way==='aside'
  tagger.leave(way)
  const job=move(.45,{lift:0,back:+back,zoom:0,rock:0},(u,dt,a)=>{
   const pull=a.zoom?.38:0
   if(pull)pose.zoom=a.zoom*(1-smooth(clamp(u/pull)))
   pose.lift=a.lift*(1-smooth(clamp((u-pull)*2.45)))
   const t=smooth(clamp((u-.27)/.73))
   pose.bin=way==='bin'?t:0
   pose.slide=mix(a.slide,back?.05:way==='bag'?1:0,t)
   if(way==='bin')pose.rock=-1.45*t
   if(way==='bag')pose.belt=a.belt+t
  })
  const key=version
  return job.then(()=>{
   if(!back&&product&&key===version){
    glow(0)
    fade(1)
    scene.remove(product.pivot);product=null;wake()
   }
  })
 }
 function stamp(kind,opts={}){
  if(typeof opts==='function')opts={onhit:opts}
  if(pose.zoom)zoom(false)
  return tagger.stamp(kind,{on:options.on,onhit:options.onhit,...opts})
 }
 function pause(on=true){
  paused=on;last=0
  if(on){cancelAnimationFrame(raf);raf=0}else wake()
 }
 function lost(e){e.preventDefault();pause();emit('lost')}
 canvas.addEventListener('webglcontextlost',lost)
 resize()
 function dispose(){
  disposed=true;pause();cancel();clock.clear();fade(1)
  canvas.removeEventListener('webglcontextlost',lost)
  events.clear()
  function free(root){
   root.traverse(o=>{
    o.geometry?.dispose()
    for(const m of [o.material].flat()){
     if(!m)continue
     for(const t of Object.values(m))if(t?.isTexture)t.dispose()
     m.dispose()
    }
   })
  }
  slip.dispose();free(scene);models.cache.forEach(p=>p.then(m=>free(m.pivot)))
  scene.environment.dispose();light.shadow.dispose();renderer.dispose()
 }
 return {load:async id=>{await models.get(id)},deal,pick,turn,release,face,zoom,label,hit,clear,stamp,
  view(name){const a=cover;return clock.run('view',1.1,u=>cover=mix(a,+(name==='cover'),smooth(u)))},
  queue:lineUp.queue,
  frame(r,{ease=0}={}){
   custom=true
   clock.stop('frame')
   if(!ease){rect=r;wake();return Promise.resolve()}
   const from=rect
   return clock.run('frame',ease/1000,u=>{
    const t=smooth(u),box=(a,b)=>({x:mix(a.x,b.x,t),y:mix(a.y,b.y,t),w:mix(a.w,b.w,t),h:mix(a.h,b.h,t)})
    rect={...box(from,r),paper:box(from.paper,r.paper),floor:mix(from.floor??Y+H,r.floor??Y+H,t)}
   })
  },scan(on){scanOn=on;wake()},glint(on){glowing=on;wake()},
  paper:slip.paper,tear(){tagger.leave();return slip.tear()},on,resize,pause,stats:()=>({...metrics}),dispose,
  at(seconds){last=0;clock.tick(seconds);draw()}}
}
