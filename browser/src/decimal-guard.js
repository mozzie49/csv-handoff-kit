// Prototype only: narrow explicit numeric selection, based on the project's own CLI policy.
// All data comes from source strings. A returned display string is never treated as code.
function canonical(v) {
 const m=/^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i.exec(v);
 if(!m || m[0]!==v) throw Error('invalid numeric representation');
 const neg=m[1], int=m[2], frac=m[3]||'', exp=Number(m[4]||0);
 let digits=int+frac, point=int.length+exp;
 if(point<=0){digits='0'.repeat(-point)+digits;point=0;}
 if(point>digits.length)digits+='0'.repeat(point-digits.length);
 let whole=digits.slice(0,point).replace(/^0+(?=\d)/,'')||'0';
 let after=digits.slice(point).replace(/0+$/,'');
 if(whole==='0'&&!after)return '0';
 return neg+whole+(after?'.'+after:'');
}
export function explicitNumeric(value) {
 if(typeof value!=='string'||value.length>32767)throw Error('invalid text field');
 if(value==='')return null; // empty remains blank, never zero
 const m=/^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?$/.exec(value);
 if(!m||m[0]!==value)throw Error('plain decimal required');
 const digits=value.replace(/^-/,'').replace('.','').replace(/^0+/,'');
 if(value.startsWith('-')&&!digits)throw Error('negative zero');
 if(digits.length>15)throw Error('more than 15 significant digits');
 const f=Number(value);
 if(!Number.isFinite(f)||(digits&&(Math.abs(f)<1e-307||Math.abs(f)>1e308)))throw Error('range');
 const original=canonical(value);
 if(canonical(f.toPrecision(15))!==original)throw Error('precision');
 return original;
}
