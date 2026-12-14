import {randomBytes,randomUUID,scrypt as scryptCb,timingSafeEqual,createHash} from 'node:crypto';
import {promisify} from 'node:util';
import {appBase,db,errors,fail,listen,text} from '../lib/common.js';
const scrypt=promisify(scryptCb), database=await db('familyflow_auth'), users=database.collection('users'), sessions=database.collection('sessions');
await users.createIndex({email:1},{unique:true}); await sessions.createIndex({expiresAt:1},{expireAfterSeconds:0});
const hash=token=>createHash('sha256').update(token).digest('hex');
const app=appBase();
app.post('/register',async(req,res)=>{
  const name=text(req.body.name,2,60), email=text(req.body.email,5,120).toLowerCase(), password=text(req.body.password,10,128);
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw fail(400,'Некорректная почта');
  const salt=randomBytes(16).toString('hex'), digest=(await scrypt(password,salt,64)).toString('hex');
  const id=randomUUID(); await users.insertOne({id,name,email,salt,digest}); res.status(201).json({id,name,email});
});
app.post('/login',async(req,res)=>{
  const email=text(req.body.email,5,120).toLowerCase(), password=text(req.body.password,1,128), user=await users.findOne({email});
  const digest=await scrypt(password,user?.salt || 'invalid-account-salt',64);
  if(!user || !timingSafeEqual(digest,Buffer.from(user.digest,'hex'))) throw fail(401,'Неверная почта или пароль');
  const token=randomBytes(32).toString('hex'); await sessions.insertOne({_id:hash(token),userId:user.id,expiresAt:new Date(Date.now()+8*3600000)});
  res.json({token,user:{id:user.id,name:user.name,email:user.email}});
});
app.get('/session',async(req,res)=>{
  const token=req.get('X-Session') || '', session=await sessions.findOne({_id:hash(token),expiresAt:{$gt:new Date()}});
  if(!session) throw fail(401,'Необходим вход'); const user=await users.findOne({id:session.userId}); if(!user) throw fail(401,'Пользователь не найден');
  res.json({id:user.id,name:user.name,email:user.email});
});
app.post('/logout',async(req,res)=>{await sessions.deleteOne({_id:hash(req.get('X-Session') || '')}); res.json({ok:true});});
errors(app); listen(app,Number(process.env.PORT || 3001));
