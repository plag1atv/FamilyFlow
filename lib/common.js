import express from 'express';
import {MongoClient} from 'mongodb';
import {randomUUID} from 'node:crypto';
export const secret = process.env.INTERNAL_SECRET;
if (!secret || secret.length < 32) throw new Error('INTERNAL_SECRET must contain at least 32 characters');
export const urls = {auth:process.env.AUTH_URL || 'http://localhost:3001', family:process.env.FAMILY_URL || 'http://localhost:3002', tasks:process.env.TASKS_URL || 'http://localhost:3003'};
export function fail(status, message) { return Object.assign(new Error(message), {status}); }
export function text(value, min=1, max=120) {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max) throw fail(400,'Некорректное текстовое поле');
  return value.trim();
}
export function integer(value,min,max) { if (!Number.isInteger(value) || value < min || value > max) throw fail(400,'Некорректное число'); return value; }
export function appBase(internal=true) {
  const app=express(); app.disable('x-powered-by'); app.use(express.json({limit:'32kb'}));
  app.use((req,res,next)=>{req.requestId=randomUUID(); res.set('X-Request-Id',req.requestId); const start=Date.now(); res.on('finish',()=>console.log(JSON.stringify({service:process.env.SERVICE || 'local',requestId:req.requestId,method:req.method,path:req.path,status:res.statusCode,durationMs:Date.now()-start}))); next();});
  app.get('/health',(_req,res)=>res.json({status:'ok'}));
  if(internal) app.use((req,_res,next)=>req.get('X-Internal-Secret')===secret ? next() : next(fail(403,'Внутренний интерфейс')));
  return app;
}
export function errors(app) {
  app.use((_req,_res,next)=>next(fail(404,'Маршрут не найден')));
  app.use((err,req,res,_next)=>{const status=err.status || (err.code===11000 ? 409 : 500); res.status(status).json({error:status===500?'Внутренняя ошибка':err.message,requestId:req.requestId}); if(status===500) console.error(err);});
}
export async function db(name) { const client=new MongoClient(process.env.MONGO_URL || 'mongodb://127.0.0.1:27017',{serverSelectionTimeoutMS:5000}); await client.connect(); return client.db(name); }
export async function call(service,path,{method='GET',body,userId,token}={}) {
  let response;
  try { response=await fetch(urls[service]+path,{method,headers:{'Content-Type':'application/json','X-Internal-Secret':secret,...(userId?{'X-User-Id':userId}:{}),...(token?{'X-Session':token}:{})},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(4000)}); }
  catch { throw fail(503,'Сервис временно недоступен'); }
  const data=await response.json(); if(!response.ok) throw fail(response.status,data.error || 'Ошибка сервиса'); return data;
}
export async function membership(familyId,userId) { return call('family',`/families/${encodeURIComponent(familyId)}`,{userId}); }
export function listen(app,port) { const server=app.listen(port,'0.0.0.0',()=>console.log(JSON.stringify({event:'listening',service:process.env.SERVICE,port}))); process.on('SIGTERM',()=>server.close(()=>process.exit(0))); }
