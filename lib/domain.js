export const transitions={todo:['doing','cancelled'],doing:['done','todo','cancelled'],done:[],cancelled:[]};
export function canTransition(from,to) { return transitions[from]?.includes(to) || false; }
export function chooseAssignee(members,tasks,excludedTaskId) {
  const eligible=members.filter(m=>m.active);
  const ranked=eligible.map(m=>({id:m.userId,load:tasks.filter(t=>t.id!==excludedTaskId && t.assigneeId===m.userId && ['todo','doing'].includes(t.status)).reduce((n,t)=>n+t.effort,0)/m.capacity}));
  ranked.sort((a,b)=>a.load-b.load || a.id.localeCompare(b.id,'en'));
  return ranked[0] || null;
}
