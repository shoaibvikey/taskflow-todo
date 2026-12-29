import test from 'node:test';
import assert from 'node:assert/strict';
import {
  emptyHealth, normalizeHealth, validHealthSettings, energyEstimate, macroCalories,
  bodyMassIndex, bmiCategory, caloriePlan, dailyBalance, planForDay, snapshotHealthDay, weightForDay, reopenHealthDay,
  validateMeal, daySummary, calorieDifference, fastElapsed, durationLabel, validHealthDay, shiftHealthDay,
} from '../src/health.js';

const meal={id:'meal-1',day:'2026-12-22',type:'Lunch',name:'Rice',calories:400,protein:'',carbs:'',fat:''};
test('adult estimates require complete settings and use the selected equation and activity',()=>{
  const s={...emptyHealth().settings,age:30,sex:'male',heightCm:180,weightKg:80,activity:'moderate'};
  assert.deepEqual(energyEstimate(s),{resting:1780,maintenance:2759});
  assert.deepEqual(energyEstimate({...s,sex:'female'}),{resting:1614,maintenance:2502});
  assert.equal(energyEstimate({...s,age:17}),null);
  assert.equal(energyEstimate({...s,activity:''}),null);
  assert.ok(validHealthSettings({...s,fastHours:25}));
  assert.ok(validHealthSettings({...s,weightKg:-1}));
});
test('macro estimates, daily totals and comparisons handle zero and missing values',()=>{
  assert.equal(macroCalories(10,20,5),165);
  assert.equal(macroCalories(-1,0,0),null);
  assert.equal(macroCalories('', '', ''),0);
  assert.equal(daySummary([meal,{...meal,id:'m2',calories:250},{...meal,day:'2026-12-21'}],meal.day).calories,650);
  assert.equal(calorieDifference(650,800),-150);
  assert.equal(calorieDifference(650,''),null);
  assert.equal(calorieDifference(650,500),150);
});
test('calendar dates and elapsed fasting time handle boundaries',()=>{
  assert.equal(validHealthDay('2026-02-30'),false);
  assert.equal(shiftHealthDay('2026-12-31',1),'2027-01-01');
  assert.equal(shiftHealthDay('2024-03-01',-1),'2024-02-29');
  assert.equal(fastElapsed('2026-12-22T00:00:00Z','2026-12-22T12:30:00Z'),45000000);
  assert.equal(fastElapsed('bad','bad'),0);
  assert.equal(durationLabel(45000000),'12h 30m');
});
test('journal imports reject invalid data and discard unknown fields',()=>{
  const j={...emptyHealth(),meals:[{...meal,unexpected:'discard'}],fasts:[
    {id:'fast-1',start:'2026-12-21T00:00:00Z',end:'2026-12-21T12:00:00Z',goalHours:12}
  ]};
  const normalized=normalizeHealth(j);
  assert.equal(normalized.meals[0].unexpected,undefined);
  assert.equal(normalized.fasts[0].goalHours,12);
  for (const bad of [
    {...j,version:2}, {...j,meals:[{...meal,name:42}]}, {...j,meals:[{...meal,calories:true}]},
    {...j,meals:[meal,meal]}, {...j,fasts:[{...j.fasts[0],end:'2026-12-20T00:00:00Z'}]},
    {...j,activeFast:{id:'fast-1',start:'2026-12-21T00:00:00Z',goalHours:12}},
    {...j,settings:{...j.settings,age:15}},
  ]) assert.equal(normalizeHealth(bad),null);
  assert.ok(validateMeal({...meal,calories:10001}));
});

test('BMI and automatic targets use profile settings with conservative review states',()=>{
  const s={...emptyHealth().settings,age:30,sex:'male',heightCm:180,weightKg:80,activity:'moderate'};
  const p=caloriePlan(s);
  assert.equal(p.bmi.toFixed(1),'24.7');
  assert.equal(p.category,'Healthy weight');
  assert.equal(p.maintenance,2759);
  assert.equal(p.target,2509);
  assert.equal(p.goalDeficit,250);
  assert.equal(bmiCategory(p.bmi,19),null);
  assert.equal(bodyMassIndex('',180),null);
  assert.equal(caloriePlan({...s,weightKg:55}).target,null);
  assert.equal(caloriePlan({...s,excludeEnergyEstimate:true}).maintenance,null);
  assert.equal(caloriePlan({...s,deficitGoal:0}).target,2759);
});
test('daily plans retain historical estimates and balances exclude unlogged days',()=>{
  const j=emptyHealth();
  j.settings={...j.settings,age:30,sex:'male',heightCm:180,weightKg:80,activity:'moderate'};
  const saved=snapshotHealthDay(j,'2026-12-21');
  const changed={...saved,settings:{...saved.settings,weightKg:75},weightLogs:[{day:'2026-12-22',weightKg:75}]};
  assert.equal(planForDay(changed,'2026-12-21').maintenance,2759);
  assert.equal(weightForDay(changed,'2026-12-22'),75);
  assert.deepEqual(dailyBalance(2000,planForDay(changed,'2026-12-21')),{deficit:759,remaining:509});
  assert.deepEqual(dailyBalance(3000,planForDay(changed,'2026-12-21')),{deficit:-241,remaining:-491});
  assert.equal(dailyBalance(0,planForDay(changed,'2026-12-21'),false),null);
  const complete={...saved,completedDays:['2026-12-21']};
  assert.deepEqual(reopenHealthDay(complete,'2026-12-21').completedDays,[]);
  assert.ok(normalizeHealth(complete));
  assert.equal(planForDay({...changed,settings:{...changed.settings,excludeEnergyEstimate:true}},'2026-12-21').maintenance,null);
});
test('older journals upgrade to automatic planning without losing meal history',()=>{
  const old={version:1,settings:{age:30,sex:'male',heightCm:180,weightKg:80,activity:'moderate',targetCalories:2000,fastHours:12},
    meals:[meal],fasts:[],activeFast:null};
  const upgraded=normalizeHealth(old);
  assert.equal(upgraded.settings.targetMode,'auto');
  assert.equal(upgraded.settings.targetCalories,2000);
  assert.deepEqual(upgraded.weightLogs,[]);
  assert.equal(upgraded.meals[0].calories,400);
  assert.equal(normalizeHealth({...upgraded,weightLogs:[{day:'2026-12-22',weightKg:-1}]}),null);
  assert.equal(normalizeHealth({...upgraded,completedDays:['bad']}),null);
});
