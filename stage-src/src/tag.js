import * as T from 'three'
import {add,mesh} from './models.js'
import {smooth,clamp,outline} from './motion.js'

export function tagWidth(r){
 return r.w>1.35*r.h
  ? Math.min(.84*r.w,Math.max(185,.54*r.w))
  : Math.min(.77*r.w,.65*r.h,Math.max(165,.58*r.w))
}

export function tag(scene,clock,press,model,blob,still,hit){
 const card=add(scene,new T.Group())
 card.name='tag'
 const stock=new T.Shape()
 stock.moveTo(-.46,-.25)
 stock.lineTo(.46,-.25);stock.quadraticCurveTo(.5,-.25,.5,-.21)
 stock.lineTo(.5,.21);stock.quadraticCurveTo(.5,.25,.46,.25)
 stock.lineTo(-.46,.25);stock.quadraticCurveTo(-.5,.25,-.5,.21)
 stock.lineTo(-.5,-.21);stock.quadraticCurveTo(-.5,-.25,-.46,-.25)
 const hole=new T.Path()
 hole.absarc(-.419,0,.024,0,Math.PI*2,true);stock.holes.push(hole)
 const plain=color=>new T.MeshBasicMaterial({color})
 mesh(card,new T.ExtrudeGeometry(stock,{depth:.008,bevelSize:.005,bevelThickness:.003,bevelSegments:2}),
  [plain(0xfff6df),plain(0xc49a60)])
 mesh(card,new T.RingGeometry(.024,.042,40),plain(0xddbd86),-.419,0,.012)
 const cord=new T.CatmullRomCurve3([[-.42,0,-.01],[-.42,0,.024],[-.48,.025,.025],[-.479,.253,.018],[-.33,.325,.01],[-.12,.36,.013],[0,.34,.01]].map(v=>new T.Vector3(...v)))
 const thread=mesh(card,new T.TubeGeometry(cord,36,.005,8),new T.MeshStandardMaterial({color:0xc8a578}))
 const dust=Array.from({length:11},(_,i)=>mesh(card,new T.CircleGeometry(.003+i%3*.0018,6),plain(0xb48b58)))
 const ink=mesh(card,new T.PlaneGeometry(.87,.435),new T.MeshBasicMaterial({transparent:true,depthWrite:false}),.041,0,.016)
 ink.rotation.z=.042
 const under=blob(card),contact=blob(card)
 under.rotation.x=contact.rotation.x=0
 under.position.set(.028,-.05,-.015);under.scale.set(2.08,1.16,1)
 under.material.color.set(0x9e5900);under.material.opacity=.52
 contact.position.set(.04,-.018,.019);contact.scale.set(1.19,.49,1)
 contact.material.color.set(0x632312)
 const foot=[]
 press.traverse(o=>{
  if(o.isMesh&&/rubber|foot/i.test(o.name+' '+o.material.name)){
   o.material=o.material.clone();foot.push(o.material)
  }
 })
 let active=false,paper=false,time=1,exit=0,direction=0
 const impact=.38,duration=.72
 function stamp(kind,opts){
  paper=opts.on==='paper'
  active=true;exit=0
  foot.forEach(m=>m.color.set(({RECALLED:0xd52111,NOT_LISTED:0x145bcc,NEED_MORE:0xff9900})[kind]))
  ink.material.map?.dispose()
  ink.material.map=opts.mark?new T.CanvasTexture(opts.mark):null
  if(ink.material.map)ink.material.map.colorSpace=T.SRGBColorSpace
  ink.material.needsUpdate=true
  let struck=false
  return clock.run('stamp',duration,u=>{
   time=u*duration
   if(!struck&&time+1e-7>=impact){
    struck=true
    opts.onhit?.(kind)
    hit(kind)
   }
  })
 }
 function leave(way){
  if(!active||exit>0)return
  clock.stop('stamp')
  if(paper||still){active=false;return}
  direction=way==='bag'?1:way==='bin'?-1:0
  return clock.run('stamp',way?.45:.26,u=>{
   exit=smooth(u)
   if(u===1)active=false
  })
 }
 function draw(r,p,screen,z){
  card.visible=active&&!paper
  press.visible=active&&!still&&time<duration&&!exit
  if(!active)return 0
  const back=smooth(clamp(time/.2))*(1-exit)
  const entry=1-smooth(clamp(time/.28))
  const bounce=clamp((time-impact)/.22)
  const jump=Math.sin(bounce*Math.PI*2)*(1-bounce)
  const w=tagWidth(r),wide=r.w>r.h*1.35
  const x=r.x+r.w*(wide?.685:.5)
  const y=r.y+r.h-.33*w+w*(.018*jump-.12*entry)-.15*r.h*exit
  card.position.copy(screen(x-w*.05*entry,y,z))
  card.scale.setScalar(w*(1-entry*.88)*(1-exit))
  card.rotation.set(-.105,.023,.035+entry*.12-.041*jump+direction*exit*.28)
  // Keep the cord anchored as it turns.
  const angle=wide?2.02:0,cordScale=wide?.62:1
  thread.scale.set(cordScale,cordScale,1)
  thread.rotation.z=angle
  thread.position.set(-.42*(1-cordScale*Math.cos(angle)),.42*cordScale*Math.sin(angle),0)
  const flick=clamp((time-impact)/.18)
  for(let i=0;i<dust.length;i++){
   const speck=dust[i]
   speck.visible=flick>0&&flick<1
   speck.position.set((i%2?1:-1)*(.36+.17*flick),.06*Math.sin(i*17)+.17*Math.sin(flick*2.7+i*.08),.05)
   speck.scale.setScalar(1-flick*flick)
  }
  ink.visible=time+1e-7>=impact&&!!ink.material.map
  const lift=time<impact?1-(time/impact)**2.45:smooth(clamp((time-impact-.056)/.284))
  const squash=Math.sin(Math.PI*clamp((time-impact)/.085))
  contact.material.opacity=press.visible?.48*(1-lift)**3:0
  if(press.visible){
   const area=paper?p:r
   const width=Math.min(paper?.64*p.w:w*.66,area.h*.435*model.size.x/model.size.y)
   const appear=time<impact?smooth(clamp(time/.105)):1-smooth(clamp((time-.59)/.13))
   const size=width/model.size.x*(1-.34*lift)*Math.max(.001,appear)
   press.scale.set(size*(1+squash*.048),size*(1-squash*.115),size)
   press.rotation.set(.58,.08,-.084-.34*lift)
   const tx=paper?p.x+p.w*.5:x+.041*w
   const ty=paper?p.y+p.h*.65:y
   press.position.copy(screen(tx+lift*area.w*.084,ty-area.h*.25*lift+width*.043*squash,z+width))
   press.position.add(model.center.clone().multiply(press.scale).applyQuaternion(press.quaternion))
   // Clamp the actual rotated handle and base during the approach.
   const bounds=outline(model,press.quaternion),corner=screen(area.x,area.y)
   const pad=model.radius*size*squash*.13
   press.position.y=Math.max(corner.y-area.h-size*bounds.bottom+pad,Math.min(press.position.y,corner.y-size*bounds.top-pad))
   press.position.x=Math.max(corner.x-size*bounds.left+pad,Math.min(press.position.x,corner.x+area.w-size*bounds.right-pad))
  }
  return paper?0:back*(1-.056*jump)
 }
 return {stamp,draw,leave}
}
