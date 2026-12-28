import {Group} from 'three'
import {outline,rot,mix,smooth} from './motion.js'

const sizes={steamer:.345,spray:.34,serum:.276,'bank-blue':.133,'bank-pink':.133,
 purifier:.36,lounger:.38,cleaner:.354}
export function waiting(deck,models,footprint,low,clock,wake){
 const slots=Array.from({length:low?1:3},()=>{
  const root=new Group(),shadow=footprint(false,0xc8cee0)
  root.name='waiting'
  deck.add(root)
  root.visible=shadow.group.visible=false
  shadow.tight.material.opacity=.93
  shadow.cast.material.opacity=.76
  shadow.cast.position.z=.14
  return {root,shadow}
 })
 const templates=new Map()
 let items=[],serial=0,progress=1,arrival
 async function queue(ids=[]){
  const key=++serial
  const list=await Promise.all(ids.filter(id=>Object.hasOwn(sizes,id)).slice(0,slots.length).map(models.get))
  if(key!==serial)return
  const previous=items
  items=list.map((m,i)=>{
   let item=previous.find(a=>a?.m===m)
   if(item){
    previous[previous.indexOf(item)]=null
    item.start=item.x
   }else{
    if(!templates.has(m)){
     const flat=m.id.startsWith('bank-')
     const q=rot(0,flat?-.42:-.29).multiply(rot(flat?-.27:0))
     const b=outline(m,q),s=sizes[m.id]/(flat||m.id==='lounger'?m.size.x:m.size.y)
     const screen=outline(m,rot(.36).multiply(q))
     templates.set(m,{q,b,s,screen,d:flat?m.size.z+.26*m.size.y:m.size.z})
    }
    item={m,...templates.get(m),pivot:m.pivot.clone(),x:-1,start:NaN}
    item.pivot.visible=true
    item.pivot.position.setScalar(0);item.pivot.scale.setScalar(1);item.pivot.quaternion.copy(item.q)
   }
   return item
  })
  bind()
  if(!items.length||!previous.length){clock.stop('line');progress=1;wake();return}
  clock.run('line',.48,u=>progress=smooth(u))
 }
 function bind(){
  slots.forEach(({root,shadow},i)=>{
   root.clear()
   root.visible=shadow.group.visible=false
   if(items[i])root.add(items[i].pivot)
  })
 }
 function take(id){
  arrival=items[0]?.m.id===id?items.shift():null
  if(!arrival)return
  clock.stop('line')
  for(const a of items)a.start=a.x
  bind()
  return clock.run('line',1.14,u=>progress=smooth(Math.min(1,Math.max(0,(u-.065)/.705))))
 }
 function draw(ax,ay,sine,slope,band,right,height,top,visible,note,noteBottom,upright){
  let edge=right
  for(let i=0;i<items.length;i++){
   const a=items[i],{root,shadow}=slots[i]
   const ratio=a.b.w/a.screen.h
   let h=height*Math.min(1.04,Math.max(.84,a.s*a.b.h/.34))
   h=Math.min(h,band*1.44/ratio)
   if(note&&!i)edge+=Math.min(band*.37,Math.max(0,h*ratio-band)*.87)
   const offset=band*(note&&!i?Math.min(.30,.415-.21*h*a.d/a.screen.h/band):note?-.02:.12)
   const limit=note&&edge-h*ratio<note?noteBottom:top
   const base=ay+(ax-(i===1&&note?Math.min(edge,h*ratio*.68):edge))*slope+offset
   const below=(a.b.bottom*Math.cos(.36)-a.screen.bottom)/a.screen.h
   h=Math.max(1,Math.min(h,(base-limit)/(1-below-ratio*slope*.5)))
   const size=h/a.screen.h,w=size*a.b.w
   if(i===1&&note)edge=Math.min(edge,w*.68)
   if(i>=(upright?1:2))edge=Math.min(0,edge)
   const center=edge-w/2
   edge-=w+band*(upright?.085:.21)
   a.x=mix(Number.isFinite(a.start)?a.start:-w,center-size*(a.b.left+a.b.right)/2,progress)
   a.scale=size
   a.offset=offset
   root.visible=shadow.group.visible=visible&&a.x+w*.55>0&&i<(upright?1:2)
   root.scale.setScalar(size)
   root.position.set(a.x-ax,-a.b.bottom*size,((ax-a.x)*slope+offset)/sine)
   shadow.group.position.set(root.position.x,.48,root.position.z)
   shadow.group.rotation.y=-.29
   shadow.group.scale.set(size*a.m.size.x,1,size*a.d)
  }
 }
 return {queue,take,draw,get arrival(){return arrival}}
}
