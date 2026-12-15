const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { validateRoutineTime, validateRoutineDates, routineConflict, routineCandidateFromRow } = require('../src/lib/routineValidation.ts');
const { parseCSV } = require('../src/components/upload/csvParser.ts');
const { createRoutineUploadConfig } = require('../src/components/upload/configs.ts');
const { buildRoutineCells } = require('../src/modules/ClassRoutine/helpers.ts');
const { mergeTvSnapshots } = require('../shared/tv-display/domain.ts');

test('invalid routine days, times, breaks and reversed dates are rejected', () => {
  for (const [day, start, end] of [[0,'25:00','26:00'],[0,'10:70','11:30'],[0,'10:40','10:40'],[5,'08:00','08:50'],[0,'09:40','11:30'],[0,'12:20','15:20']]) {
    assert.ok(validateRoutineTime(day,start,end), `${day} ${start}-${end}`);
  }
  assert.equal(validateRoutineTime(3,'10:40','13:10'), null);
  assert.equal(validateRoutineTime(2,'14:30','17:00'), null);
  assert.ok(validateRoutineDates('2026-02-30',null));
  assert.ok(validateRoutineDates('2026-11-30','2026-11-01'));
});

test('combined teachers and parallel classes work while teacher/room clashes fail', () => {
  const base = { roomNumber:'501',dayOfWeek:0,startTime:'08:00',endTime:'08:50',courseId:'c1',teacherUserId:'t1',section:'A',classLabel:'',term:'4-1',session:'2024-2025',validFrom:null,validUntil:null };
  assert.equal(routineConflict(base,{...base,teacherUserId:'t2'}),null);
  assert.ok(routineConflict(base,{...base}));
  assert.ok(routineConflict(base,{...base,courseId:'c2',teacherUserId:'t2'}));
  assert.ok(routineConflict(base,{...base,roomNumber:'104',courseId:'c2'}));
  assert.equal(routineConflict(base,{...base,roomNumber:'104',courseId:'c2',teacherUserId:'t2',classLabel:'A2/A1'}),null);
  assert.ok(routineConflict({...base,teacherUserId:null,teacherCode:'EXT'},{...base,roomNumber:'104',teacherUserId:null,teacherCode:'ext'}));
  assert.equal(routineConflict({...base,validUntil:'2026-10-31'},{...base,validFrom:'2026-11-01'}),null);
  assert.equal(routineConflict(base,{...base,validFrom:'2020-01-05',validUntil:'2020-01-05'}),null);
});

test('overlapping classes starting inside a long lab and break columns stay visible', () => {
  const slots=[{id:'lab',day_of_week:0,start_time:'08:00',end_time:'10:30'}, {id:'theory',day_of_week:0,start_time:'08:50',end_time:'09:40'}];
  const cells=buildRoutineCells(slots,0);
  assert.deepEqual(cells.slice(0,3).map(cell=>[cell.start,cell.span,cell.slots.map(s=>s.id)]),[[0,1,['lab']],[1,1,['lab','theory']],[2,1,['lab']]]);
  const acrossBreak=buildRoutineCells([{id:'legacy',day_of_week:0,start_time:'08:00',end_time:'13:10'}],0);
  assert.deepEqual(acrossBreak.slice(0,2).map(cell=>[cell.start,cell.span]),[[0,3],[3,3]]);
});

test('global override deletions survive snapshot merging and empty settings snapshots', () => {
  const base={target:'TV1',revisions:{settings:'a'},content:{settings:{events_flex_TV1:'30',events_flex_all:'56'}},schemaVersion:2};
  const next=mergeTvSnapshots(base,{...base,revisions:{settings:'b'},content:{settings:{events_flex_all:'70'}}});
  assert.deepEqual(next.content.settings,{events_flex_all:'70'});
  assert.deepEqual(mergeTvSnapshots(next,{...next,content:{events:[]}}).content.settings,{events_flex_all:'70'});
  assert.deepEqual(mergeTvSnapshots(next,{...next,content:{settings:{}}}).content.settings,{});
});

test('reference photo routine imports all 23 rows without room or teacher clashes', () => {
  const config=createRoutineUploadConfig('4-1','2024-2025','A');
  const parsed=parseCSV(fs.readFileSync('sample-csv/reference-routine/04-class-routine.csv','utf8'),config.columns);
  assert.deepEqual(parsed.errors,[]);
  const result=config.transformForApi(parsed.records);
  assert.deepEqual(result.errors,[]);
  assert.equal(result.items.length,23);
  const candidates=result.items.flatMap(row=>(row.teacher_name ? row.teacher_name.split('/') : ['']).map(teacher=>routineCandidateFromRow({...row,
    course_offerings:{course_id:row.course_code,teacher_user_id:teacher || null,term:row.term,session:row.session}})));
  for(let i=0;i<candidates.length;i++) for(let j=i+1;j<candidates.length;j++) assert.equal(routineConflict(candidates[i],candidates[j]),null,`${i}/${j}`);
  assert.equal(result.items.filter(row=>row.slot_kind==='supervisor').length,2);
  assert.equal(result.items.filter(row=>row.day_of_week===2 && row.start_time==='14:30').length,2);
  assert.equal(result.items.filter(row=>row.day_of_week===3 && row.start_time==='10:40').length,2);
});
