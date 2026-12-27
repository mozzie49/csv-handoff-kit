import {convertCsv,inspectCsv,InputError} from './convert.js';
self.onmessage=({data})=>{
 try{
  if(data.inspect){self.postMessage({ok:true,...inspectCsv(new Uint8Array(data.buffer),data.delimiter)});return;}
  const result=convertCsv(new Uint8Array(data.buffer),data.delimiter,data.numericColumns);
  self.postMessage({ok:true,...result},[result.output.buffer]);
 }catch(error){self.postMessage({ok:false,error:error instanceof InputError?error.message:'Conversion failed. No workbook was created. Try a smaller valid UTF-8 CSV.'});}
};
