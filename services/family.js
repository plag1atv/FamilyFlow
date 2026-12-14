import {randomBytes,randomUUID} from 'node:crypto';
import {appBase,db,errors,fail,listen,text,integer} from '../lib/common.js';
const database=await db('familyflow_family'), families=database.collection('families');
await families.createIndex({id:1},{unique:true}); await families.createIndex({inviteCode:1},{unique:true}); await families.createIndex({'members.userId':1});
const app=appBase();
function safe(f,userId) { const member=f.members.find(m=>m.userId===userId && m.active); if(!member) throw fail(403,'Нет доступа к семье'); const { _id,inviteCode,...rest}=f; return {...rest,...(member.role==='owner'?{inviteCode}:{})}; }
app.get('/families',async(req,res)=>{const userId=text(req.get('X-User-Id')); const rows=await families.find({members:{$elemMatch:{userId,active:true}}}).toArray(); res.json(rows.map(f=>safe(f,userId)));});
app.post('/families',async(req,res)=>{
  const userId=text(req.get('X-User-Id')), name=text(req.body.name,2,60), displayName=text(req.body.displayName,2,60);
  const f={id:randomUUID(),name,inviteCode:randomBytes(12).toString('hex'),members:[{userId,name:displayName,role:'owner',active:true,capacity:1}]};
  await families.insertOne(f); res.status(201).json(safe(f,userId));
});
app.post('/join',async(req,res)=>{
  const userId=text(req.get('X-User-Id')), inviteCode=text(req.body.inviteCode,24,24), name=text(req.body.displayName,2,60);
  const f=await families.findOneAndUpdate({inviteCode,'members.userId':{$ne:userId}},{$push:{members:{userId,name,role:'member',active:true,capacity:1}}},{returnDocument:'after'});
  if(!f) throw fail(409,'Код не найден или вы уже в семье'); res.json(safe(f,userId));
});
app.get('/families/:id',async(req,res)=>{const f=await families.findOne({id:req.params.id}); if(!f) throw fail(404,'Семья не найдена'); res.json(safe(f,text(req.get('X-User-Id'))));});
app.patch('/families/:id/members/:userId',async(req,res)=>{
  const actor=text(req.get('X-User-Id')), capacity=integer(req.body.capacity,1,10);
  const f=await families.findOneAndUpdate({id:req.params.id,members:{$elemMatch:{userId:actor,role:'owner',active:true}},'members.userId':req.params.userId},{$set:{'members.$[member].capacity':capacity}},{arrayFilters:[{'member.userId':req.params.userId}],returnDocument:'after'});
  if(!f) throw fail(403,'Изменение запрещено'); res.json(safe(f,actor));
});
errors(app); listen(app,Number(process.env.PORT || 3002));
