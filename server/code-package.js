// Create a single-file ZIP for the existing package validation and storage flow.
export function codePackage(buffer,format='html') {
  if(!['html','javascript'].includes(format))throw new Error('Choose HTML or JavaScript');
  if(!buffer?.length||buffer.length>5*1024*1024)throw new Error('Game code must be between 1 byte and 5 MB');
  if(!buffer.toString('utf8').trim())throw new Error('Paste game code first');
  let body=buffer;
  if(format==='javascript') {
    const js=buffer.toString('utf8');
    if(/<\/script/i.test(js))throw new Error('Use HTML mode for code containing closing script tags');
    body=Buffer.from('<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><script>'+js+'</script></body></html>');
  }
  if(!body.toString('utf8').trim())throw new Error('Paste game code first');
  const name=Buffer.from('index.html');
  let crc=0xffffffff;
  for(const b of body){crc^=b;for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
  crc=(crc^0xffffffff)>>>0;
  const local=Buffer.alloc(30),central=Buffer.alloc(46),end=Buffer.alloc(22);
  local.writeUInt32LE(0x04034b50);local.writeUInt16LE(20,4);local.writeUInt32LE(crc,14);
  local.writeUInt32LE(body.length,18);local.writeUInt32LE(body.length,22);local.writeUInt16LE(name.length,26);
  central.writeUInt32LE(0x02014b50);central.writeUInt16LE(20,4);central.writeUInt16LE(20,6);
  central.writeUInt32LE(crc,16);central.writeUInt32LE(body.length,20);central.writeUInt32LE(body.length,24);central.writeUInt16LE(name.length,28);
  const offset=local.length+name.length+body.length, size=central.length+name.length;
  end.writeUInt32LE(0x06054b50);end.writeUInt16LE(1,8);end.writeUInt16LE(1,10);end.writeUInt32LE(size,12);end.writeUInt32LE(offset,16);
  return Buffer.concat([local,name,body,central,name,end]);
}
