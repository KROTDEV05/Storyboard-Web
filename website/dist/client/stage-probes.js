import * as T from "./three.module.js";

const pixels=new Map();
const probes={day:"urban_courtyard_02",dusk:"modern_evening_street",night:"night_bridge"};
const pick=({loc,atmosphere,light})=>loc==="room"?"brown_photostudio_02":
  probes[atmosphere || (light==="กลางคืน"?"night":light==="เย็น"?"dusk":"day")] || probes.day;

export function prepareProbe(config) {
  const name=pick(config);
  if(!pixels.has(name)){
    const url=new URL("./light-probes/"+name+".rgbe",import.meta.url);
    pixels.set(name,{});
    const entry=pixels.get(name);
    entry.pending=fetch(url).then(async response=>{
      if(!response.ok)throw Error("HDR probe unavailable");
      const encoded=new Uint8Array(await response.arrayBuffer());
      if(encoded.length!==256*128*4)throw Error("Invalid RGBE probe");
      const result=new Uint16Array(encoded.length);
      for(let p=0;p<encoded.length;p+=4){
        const scale=Math.pow(2,encoded[p+3]-136);
        for(let k=0;k<3;k++) result[p+k]=T.DataUtils.toHalfFloat(encoded[p+k]*scale);
        result[p+3]=15360;
      }
      entry.data=result;
    }).catch(()=>{pixels.delete(name);});
  }
  return pixels.get(name)?.pending;
}

export function probeTexture(config) {
  const data=pixels.get(pick(config))?.data;
  if(!data)return null;
  const texture=new T.DataTexture(data,256,128,T.RGBAFormat,T.HalfFloatType);
  texture.mapping=T.EquirectangularReflectionMapping;
  texture.colorSpace=T.LinearSRGBColorSpace;
  texture.needsUpdate=true;
  return texture;
}
