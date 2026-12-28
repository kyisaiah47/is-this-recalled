// Standard materials use linear light. Leave the counter, belt, metal
// profiles and paper outside this shoulder.
export function finish(m,low){
 if(!m.isMeshStandardMaterial)return
 if(low&&!m.metalness)m.roughness=Math.max(.32,m.roughness)
 const white=/^plastic_(gloss|white)$/.test(m.name)
 const glass=m.name==='clear'
 if(glass){
  m.opacity=.086
  m.roughness=.12
  m.forceSinglePass=true
 }
 m.customProgramCacheKey=()=>glass?'reservoir':white?m.userData.housing?'housing':'plastic':'studio'
 const scan=m.userData.scan={value:0}
 m.onBeforeCompile=shader=>{
  if(m.userData.housing){
   shader.vertexShader='varying vec3 vHousing;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvHousing=position;')
   shader.fragmentShader='varying vec3 vHousing;\n'+shader.fragmentShader
  }
  shader.uniforms.stageScan=scan
  shader.fragmentShader='uniform float stageScan;\n'+shader.fragmentShader
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
   vec3 excess = max(outgoingLight - 0.66, vec3(0.0));
   outgoingLight = min(outgoingLight, vec3(0.66)) + 0.34 * (1.0 - exp(-excess / 0.34));
   ${white?`
    // Linear values for the shaded edge, vertical face and top.
    float key = dot(normal,vec3(-.65,.46,.22));
    vec3 bodyTint = mix(vec3(.624,.598,.565),vec3(.906,.889,.855),smoothstep(-.54,.51,key));
    float bounce = smoothstep(.15,.92,-normal.y);
    bodyTint -= bounce*vec3(.098,.102,.105);
    float windowLight = exp(-75.*pow(abs(normal.x+.48+.12*normal.y),2.))
                       * smoothstep(.23,.88,normal.z);
    outgoingLight = mix(bodyTint,outgoingLight,.028)+.078*windowLight;
    ${m.userData.housing?`
      float sideLight=smoothstep(.3,.9,normal.x);
      outgoingLight+=sideLight*(.065*smoothstep(-.055,.065,vHousing.z)-.037);
      outgoingLight-=.092*(1.-smoothstep(.022,.048,vHousing.y));
      outgoingLight+=.045*exp(-80.*pow(abs(normal.y-.56),2.));
    `:""}
   `:glass?`
    float rim = 1.-smoothstep(.06,.49,abs(normal.z));
    float strip = exp(-210.*pow(abs(abs(normal.x)-.84),2.));
    outgoingLight = mix(vec3(.48,.51,.55),vec3(.029,.037,.051),rim);
    outgoingLight = mix(outgoingLight,vec3(.99),strip);
    diffuseColor.a *= 1.+6.6*rim+3.1*strip;
   `:''}
   outgoingLight += vec3(.21,.009,.002)*stageScan*smoothstep(.18,.96,-normal.y);
   #include <opaque_fragment>`)
 }
}
