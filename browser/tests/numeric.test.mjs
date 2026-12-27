import {test} from 'node:test';
import assert from 'node:assert/strict';
import {unzipSync,strFromU8} from 'fflate';
import {convertCsv,inspectCsv} from '../src/convert.js';
const bytes=s=>new TextEncoder().encode(s);
const sheet=x=>strFromU8(unzipSync(x.output)['xl/worksheets/sheet1.xml']);
test('numeric only when explicitly selected, headers and IDs stay strings, empty is empty',()=>{
 const input=bytes('ID,Amount,Note\n0072,12.50,=1+1\n12345678901234567890,-2.25,NA\n0001,,x');
 const x=convertCsv(input,',',[1]);const xml=sheet(x);
 assert.match(xml,/<c r="A2" t="inlineStr" s="1"><is><t xml:space="preserve">0072<\/t>/);
 assert.match(xml,/<c r="B2" t="n" s="2"><v>12.5<\/v>/);
 assert.match(xml,/<c r="B3" t="n" s="2"><v>-2.25<\/v>/);
 assert.match(xml,/<c r="B4" t="inlineStr" s="1"><is><t xml:space="preserve"><\/t>/);
 assert.match(xml,/<c r="B1" t="inlineStr" s="3">/);
 assert.doesNotMatch(xml,/<f(?:\s|>)/);
 assert.equal((sheet(convertCsv(input)).match(/t="n"/g)||[]).length,0);
 assert.deepEqual(convertCsv(input).output,convertCsv(input,',',[]).output);
 assert.deepEqual(x.preview[1],['0072','12.50','=1+1']);
});
test('reject dangerous and ambiguous values even beyond preview, without exposing source',()=>{
 for(const v of ['0072','9999999999999999','+1','-0','-0.00','1e2','1.','1 ','NA','=2+2','0.1234567890123456']){
  const input=bytes('ID,Amount\n'+'x,1\n'.repeat(6)+'x,'+v);
  assert.throws(()=>convertCsv(input,',',[1]),e=>e.message.includes('Row 8, column B')&&!e.message.includes('0072')&&!e.message.includes('=2+2'));
 }
});
test('invalid or repeated column indices fail closed',()=>{
 for(const cols of [[1,1],[-1],[2],['1'],[0.5],null])assert.throws(()=>convertCsv(bytes('ID,Amount\nx,1'),',',cols),/Invalid numeric column/);
});
test('inspection is bounded headers, whole file validated',()=>{
 const x=inspectCsv(bytes('a,'.concat('b'.repeat(150),'\n0072,12.5')));
 assert.deepEqual(x,{headers:['a','b'.repeat(100)+'…'],rowCount:2});
 assert.throws(()=>inspectCsv(bytes('a,b\n1')),/Malformed CSV/);
});
test('very small valid decimals use compact numeric XML, no source-spelling guarantee',()=>{
 const tiny='0.'+'0'.repeat(129)+'1';
 const xml=sheet(convertCsv(bytes('ID,Amount\nx,'+tiny),',',[1]));
 assert.match(xml,/<c r="B2" t="n" s="2"><v>1\.00000000000000e-130<\/v>/);
});

test('semicolon is a field separator, not a numeric locale',()=>{
 const input=bytes('Ref;Amount\nR1;1.000\nR2;25.000');
 const text=sheet(convertCsv(input,';',[]));
 assert.match(text,/<c r="B2" t="inlineStr" s="1"><is><t xml:space="preserve">1\.000<\/t>/);
 assert.match(text,/<c r="B3" t="inlineStr" s="1"><is><t xml:space="preserve">25\.000<\/t>/);
 const numeric=sheet(convertCsv(input,';',[1]));
 assert.match(numeric,/<c r="B2" t="n" s="2"><v>1<\/v>/);
 assert.match(numeric,/<c r="B3" t="n" s="2"><v>25<\/v>/);
 assert.throws(()=>convertCsv(bytes('Ref;Amount\nR1;1.234,56'),';',[1]),/Row 2, column B/);
});
