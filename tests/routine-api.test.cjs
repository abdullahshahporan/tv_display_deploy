const { test } = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const load = Module._load;
Module._load = function(id, ...args) { return id === 'server-only' ? {} : load.call(this, id, ...args); };
const { NextRequest } = require('next/server');
const admin = require('../src/lib/supabaseAdmin.ts');
const auth = require('../src/lib/serverAuth.ts');
auth.requireServerSession = async () => ({ user: { id:'admin',role:'admin' } });
admin.isSupabaseAdminConfigured = () => true;
const notifications = require('../src/lib/notifications.ts');
notifications.buildStudentAudience = () => ({});
notifications.createNotification = async () => { throw new Error('simulated notification failure'); };
let notifiedTeachers=[];
notifications.notifyTeacherScheduleChanged = async (options) => { notifiedTeachers.push(options.teacherUserId); };
notifications.notifyStudentCourseAssigned = async () => {};
notifications.notifyTeacherCourseAssigned = async () => {};
require('../src/lib/pushDispatch.ts').dispatchPendingPushNotifications = async () => {};
let tables, writes;
function reset() {
  writes=[];
  notifiedTeachers=[];
  tables={ rooms:[{room_number:'501'},{room_number:'104'}], courses:[{id:'c1',code:'CSE 4105',title:'Demo'}],
    teachers:[{user_id:'t1',teacher_uid:'SH',full_name:'Demo SH'},{user_id:'t2',teacher_uid:'NFS',full_name:'Demo NFS'}],
    course_offerings:[{id:'o1',course_id:'c1',teacher_user_id:'t1',term:'4-1',session:'2024-2025',is_active:true},{id:'o2',course_id:'c1',teacher_user_id:'t2',term:'4-1',session:'2024-2025',is_active:true}], routine_slots:[] };
}
function decorate(table,row) {
  if(table==='routine_slots') return {...row,course_offerings:decorate('course_offerings',tables.course_offerings.find(o=>o.id===row.offering_id))};
  if(table==='course_offerings') return {...row,courses:tables.courses.find(c=>c.id===row.course_id)};
  return row;
}
admin.getSupabaseAdmin = () => ({from(table) {
  let filters=[],mode='read',payload,one=false,max=Infinity;
  const query={ select(){return query},order(){return query},limit(n){max=n;return query},
    eq(k,v){filters.push(r=>r[k]===v);return query},neq(k,v){filters.push(r=>r[k]!==v);return query},
    is(k,v){filters.push(r=>(r[k]??null)===v);return query},in(k,v){filters.push(r=>v.includes(r[k]));return query},
    lt(k,v){filters.push(r=>r[k]<v);return query},gt(k,v){filters.push(r=>r[k]>v);return query},
    gte(k,v){filters.push(r=>r[k]>=v);return query},lte(k,v){filters.push(r=>r[k]<=v);return query},
    not(k,_op,v){filters.push(r=>r[k]!==v);return query},
    insert(value){mode='insert';payload=Array.isArray(value)?value:[value];return query},
    single(){one=true;return query},maybeSingle(){one=true;return query},
    then(resolve,reject){return Promise.resolve().then(()=>{
      let result;
      if(mode==='insert') {
        writes.push({table,payload});
        result=payload.map((row,index)=>({is_active:true,id:`new-${writes.length}-${index}`,...row}));
        (tables[table] ||= []).push(...result);
      } else result=(tables[table]||[]).filter(r=>filters.every(f=>f(r))).slice(0,max);
      const data=result.map(r=>decorate(table,r));
      return {data:one?(data[0]||null):data,error:null};
    }).then(resolve,reject)} };
  return query;
} });
const routine=require('../src/app/api/routine-slots/route.ts');
const bulk=require('../src/app/api/routine-slots/bulk/route.ts');
const allocation=require('../src/app/api/course-offerings/route.ts');
const req=(url,body)=>new NextRequest(`http://localhost/api/${url}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
const slot={day_of_week:0,start_time:'09:40:00',end_time:'10:30:00',section:'A',room_number:'501'};

test('manual combined class saves both teachers in one database statement despite notification failure',async()=>{
  reset();
  const response=await routine.POST(req('routine-slots',{...slot,offering_ids:['o1','o2']}));
  assert.equal(response.status,200,await response.text());
  assert.equal(tables.routine_slots.length,2);
  assert.equal(writes.filter(w=>w.table==='routine_slots').length,1);
  assert.deepEqual(notifiedTeachers.sort(),['t1','t2']);
});

test('combined CSV row with one busy teacher saves none of that row',async()=>{
  reset();
  tables.routine_slots.push({...slot,id:'busy',offering_id:'o2',room_number:'104'});
  const response=await bulk.POST(req('routine-slots/bulk',{items:[{...slot,course_code:'CSE 4105',course_type:'Theory',teacher_name:'SH/NFS',term:'4-1',session:'2024-2025'}]}));
  const result=await response.json();
  assert.equal(result.inserted,0);
  assert.equal(result.errors.length,1);
  assert.equal(tables.routine_slots.length,1);
});

test('combined CSV re-upload is idempotent',async()=>{
  reset();
  const body={items:[{...slot,course_code:'CSE 4105',course_type:'Theory',teacher_name:'SH/NFS',term:'4-1',session:'2024-2025'}]};
  assert.equal((await (await bulk.POST(req('routine-slots/bulk',body))).json()).inserted,2);
  assert.equal((await (await bulk.POST(req('routine-slots/bulk',body))).json()).inserted,0);
  assert.equal(tables.routine_slots.length,2);
});

test('manual visiting assignment stays out of Teacher Info and department assignment permits a new session',async()=>{
  reset();
  const visiting=await allocation.POST(req('course-offerings',{course_id:'c1',external_teacher_name:'VISIT1',term:'4-1',session:'2024-2025',section:'A'}));
  assert.equal(visiting.status,200,await visiting.text());
  assert.equal(writes.some(w=>['teachers','profiles'].includes(w.table)),false);
  assert.equal(tables.course_offerings.at(-1).external_teacher_name,'VISIT1');
  assert.equal(tables.course_offerings.at(-1).teacher_user_id,null);
  const next=await allocation.POST(req('course-offerings',{course_id:'c1',teacher_user_id:'t1',term:'4-1',session:'2025-2026',section:'A'}));
  assert.equal(next.status,200,await next.text());
});

test('explicit offering term and date-scoped session filters are authoritative',async()=>{
  reset();
  tables.course_offerings[0].term='4-2';
  tables.routine_slots.push({...slot,id:'existing',offering_id:'o1'});
  let response=await routine.GET(new NextRequest('http://localhost/api/routine-slots?term=4-1'));
  assert.deepEqual(await response.json(),[]);
  response=await routine.GET(new NextRequest('http://localhost/api/routine-slots?date=2026-11-29&term=4-2&session=2025-2026'));
  assert.deepEqual(await response.json(),[]);
  response=await routine.GET(new NextRequest('http://localhost/api/routine-slots?date=2026-11-29&term=4-2&session=2024-2025'));
  assert.equal((await response.json()).length,1);
});
