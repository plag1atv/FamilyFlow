import express from 'express';
import {fileURLToPath} from 'node:url';
import {appBase,call,errors,fail,listen} from './lib/common.js';
const app=appBase(false), origin=process.env.PUBLIC_ORIGIN || 'http://localhost:8080';
app.use((_req,res,next)=>{res.set({'Content-Security-Policy':"default-src 'self'; style-src 'self'; script-src 'self'; img-src 'self' data:; frame-ancestors 'none'",'X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin'}); next();});
app.use('/api',(req,res,next)=>{
  if(!['GET','HEAD'].includes(req.method) && req.get('Origin')!==origin) return next(fail(403,'Запрос с другого источника запрещён'));
  next();
});
// A bounded in-memory limiter is adequate for one gateway instance in the MVP.
const attempts=new Map();
app.use('/api/auth',(req,res,next)=>{
  if(req.method!=='POST') return next(); const now=Date.now(), key=req.ip;
  for(const [ip,v] of attempts) if(v.until<now) attempts.delete(ip);
  const entry=attempts.get(key) || {count:0,until:now+60000}; entry.count++; attempts.set(key,entry);
  if(entry.count>20) return next(fail(429,'Слишком много попыток. Подождите минуту')); next();
});
function cookie(req) {return req.headers.cookie?.split(';').map(s=>s.trim()).find(s=>s.startsWith('session='))?.slice(8) || '';}
function setCookie(res,value,maxAge) {res.set('Set-Cookie',`session=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${process.env.COOKIE_SECURE==='true'?'; Secure':''}`);}
app.post('/api/auth/register',async(req,res)=>res.status(201).json(await call('auth','/register',{method:'POST',body:req.body})));
app.post('/api/auth/login',async(req,res)=>{const result=await call('auth','/login',{method:'POST',body:req.body}); setCookie(res,result.token,28800); res.json(result.user);});
app.post('/api/auth/logout',async(req,res)=>{await call('auth','/logout',{method:'POST',token:cookie(req)}); setCookie(res,'',0); res.json({ok:true});});
app.use('/api',async(req,res,next)=>{req.user=await call('auth','/session',{token:cookie(req)}); next();});
app.get('/api/me',(req,res)=>res.json(req.user));
app.use('/api',async(req,res,next)=>{
  let target;
  if(/^\/families\/[^/]+\/tasks(?:\/[^/]+)?$/.test(req.path)) target='tasks';
  else if(/^\/families(?:\/[^/]+(?:\/members\/[^/]+)?)?$/.test(req.path) || req.path==='/join') target='family';
  else return next(fail(404,'Маршрут не найден'));
  const result=await call(target,req.path,{method:req.method,body:['GET','HEAD'].includes(req.method)?undefined:req.body,userId:req.user.id});
  res.status(req.method==='POST'?201:200).json(result);
});
app.use(express.static(fileURLToPath(new URL('./public',import.meta.url)))); errors(app); listen(app,Number(process.env.PORT || 8080));
