import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const supabase = url && key ? createClient(url, key) : null;
export const colors = ['violet', 'blue', 'amber', 'rose', 'teal', 'slate'];
export const defaultProjects = [
  { id: 'work', name: 'Work', color: 'violet' },
  { id: 'personal', name: 'Personal', color: 'blue' },
  { id: 'ideas', name: 'Ideas', color: 'amber' },
];
export function dateKey(offset = 0) {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}
export function dateLabel(value) {
  if (!value) return 'No due date';
  if (value === dateKey()) return 'Today';
  if (value === dateKey(1)) return 'Tomorrow';
  if (value === dateKey(-1)) return 'Yesterday';
  return new Date(value + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}
export function initialData() {
  const examples = [
    ['Review project proposal', 'work', 'High', 0, false, 'Review the scope and share feedback with the team.'],
    ['Reply to client emails', 'work', 'Medium', 0, false, ''],
    ['Plan the week ahead', 'personal', 'Medium', 0, false, ''],
    ['Organize research notes', 'ideas', 'Low', 0, true, ''],
    ['Update project timeline', 'work', 'High', 0, true, ''],
    ['Prepare presentation outline', 'work', 'Medium', 1, false, ''],
    ['Book a dentist appointment', 'personal', 'Low', 2, false, ''],
  ];
  return { projects: defaultProjects, tasks: examples.map((e, i) => ({ id: 'sample-' + i, title: e[0], project_id: e[1], priority: e[2], due_date: dateKey(e[3]), completed: e[4], notes: e[5], created_at: new Date(Date.now() + i).toISOString() })) };
}
const storageKey = 'taskflow.workspace.v1';
export function readLocal() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved && Array.isArray(saved.tasks) && Array.isArray(saved.projects)) return saved;
  } catch { /* Start with the example workspace if storage is unavailable. */ }
  return initialData();
}
export function writeLocal(data) {
  try { localStorage.setItem(storageKey, JSON.stringify(data)); } catch { /* Storage may be disabled. */ }
}
export async function loadRemote(userId) {
  const seed = await supabase.from('projects').upsert(defaultProjects.map(p => ({ ...p, user_id: userId })), { onConflict: 'user_id,id', ignoreDuplicates: true });
  if (seed.error) throw seed.error;
  const [projects, tasks] = await Promise.all([
    supabase.from('projects').select('*').eq('user_id', userId).order('created_at'),
    supabase.from('tasks').select('*').eq('user_id', userId).order('created_at'),
  ]);
  if (projects.error) throw projects.error;
  if (tasks.error) throw tasks.error;
  return { projects: projects.data, tasks: tasks.data };
}
export async function saveRemote(table, item, userId) {
  const { error } = await supabase.from(table).upsert({ ...item, user_id: userId }, { onConflict: table === 'projects' ? 'user_id,id' : 'id' });
  if (error) throw error;
}
export async function deleteRemote(id, userId) {
  const { error } = await supabase.from('tasks').delete().eq('id', id).eq('user_id', userId);
  if (error) throw error;
}
