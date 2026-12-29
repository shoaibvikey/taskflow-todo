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
  return {version:HEALTH_VERSION,settings:{age:'',sex:'',heightCm:'',weightKg:'',activity:'',targetCalories:'',fastHours:12},
    meals:[],fasts:[],activeFast:null};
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
  if (s.sex && !['male','female'].includes(s.sex)) return 'Choose an equation option.';
  if (s.activity && !ACTIVITY_LEVELS.some(a=>a.id===s.activity)) return 'Choose an activity level.';
  return '';
}
// Mifflin–St Jeor predicts resting expenditure in adults. Activity multipliers
// are rough estimates and do not measure actual energy expenditure.
export function energyEstimate(s) {
  if (validHealthSettings(s) || !numberIn(s.age,18,120) || !Number.isInteger(Number(s.age)) ||
    !numberIn(s.heightCm,50,260) || !numberIn(s.weightKg,20,500) || !['male','female'].includes(s.sex)) return null;
  const activity=ACTIVITY_LEVELS.find(a=>a.id===s.activity);
  if (!activity) return null;
  const resting=10*Number(s.weightKg)+6.25*Number(s.heightCm)-5*Number(s.age)+(s.sex==='male'?5:-161);
  if (resting<=0) return null;
  return {resting:Math.round(resting),maintenance:Math.round(resting*activity.factor)};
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
  const meals=value.meals.map(({id,day,type,name,calories,protein,carbs,fat})=>({id,day,type,name:name.trim(),calories:Number(calories),
    protein:protein==null||protein===''?'':Number(protein),carbs:carbs==null||carbs===''?'':Number(carbs),fat:fat==null||fat===''?'':Number(fat)}));
  const fasts=value.fasts.map(({id,start,end,goalHours})=>({id,start,end,goalHours:Number(goalHours)}));
  const activeFast=active?{id:active.id,start:active.start,goalHours:Number(active.goalHours)}:null;
  const result={version:HEALTH_VERSION,settings,meals,fasts,activeFast};
  return new TextEncoder().encode(JSON.stringify(result)).length<=900000?result:null;
}
