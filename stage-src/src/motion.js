import {Euler,Matrix4} from 'three'
import {V,Q} from './models.js'
export const clamp=x=>Math.min(1,Math.max(0,x)),mix=(a,b,t)=>a+(b-a)*t
export const smooth=t=>t*t*(3-2*t)
export const rot=(x=0,y=0,z=0)=>new Q().setFromEuler(new Euler(x,y,z))
// Orthographic support in camera X and Y. Use the actual rigid vertices so
// a thin bottle can fill a tall box without overgrowing it when tipped.
export function outline(model,q){
 const e=new Matrix4().makeRotationFromQuaternion(q).elements,p=model.points
 let left=Infinity,right=-Infinity,top=-Infinity,bottom=Infinity
 for(let i=0;i<p.length;i+=3){
  const x=p[i]*e[0]+p[i+1]*e[4]+p[i+2]*e[8]
  const y=p[i]*e[1]+p[i+1]*e[5]+p[i+2]*e[9]
  left=Math.min(left,x);right=Math.max(right,x)
  top=Math.max(top,y);bottom=Math.min(bottom,y)
 }
 return {left,right,top,bottom,w:right-left,h:top-bottom}
}
export function fit(rect,model,q,zoom,inspect=0){
 const b=outline(model,q)
 const scale=Math.min(.92*rect.w/b.w,.88*rect.h/b.h)*(1+.08*zoom)
 return {scale,above:b.top*scale,below:-b.bottom*scale,x:rect.x+rect.w/2-(b.left+b.right)*scale/2,
  y:rect.y+rect.h/2+(b.top+b.bottom)*scale/2,z:0}
}
export function timeline(still,wake){
 let time=0
 const tracks=new Map(),finished=new Map()
 function stop(name){
  finished.delete(name)
  const job=tracks.get(name)
  if(job){tracks.delete(name);job.done()}
 }
 function run(name,duration,update){
  stop(name)
  return new Promise(done=>{
   const job={start:time,duration:still?0:duration,update,done}
   tracks.set(name,job)
   if(still){stop(name);update(1,0)}
   else update(0,0)
   wake()
  })
 }
 function tick(t){
  // Keep the most recent completed action on each channel for repeatable frame sampling.
  if(t<time){
   for(const [name,job] of finished){
    if(t<job.start+job.duration){
     tracks.set(name,job)
     finished.delete(name)
    }
   }
  }
  time=t
  for(const [name,job] of [...tracks]){
   if(tracks.get(name)!==job)continue
   const dt=Math.max(0,t-job.start),u=clamp(dt/job.duration)
   if(u===1){stop(name);finished.set(name,job)}
   job.update(u,dt)
  }
 }
 return {run,stop,tick,get time(){return time},get busy(){return tracks.size>0},clear(){finished.clear();for(const key of tracks.keys())stop(key)}}
}
