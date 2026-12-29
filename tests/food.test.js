import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {searchFoods,foodTotals} from '../src/food.js';
import {emptyHealth,normalizeHealth} from '../src/health.js';
const foods=JSON.parse(await readFile(new URL('../src/food-catalog.json',import.meta.url),'utf8'));
const byId=new Map(foods.map(f=>[f[0],f]));
test('USDA catalog searches and calculates portions without a network request',()=>{
  assert.equal(foods.length,7793);
  assert.equal(searchFoods(foods,'bananas raw')[0][0],173944);
  assert.equal(searchFoods(foods,'',5).length,0);
  assert.deepEqual(foodTotals([{id:173944,grams:100},{id:173424,grams:50}],byId),
    {calories:167,protein:7.4,carbs:23.4,fat:5.6});
  assert.equal(foodTotals([{id:0,grams:100}],byId),null);
  assert.equal(foodTotals([{id:173944,grams:-1}],byId),null);
});
test('food portions survive journal round trips and invalid portions are rejected',()=>{
  const meal={id:'m',day:'2026-12-22',type:'Snack',name:'Banana',calories:89,foods:[{id:173944,grams:100}]};
  const journal={...emptyHealth(),meals:[meal]};
  assert.deepEqual(normalizeHealth(journal).meals[0].foods,meal.foods);
  assert.equal(normalizeHealth({...journal,meals:[{...meal,foods:[{id:173944,grams:0}]}]}),null);
});
