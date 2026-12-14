import {randomUUID} from 'node:crypto';
import {appBase,db,errors,fail,listen,text,integer,membership} from '../lib/common.js';
import {canTransition,chooseAssignee} from '../lib/domain.js';
const database=await db('familyflow_tasks'), tasks=database.collection('tasks');
await tasks.createIndex({id:1},{unique:true}); await tasks.createIndex({familyId:1,status:1,dueDate:1});
const app=appBase();
app.use('/families/:familyId',async(req,res,next)=>{req.userId=text(req.get('X-User-Id')); req.family=await membership(req.params.familyId,req.userId); req.member=req.family.members.find(m=>m.userId===req.userId); next();});
const clean=t=>{const {_id,...rest}=t;return rest;};
app.get('/families/:familyId/tasks',async(req,res)=>res.json((await tasks.find({familyId:req.params.familyId}).sort({dueDate:1,id:1}).limit(1000).toArray()).map(clean)));
app.post('/families/:familyId/tasks',async(req,res)=>{
  if(req.member.role!=='owner') throw fail(403,'Задачи создаёт организатор');
  const title=text(req.body.title,2,120), category=text(req.body.category,1,30), effort=integer(req.body.effort,1,10), dueDate=text(req.body.dueDate,10,10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(dueDate) || Number.isNaN(Date.parse(dueDate)) || new Date(dueDate).toISOString().slice(0,10)!==dueDate) throw fail(400,'Некорректная дата');
  const assigneeId=req.body.assigneeId || null;
  if(assigneeId && !req.family.members.some(m=>m.active && m.userId===assigneeId)) throw fail(400,'Исполнитель не состоит в семье');
  const now=new Date().toISOString(), task={id:randomUUID(),familyId:req.params.familyId,title,category,effort,dueDate,assigneeId,status:'todo',version:1,createdAt:now,history:[{at:now,actorId:req.userId,action:'created'}]};
  await tasks.insertOne(task); res.status(201).json(clean(task));
});
app.patch('/families/:familyId/tasks/:id',async(req,res)=>{
  const version=integer(req.body.version,1,Number.MAX_SAFE_INTEGER), query={id:req.params.id,familyId:req.params.familyId}, task=await tasks.findOne(query);
  if(!task) throw fail(404,'Задача не найдена');
  const changes={}, action=req.body.action;
  if(action==='status') {
    if(req.member.role!=='owner' && task.assigneeId!==req.userId) throw fail(403,'Менять статус может исполнитель');
    if(!canTransition(task.status,req.body.status)) throw fail(409,'Недопустимый переход состояния'); changes.status=req.body.status;
  } else if(action==='assign' || action==='auto') {
    if(req.member.role!=='owner') throw fail(403,'Распределение доступно организатору');
    if(['done','cancelled'].includes(task.status)) throw fail(409,'Задача закрыта');
    if(action==='auto') {
      const snapshot=await tasks.find({familyId:task.familyId,status:{$in:['todo','doing']}}).toArray();
      changes.assigneeId=chooseAssignee(req.family.members,snapshot,task.id)?.id;
    } else changes.assigneeId=text(req.body.assigneeId);
    if(!req.family.members.some(m=>m.active && m.userId===changes.assigneeId)) throw fail(400,'Нет подходящего исполнителя');
  } else throw fail(400,'Неизвестное действие');
  const updated=await tasks.findOneAndUpdate({...query,version},{$set:changes,$inc:{version:1},$push:{history:{$each:[{at:new Date().toISOString(),actorId:req.userId,action,...changes}],$slice:-100}}},{returnDocument:'after'});
  if(!updated) throw fail(409,'Задача изменена. Обновите список'); res.json(clean(updated));
});
errors(app); listen(app,Number(process.env.PORT || 3003));
