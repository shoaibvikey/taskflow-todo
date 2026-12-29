// USDA FoodData Central SR Legacy, April 2018. Values are per 100 g.
let catalogPromise;
export function loadFoodCatalog() {
  if (!catalogPromise) catalogPromise=import('./food-catalog.json').then(({default:foods})=>({
    foods,byId:new Map(foods.map(food=>[food[0],food])),
  })).catch(error=>{catalogPromise=null;throw error;});
  return catalogPromise;
}
export function searchFoods(foods,query,limit=12) {
  const words=query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const exact=words.join(' ');
  return foods.map(food=>{
    const name=food[1].toLowerCase();
    return {food,score:words.every(word=>name.includes(word))?
      (name.startsWith(exact)?0:words.every(word=>name.split(/[^a-z0-9]+/).some(part=>part.startsWith(word)))?1:2):3};
  }).filter(row=>row.score<3).sort((a,b)=>a.score-b.score||a.food[1].localeCompare(b.food[1])).slice(0,limit).map(row=>row.food);
}
export function foodTotals(portions,byId) {
  if (!portions.length) return null;
  const total=[0,0,0,0];
  for (const {id,grams} of portions) {
    const food=byId.get(Number(id)), amount=Number(grams);
    if (!food || !Number.isFinite(amount) || amount<=0 || amount>5000) return null;
    for (let i=0;i<4;i++) total[i]+=food[i+2]*amount/100;
  }
  return {calories:Math.round(total[0]),protein:Math.round(total[1]*10)/10,
    carbs:Math.round(total[2]*10)/10,fat:Math.round(total[3]*10)/10};
}
