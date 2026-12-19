// ZIP32 sin recompresión. Se lee una imagen a la vez para calcular CRC-32.
async function packZip(entries) {
  const table=Uint32Array.from({length:256},(_,n)=>{
    for(let j=0;j<8;j++) n=(n>>>1)^((n&1)?0xedb88320:0);
    return n;
  });
  const u16=n=>Uint8Array.of(n,n>>>8);
  const u32=n=>Uint8Array.of(n,n>>>8,n>>>16,n>>>24);
  const parts=[], directory=[];
  let offset=0,size=0;
  for(const [path,blob] of entries){
    const name=new TextEncoder().encode(path);
    if(offset+blob.size+name.length+30>=0xffffffff || entries.length>=65535)
      throw Error('El lote supera el límite ZIP32.');
    let crc=-1;
    for(const b of new Uint8Array(await blob.arrayBuffer())) crc=table[(crc^b)&255]^(crc>>>8);
    const d=new Date();
    const common=[u16(20),u16(2048),u16(0),u16(d.getHours()*2048+d.getMinutes()*32+(d.getSeconds()>>1)),u16((d.getFullYear()-1980)*512+(d.getMonth()+1)*32+d.getDate()),u32(~crc),u32(blob.size),u32(blob.size),u16(name.length),u16(0)];
    parts.push(u32(0x04034b50),...common,name,blob);
    directory.push(u32(0x02014b50),u16(20),...common,new Uint8Array(10),u32(offset),name);
    offset+=30+name.length+blob.size;
    size+=46+name.length;
  }
  if(offset+size+22>=0xffffffff) throw Error('El archivo supera el límite ZIP32.');
  return new Blob([...parts,...directory,u32(0x06054b50),u32(0),u16(entries.length),u16(entries.length),u32(size),u32(offset),u16(0)],{type:'application/zip'});
}
