export const HEALTH_VERSION = 1;
export const MEAL_TYPES = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];
export const ACTIVITY_LEVELS = [
  { id:'sedentary', label:'Mostly seated', factor:1.2 },
  { id:'light', label:'Light activity', factor:1.375 },
  { id:'moderate', label:'Moderate activity', factor:1.55 },
  { id:'active', label:'High activity', factor:1.725 },
  { id:'very-active', label:'Very high activity', factor:1.9 },
];
export function localDate(date=new Date()) {
  return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
}
export function validHealthDay(day) {
  return /^\d{4}-\d{2}-\d{2}$/.test(day||'') && Number.isFinite(Date.parse(day+'T12:00:00Z')) &&
    new Date(day+'T12:00:00Z').toISOString().slice(0,10)===day;
}
export function shiftHealthDay(day,n) {
  const d=new Date(day+'T12:00:00Z'); d.setUTCDate(d.getUTCDate()+n); return d.toISOString().slice(0,10);
}
export function emptyHealth() {
  return {version:HEALTH_VERSION,settings:{age:'',sex:'',heightCm:'',weightKg:'',activity:'',targetCalories:'',fastHours:12,
    targetMode:'auto',deficitGoal:250,excludeEnergyEstimate:false},meals:[],fasts:[],activeFast:null,weightLogs:[],dayPlans:[],completedDays:[]};
}
const numberIn = (value,min,max) => (typeof value==='number'||typeof value==='string'&&value.trim()!=='') && Number.isFinite(Number(value)) &&
  Number(value)>=min && Number(value)<=max;
export function validHealthSettings(s) {
  if (!s || typeof s!=='object' || ['sex','activity'].some(k=>typeof s[k]!=='string')) return 'Choose valid health settings.';
  if (s.age!=='' && (!numberIn(s.age,18,120)||!Number.isInteger(Number(s.age)))) return 'Age must be 18 or older for the adult estimate.';
  if (s.heightCm!=='' && !numberIn(s.heightCm,50,260)) return 'Enter a valid height in cm.';
  if (s.weightKg!=='' && !numberIn(s.weightKg,20,500)) return 'Enter a valid weight in kg.';
  if (s.targetCalories!=='' && !numberIn(s.targetCalories,1,10000)) return 'Enter a valid calorie target.';
  if (!numberIn(s.fastHours,1,24)) return 'Choose a fasting timer goal between 1 and 24 hours.';
  if (!['auto','manual'].includes(s.targetMode) || !numberIn(s.deficitGoal,0,1000)) return 'Choose a valid calorie goal.';
  if (typeof s.excludeEnergyEstimate!=='boolean') return 'Choose valid health settings.';
  if (s.targetMode==='manual' && !numberIn(s.targetCalories,1,10000)) return 'Enter a daily calorie target for manual mode.';
  if (s.sex && !['male','female'].includes(s.sex)) return 'Choose an equation option.';
  if (s.activity && !ACTIVITY_LEVELS.some(a=>a.id===s.activity)) return 'Choose an activity level.';
  return '';
}
// Mifflin–St Jeor predicts resting expenditure in adults. Activity multipliers
// are rough estimates and do not measure actual energy expenditure.
export function energyEstimate(s) {
  if (validHealthSettings(s) || s.excludeEnergyEstimate || !numberIn(s.age,18,120) || !Number.isInteger(Number(s.age)) ||
    !numberIn(s.heightCm,50,260) || !numberIn(s.weightKg,20,500) || !['male','female'].includes(s.sex)) return null;
  const activity=ACTIVITY_LEVELS.find(a=>a.id===s.activity);
  if (!activity) return null;
  const resting=10*Number(s.weightKg)+6.25*Number(s.heightCm)-5*Number(s.age)+(s.sex==='male'?5:-161);
  if (resting<=0) return null;
  return {resting:Math.round(resting),maintenance:Math.round(resting*activity.factor)};
}
export function bodyMassIndex(weightKg,heightCm) {
  if (!numberIn(weightKg,20,500) || !numberIn(heightCm,50,260)) return null;
  return Number(weightKg)/(Number(heightCm)/100)**2;
}
export function bmiCategory(bmi,age) {
  // Adult BMI categories apply from age 20. Younger people need age-specific assessment.
  if (!Number.isFinite(bmi) || !numberIn(age,20,120)) return null;
  return bmi<18.5?'Underweight':bmi<25?'Healthy weight':bmi<30?'Overweight':'Obesity range';
}
export function caloriePlan(settings) {
  const estimate=energyEstimate(settings);
  const bmi=bodyMassIndex(settings.weightKg,settings.heightCm);
  const manual=settings.targetMode==='manual' && numberIn(settings.targetCalories,1,10000);
  const requested=manual?Math.round(Number(settings.targetCalories)):estimate?estimate.maintenance-Number(settings.deficitGoal):null;
  const needsReview=requested!==null && estimate && requested<estimate.maintenance &&
    (bmi!==null && bmi<18.5 || Number(settings.age)<20);
  // Avoid presenting an unusually low calculated target as a goal.
  const tooLow=requested!==null && (requested<1000 || (estimate && requested<estimate.resting));
  const target=tooLow||needsReview||settings.excludeEnergyEstimate?null:requested;
  return {bmi,category:bmiCategory(bmi,settings.age),resting:estimate?.resting??null,
    maintenance:estimate?.maintenance??null,target,tooLow:Boolean(tooLow),needsReview:Boolean(needsReview),
    goalDeficit:estimate&&target!==null?estimate.maintenance-target:null};
}
export function weightForDay(journal,day) {
  const latest=(journal.weightLogs||[]).filter(w=>w.day<=day).sort((a,b)=>b.day.localeCompare(a.day))[0];
  return latest?Number(latest.weightKg):journal.settings.weightKg;
}
export function planForDay(journal,day) {
  if (journal.settings.excludeEnergyEstimate) return caloriePlan({...journal.settings,weightKg:weightForDay(journal,day)});
  const stored=(journal.dayPlans||[]).find(p=>p.day===day);
  return stored || caloriePlan({...journal.settings,weightKg:weightForDay(journal,day)});
}
export function snapshotHealthDay(journal,day,replace=false) {
  if (!validHealthDay(day)) return journal;
  const plans=journal.dayPlans||[];
  if (!replace && plans.some(p=>p.day===day)) return journal;
  const plan=caloriePlan({...journal.settings,weightKg:weightForDay(journal,day)});
  if (plan.maintenance===null && plan.target===null) return replace?{...journal,dayPlans:plans.filter(p=>p.day!==day)}:journal;
  const entry={day,...plan};
  return {...journal,dayPlans:[...plans.filter(p=>p.day!==day),entry]};
}
export function dailyBalance(calories,plan,hasMeals=true) {
  if (!hasMeals) return null;
  return {deficit:plan.maintenance===null?null:Math.round(plan.maintenance-calories),
    remaining:plan.target===null?null:Math.round(plan.target-calories)};
}
export function reopenHealthDay(journal,day) {
  return {...journal,completedDays:(journal.completedDays||[]).filter(d=>d!==day)};
}
export function macroCalories(protein,carbs,fat) {
  const values=[protein,carbs,fat].map(v=>v===''?0:Number(v));
  if (values.some(v=>!Number.isFinite(v)||v<0||v>1000)) return null;
  return Math.round(values[0]*4+values[1]*4+values[2]*9);
}
export function validateMeal(meal) {
  if (!meal || typeof meal.name!=='string' || !meal.name.trim() || meal.name.trim().length>120) return 'Enter a meal name up to 120 characters.';
  if (!validHealthDay(meal.day) || !MEAL_TYPES.includes(meal.type)) return 'Choose a valid date and meal type.';
  if (!numberIn(meal.calories,0,10000)) return 'Enter calories between 0 and 10,000.';
  for (const key of ['protein','carbs','fat']) if (meal[key]!=='' && meal[key]!=null && !numberIn(meal[key],0,1000))
    return 'Macro amounts must be between 0 and 1,000 grams.';
  if (meal.foods!=null && (!Array.isArray(meal.foods)||meal.foods.length>30||
    meal.foods.some(f=>!f||!Number.isSafeInteger(f.id)||f.id<1||!numberIn(f.grams,1,5000)) ||
    new Set(meal.foods.map(f=>f.id)).size!==meal.foods.length)) return 'Choose valid food portions.';
  return '';
}
export function daySummary(meals,day) {
  const rows=meals.filter(m=>m.day===day);
  return {rows,calories:rows.reduce((n,m)=>n+Number(m.calories||0),0)};
}
export function calorieDifference(consumed,reference) {
  return numberIn(reference,1,100000) ? Math.round(consumed-Number(reference)) : null;
}
export function fastElapsed(start,end=Date.now()) {
  const a=Date.parse(start), b=typeof end==='number'?end:Date.parse(end);
  return Number.isFinite(a)&&Number.isFinite(b)?Math.max(0,b-a):0;
}
export function durationLabel(ms) {
  const minutes=Math.floor(Math.max(0,ms)/60000);
  return Math.floor(minutes/60)+'h '+String(minutes%60).padStart(2,'0')+'m';
}
export function normalizeHealth(value) {
  const base=emptyHealth();
  if (!value || value.version!==HEALTH_VERSION || !value.settings || typeof value.settings!=='object' || !Array.isArray(value.meals) || !Array.isArray(value.fasts)) return null;
  const settings={...base.settings,...Object.fromEntries(Object.keys(base.settings).filter(k=>Object.hasOwn(value.settings,k)).map(k=>[k,value.settings[k]]))};
  // Older journals use automatic planning by default. Keep their target as an optional override.
  if (validHealthSettings(settings)) return null;
  const validId=id=>typeof id==='string' && id.length>0 && id.length<=100;
  const validTime=t=>typeof t==='string' && Number.isFinite(Date.parse(t));
  const validFast=f=>f && validId(f.id) && validTime(f.start) &&
    validTime(f.end) && Date.parse(f.end)>=Date.parse(f.start) && numberIn(f.goalHours,1,24);
  const active=value.activeFast;
  if (active && (!validId(active.id)||!validTime(active.start)||!numberIn(active.goalHours,1,24))) return null;
  if (value.meals.length>5000 || value.fasts.length>5000 || value.meals.some(m=>!m || !validId(m.id)||validateMeal(m)) ||
    value.fasts.some(f=>!validFast(f))) return null;
  if (new Set(value.meals.map(m=>m.id)).size!==value.meals.length ||
    new Set([...value.fasts.map(f=>f.id),...(active?[active.id]:[])]).size!==value.fasts.length+(active?1:0)) return null;
  const meals=value.meals.map(({id,day,type,name,calories,protein,carbs,fat,foods})=>({id,day,type,name:name.trim(),calories:Number(calories),
    protein:protein==null||protein===''?'':Number(protein),carbs:carbs==null||carbs===''?'':Number(carbs),fat:fat==null||fat===''?'':Number(fat),
    ...(foods?.length?{foods:foods.map(({id,grams})=>({id,grams:Number(grams)}))}:{})}));
  const fasts=value.fasts.map(({id,start,end,goalHours})=>({id,start,end,goalHours:Number(goalHours)}));
  const activeFast=active?{id:active.id,start:active.start,goalHours:Number(active.goalHours)}:null;
  const weightLogs=value.weightLogs??[], dayPlans=value.dayPlans??[], completedDays=value.completedDays??[];
  if (!Array.isArray(weightLogs)||!Array.isArray(dayPlans)||weightLogs.length>5000||dayPlans.length>5000 ||
    weightLogs.some(w=>!w||!validHealthDay(w.day)||!numberIn(w.weightKg,20,500)) ||
    new Set(weightLogs.map(w=>w.day)).size!==weightLogs.length) return null;
  const nullableNumber=(v,min,max)=>v===null||numberIn(v,min,max);
  if (dayPlans.some(p=>!p||!validHealthDay(p.day)||!nullableNumber(p.bmi,0.01,2000)||
    !nullableNumber(p.resting,1,20000)||!nullableNumber(p.maintenance,1,40000)||
    !nullableNumber(p.target,1,40000)||!nullableNumber(p.goalDeficit,-40000,40000)||
    !(p.category===null||['Underweight','Healthy weight','Overweight','Obesity range'].includes(p.category))||typeof p.tooLow!=='boolean') ||
    new Set(dayPlans.map(p=>p.day)).size!==dayPlans.length) return null;
  if (!Array.isArray(completedDays)||completedDays.length>5000||completedDays.some(d=>!validHealthDay(d)) ||
    new Set(completedDays).size!==completedDays.length) return null;
  const result={version:HEALTH_VERSION,settings,meals,fasts,activeFast,
    completedDays,
    weightLogs:weightLogs.map(({day,weightKg})=>({day,weightKg:Number(weightKg)})),
    dayPlans:dayPlans.map(({day,bmi,category,resting,maintenance,target,tooLow,needsReview,goalDeficit})=>({day,bmi,category,resting,maintenance,target,tooLow,needsReview:Boolean(needsReview),goalDeficit}))};
  return new TextEncoder().encode(JSON.stringify(result)).length<=900000?result:null;
}
