import * as T from 'three'
import {mesh} from './models.js'
import {mix,smooth,clamp} from './motion.js'

export function receipt(scene,clock,still,low){
 const count=low?125:250
 const cols=low?6:12,stride=cols+1
 const g=new T.PlaneGeometry(1,1,cols,count),{position,uv}=g.attributes
 const color=new T.BufferAttribute(new Float32Array(position.count*4),4)
 g.setAttribute('color',color)
 // The fourth channel masks both blank ends, independently of the
 // page's source rectangle. Keep the source at its full pixel resolution.
 const m=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,transparent:true})
 m.forceSinglePass=true
 m.onBeforeCompile=s=>{
  s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
   #ifdef USE_MAP
    diffuseColor.rgb *= mix(vec3(1.),texture2D(map,vMapUv).rgb,vColor.a);
   #endif
  `).replace('#include <opaque_fragment>',`
   diffuseColor.a = 1.;
   #ifdef USE_MAP
    float distanceToEdge = min(vMapUv.x,1.-vMapUv.x);
    diffuseColor.a = smoothstep(0.,max(fwidth(vMapUv.x),.00001),distanceToEdge);
   #endif
   #include <opaque_fragment>`)
 }
 const blank=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,transparent:true})
 blank.forceSinglePass=true
 blank.defines={USE_UV:1}
 blank.onBeforeCompile=s=>{
  s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
   vec2 dist = min(vUv,1.0-vUv)/max(fwidth(vUv),vec2(.000001));
   diffuseColor.a *= smoothstep(0.,1.15,min(dist.x,dist.y));
   #include <opaque_fragment>
  `)
 }
 const sheet=mesh(scene,g,m)
 sheet.name='receipt';sheet.frustumCulled=false;sheet.renderOrder=2
 // A feathered projection follows each trough without casting onto the roll.
 const sg=new T.PlaneGeometry(1,1,12,count),sp=sg.attributes.position
 const shade=new T.BufferAttribute(new Float32Array(sp.count*4),4)
 sg.setAttribute('color',shade)
 const shadow=mesh(scene,sg,new T.MeshBasicMaterial({vertexColors:true,transparent:true,
  depthWrite:false,side:T.DoubleSide,color:0x101b30}))
 shadow.material.forceSinglePass=true
 shadow.frustumCulled=false;shadow.renderOrder=-1
 let length=0,drop=0,swing=0,source,base=0,sourceW,sourceH,ends
 // stops: heights in the picture where a whole line ends, so the paper never cuts one
 function paper(canvas,px,bottom,stops){
  ends=stops
  if(source!==canvas||sourceW!==canvas.width||sourceH!==canvas.height){
   m.map?.dispose()
   source=canvas;sourceW=canvas.width;sourceH=canvas.height
   const t=m.map=new T.CanvasTexture(canvas)
   t.colorSpace=T.SRGBColorSpace;t.anisotropy=low?4:16;t.minFilter=T.LinearMipmapLinearFilter
   m.needsUpdate=true
  }
  m.map.needsUpdate=true
  base=typeof bottom==='number'?Math.max(0,bottom-px):0
  const start=drop?0:length
  drop=0
  return clock.run('feed',.32,u=>{
   length=mix(start,Math.max(0,px),smooth(Math.min(1,u*3)))
   swing=still?0:Math.sin(u*7)*(1-u)
  })
 }
 function tear(){
  return clock.run('feed',.42,u=>{
   drop=u*u;swing=0
   if(u===1){length=drop=0}
  })
 }
 function draw(slot,opening,width,available,c,G,H,pitch,yaw,slotHeight,center){
  sheet.visible=length>0||c>0
  shadow.visible=sheet.visible&&!drop
  if(!sheet.visible)return
  sheet.material=c>.5?blank:m
  const n=source?.width||640,height=source?.height||1
  // Reserve blank paper at the slot and curled end.
  const margin=Math.min(width>170?18:10,Math.max(0,available)*.18)
  const lead=Math.min(.135*width,Math.max(0,available)*.26)
  let room=Math.max(0,available-margin-lead-.5)
  if(ends&&!base){
   const fit=room*n/width
   let whole=0
   for(const end of ends)if(end<=fit&&end>whole)whole=end
   room=whole*width/n
  }
  const print=Math.max(0,Math.min(room,length*width/n))
  const span=lead+print+margin
  const sin=Math.sin(pitch),cos=Math.cos(pitch),cy=Math.cos(yaw),sy=Math.sin(yaw)
  for(let i=0;i<=count;i++){
   const f=i/count
   const d=mix(f<=.16 ? lead*f/.16
    : f<=.92 ? lead+print*(f-.16)/.76
    : lead+print+margin*(f-.92)/.08,f*span,c)
   const feed=smooth(clamp(f/.16))
   const phase=5*Math.PI*(f-.2)
   const lift=.052*(1-Math.cos(phase))*smooth(clamp(f*5))
   const dy=lift*G-slotHeight*smooth(clamp(f*5))
   const bend=f*(1-f)**3
   const sweep=G*(.684*f-.49*bend),run=G*(.638*f+.37*bend-.094*f**4)
   const roll=opening*(1+f*.235)
   const curl=f**8*Math.min(span,width)*(.06+swing*.035)
   for(let k=0;k<=cols;k++){
    const side=k/cols-.5,a=i*stride+k,w=side*roll
    const dx=w*cy-sweep,dz=run-w*sy
    const across=mix(Math.min(opening*cy,width)*.926,width,feed)
    const tail=smooth(clamp((f-.92)/.08))
    const lip=margin*7*tail
    const x=mix(side*across+(center-slot.x)*feed-.034*lip,dx,c)
    const y=mix(-d+side*opening*sy*sin*(1-feed)
     +Math.min(lip,.32*span*tail)*(.025-.032*side+.009*Math.cos(4.4*side+.42)),dy*cos-dz*sin,c)
    const z=mix(d*cos/sin-side*opening*sy*(1-feed)+width*.17*feed+curl+lip*(.11+.047*Math.sin(side*4)),dy*sin+dz*cos,c)
    position.setXYZ(a,slot.x+x,slot.y+y-drop*H*1.4,slot.z+z-opening*.012*Math.exp(-f*150)+drop*H)
    uv.setXY(a,k/cols,c>.5?f:1-(base+clamp((f-.16)/.76)*print*n/width)/height)
   }
   if(shadow.visible){
    const above=slotHeight+dy
    for(let k=0;k<=12;k++){
     const j=i*13+k,u=(k-6)/6
     if(c<.5){
      const blur=.026+.062*f+.044*f**9
      const x=mix(slot.x,center,feed)+.012*width*Math.sin(Math.PI*f)-.012*width*f**10+width*(u*(.54+blur)+blur*.44)
      sp.setXYZ(j,x,slot.y-d-width*blur*.88,slot.z+d*cos/sin+width*.12)
      const alpha=.49*(1-u**6)*feed*smooth(clamp((1-f)*15))
      shade.setXYZW(j,1,.78,.48,alpha)
      continue
     }
     const w=u*(roll*.59+above*.61)
     const z=run-w*sy-above*.28
     sp.setXYZ(j,slot.x+w*cy-sweep+above*.42,slot.y-slotHeight*cos-z*sin+1,slot.z-slotHeight*sin+z*cos)
     const alpha=.88*(1-u**6)*Math.exp(-above/G*9)*smooth(clamp((1-f)*44))
     shade.setXYZW(j,1,1,1,alpha*c)
    }
   }
  }
  // Central differences give both edges the same smooth normal. A broad
  // overhead source and reflected fill model the back of each fold.
  for(let i=0;i<=count;i++){
   const f=i/count,a=Math.max(0,i-1)*stride,b=Math.min(count,i+1)*stride
   const dy=position.getY(b)-position.getY(a),dz=position.getZ(b)-position.getZ(a)
   const dx=position.getX(b)-position.getX(a)
   const rise=dy*cos+dz*sin,run=dx*sy+(dz*cos-dy*sin)*cy
   const slope=rise/Math.max(.001,Math.hypot(rise,run))
   const underside=smooth(clamp((slope-.28)*4.6))
   const light=.873-.109*slope-.32*underside-.31*Math.exp(-32*f)
   const luma=mix(.933-.52*Math.exp(-f*59)+.064*Math.exp(-620*(f-.085)**2)
    -.076*Math.exp(-120*(f-.19)**2)-.23*Math.exp(-1600*(f-.96)**2)+.106*f**25+.026*Math.sin(10*f),light,c)
   for(let k=0;k<=cols;k++){
    const value=luma+(1-c)*(.105*Math.sin(5*k/cols+22*f)*f**7-.034*(k/cols)*Math.exp(-80*(f-.17)**2))
    color.setXYZW(i*stride+k,value,value*(1-c*.006),value*(1+.048*c),c>.5||f>=.16&&f<=.92?1:0)
   }
  }
  position.needsUpdate=uv.needsUpdate=color.needsUpdate=true
  if(shadow.visible)sp.needsUpdate=shade.needsUpdate=true
 }
 return {draw,paper,tear,dispose(){m.map?.dispose();blank.dispose();m.dispose()}}
}
