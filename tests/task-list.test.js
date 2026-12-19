import test from 'node:test';
import assert from 'node:assert/strict';
import { taskListModel } from '../src/task-list.js';
import { manualItems } from '../src/planning.js';

const day = '2026-12-20';
const task = { title: 'Send the brief', due_date: day, project_id: 'work', priority: 'High' };
const habit = {
  title: 'Evening walk', kind: 'habit', due_date: '2026-12-01', project_id: 'home',
  priority: 'Low', activity: { [day]: { status: 'success' } },
};
const course = {
  title: 'Design', kind: 'course', due_date: day, project_id: 'work', priority: 'Medium',
  course: { items: manualItems(3, 1), pace: 'videos', target: 2, start_date: day },
  activity: { [day]: { video_ids: ['manual-1'] } },
};
const upcoming = { ...task, title: 'Plan next week', due_date: '2026-12-21' };
const tasks = [task, habit, course, upcoming];
const titles = rows => rows.map(row => row.video?.title ?? row.task.title);

test('Today counts each lesson separately and groups completed lessons, habits and tasks', () => {
  const finished = { ...task, title: 'Reply to email', completed: true };
  const result = taskListModel([...tasks, finished, { ...task, due_date: null }], { day });
  assert.deepEqual(titles(result.rows), [task.title, 'Video 2']);
  assert.deepEqual(titles(result.completedRows), [habit.title, 'Video 1', finished.title]);
  assert.equal(result.total, 5);
  assert.equal(result.done, 3);
});

test('empty and fully completed days have no open rows', () => {
  assert.deepEqual(taskListModel([upcoming], { day }), { rows: [], completedRows: [], total: 0, done: 0 });
  const result = taskListModel([habit], { day });
  assert.deepEqual(result.rows, []);
  assert.equal(result.completedRows.length, 1);
  assert.equal(result.done, result.total);
});

test('edit mode keeps tasks visible and shows one course while still counting its lessons', () => {
  const result = taskListModel(tasks, { day, editMode: true, sort: 'Priority' });
  assert.deepEqual(titles(result.rows), [task.title, course.title, habit.title]);
  assert.deepEqual(result.completedRows, []);
  assert.deepEqual([result.done, result.total], [2, 4]);
});

test('other tabs preserve course filters, sort by task name and retain global daily progress', () => {
  const list = tab => taskListModel(tasks, { day, tab, sort: 'Name' });
  assert.deepEqual(titles(list('All tasks').rows), ['Video 1', 'Video 2', habit.title, upcoming.title, task.title]);
  assert.deepEqual(titles(list('Upcoming').rows), [course.title, upcoming.title]);
  assert.deepEqual(list('Completed').rows, []);
  for (const tab of ['Upcoming', 'All tasks', 'Completed']) {
    const { total, done, completedRows } = list(tab);
    assert.deepEqual([total, done, completedRows], [4, 2, []]);
  }
  const completed = { ...task, completed: true };
  const finished = { ...course, activity: { [day]: { video_ids: ['manual-1', 'manual-2', 'manual-3'] } } };
  assert.deepEqual(titles(taskListModel([habit, completed, finished], { day, tab: 'Completed' }).rows), [task.title, course.title]);
});

test('project filters return whole courses and respect daily habit completion', () => {
  const work = taskListModel(tasks, { view: 'project:work', tab: 'Open', day });
  assert.deepEqual(titles(work.rows), [task.title, course.title, upcoming.title]);
  assert.deepEqual([work.done, work.total], [2, 4]);
  const home = taskListModel(tasks, { view: 'project:home', tab: 'Completed', day });
  assert.deepEqual(home.rows, [{ task: habit }]);
  assert.deepEqual(home.completedRows, []);
});
