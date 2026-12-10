'use strict';
function inferSchema(v){
  if(v===null)return{type:'null'};
  if(Array.isArray(v))return{type:'array',items:v.length?inferSchema(v[0]):{}};
  if(typeof v==='object'){
    const properties={}; Object.keys(v).forEach(k=>properties[k]=inferSchema(v[k]));
    return{type:'object',properties,required:Object.keys(v)};
  }
  if(typeof v==='number')return{type:Number.isInteger(v)?'integer':'number'};
  return{type:typeof v};
}
function validate(value,schema,path='$',errors=[]){
  if(!schema||typeof schema!=='object')return errors;
  const type=Array.isArray(value)?'array':value===null?'null':Number.isInteger(value)?'integer':typeof value;
  if(schema.type && schema.type!==type && !(schema.type==='number'&&type==='integer')) errors.push(path+': expected '+schema.type+', got '+type);
  if(schema.required&&value&&typeof value==='object'&&!Array.isArray(value)) schema.required.forEach(k=>{if(!(k in value))errors.push(path+': missing '+k)});
  if(schema.properties&&value&&typeof value==='object'&&!Array.isArray(value)) Object.keys(schema.properties).forEach(k=>{if(k in value)validate(value[k],schema.properties[k],path+'.'+k,errors)});
  if(schema.items&&Array.isArray(value)) value.forEach((x,i)=>validate(x,schema.items,path+'['+i+']',errors));
  return errors;
}
function diff(a,b,path='$',out=[]){
  if(Object.is(a,b))return out;
  if(typeof a!==typeof b || a===null || b===null || typeof a!=='object'){out.push({path,left:a,right:b});return out;}
  const keys=new Set([...Object.keys(a),...Object.keys(b)]); keys.forEach(k=>diff(a[k],b[k],Array.isArray(a)?path+'['+k+']':path+'.'+k,out)); return out;
}
self.onmessage=e=>{const m=e.data||{},p=m.payload||{};try{let result;if(m.type==='pretty')result=JSON.stringify(JSON.parse(String(p.text||'')),null,2);else if(m.type==='parse')result=JSON.parse(String(p.text||''));else if(m.type==='schemaGenerate')result=inferSchema(JSON.parse(String(p.text||'')));else if(m.type==='schemaValidate'){const value=typeof p.value==='string'?JSON.parse(p.value):p.value;const schema=typeof p.schema==='string'?JSON.parse(p.schema):p.schema;result={ok:validate(value,schema).length===0,errors:validate(value,schema)};}else if(m.type==='diff'){const a=typeof p.left==='string'?JSON.parse(p.left):p.left,b=typeof p.right==='string'?JSON.parse(p.right):p.right;result=diff(a,b);}else throw new Error('Unknown worker operation');self.postMessage({id:m.id,ok:true,result});}catch(err){self.postMessage({id:m.id,ok:false,error:err&&err.message||String(err)});}};
