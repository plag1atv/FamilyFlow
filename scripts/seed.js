// Explicit opt-in command; never runs at service startup. Does not erase data.
import {MongoClient} from 'mongodb';
import {scrypt as scryptCb,randomBytes} from 'node:crypto';
import {promisify} from 'node:util';
const scrypt=promisify(scryptCb),client=new MongoClient(process.env.MONGO_URL || 'mongodb://127.0.0.1:27017');
await client.connect();
try{
 const password=process.env.DEMO_PASSWORD;
 if(!password || password.length<10)throw Error('Set DEMO_PASSWORD (10+ characters) explicitly');
 const members=[{userId:'demo-timur',name:'Тимур',role:'owner',active:true,capacity:2},{userId:'demo-anna',name:'Анна',role:'member',active:true,capacity:2},{userId:'demo-ivan',name:'Иван',role:'member',active:true,capacity:1}];
 for(const m of members){const email=m.userId+'@example.test',salt=randomBytes(16).toString('hex'),digest=(await scrypt(password,salt,64)).toString('hex');await client.db('familyflow_auth').collection('users').updateOne({email},{$setOnInsert:{id:m.userId,name:m.name,email,salt,digest}},{upsert:true});}
 await client.db('familyflow_family').collection('families').updateOne({id:'demo-family'},{$setOnInsert:{id:'demo-family',name:'Семья Каюмовых',inviteCode:randomBytes(12).toString('hex'),members}},{upsert:true});
 const records=[['Приготовить ужин','Кухня',4,'demo-timur','doing'],['Пропылесосить гостиную','Уборка',3,'demo-anna','todo'],['Полить растения','Забота',1,'demo-ivan','todo'],['Купить продукты на неделю','Покупки',5,null,'todo'],['Разобрать посудомойку','Кухня',2,'demo-ivan','done'],['Протереть кухонные поверхности','Уборка',2,'demo-anna','done']];
 for(const [i,r] of records.entries()){const [title,category,effort,assigneeId,status]=r,id=`demo-task-${i+1}`,now=new Date().toISOString();await client.db('familyflow_tasks').collection('tasks').updateOne({id},{$setOnInsert:{id,familyId:'demo-family',title,category,effort,assigneeId,status,dueDate:new Date(Date.now()+86400000).toISOString().slice(0,10),version:1,createdAt:now,history:[{at:now,actorId:'demo-timur',action:'created'}]}},{upsert:true});}
 console.log('Demo records inserted if absent. Login: demo-timur@example.test; password: DEMO_PASSWORD you supplied.');
}finally{await client.close();}
