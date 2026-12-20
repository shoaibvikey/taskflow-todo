import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarDays, calendarMonths, practiceDateLabel } from '../src/dsa-practice.js';

test('month headings follow the first day of each month across year and partial week boundaries', () => {
  const cells = calendarDays('2026-01-19', 9);
  assert.equal(cells[0], '2025-11-24');
  assert.equal(cells.at(-7), '2026-01-19');
  assert.equal(cells.at(-6), null);
  assert.deepEqual(calendarMonths(cells), [
    { column: 2, label: 'Dec' },
    { column: 6, label: 'Jan' },
  ]);
  assert.deepEqual(calendarMonths(calendarDays('2024-03-05', 9)), [
    { column: 1, label: 'Jan' },
    { column: 4, label: 'Feb' },
  ]);
  assert.deepEqual(calendarMonths([]), []);
});

test('all heatmap sizes have space for every month label and omit future dates', () => {
  for (const weeks of [9, 13, 26]) {
    for (const end of ['2024-02-29', '2025-12-31', '2026-01-01', '2026-03-02', '2026-12-20']) {
      const cells = calendarDays(end, weeks);
      assert.equal(cells.length, weeks * 7);
      assert.equal(cells.filter(Boolean).at(-1), end);
      const labels = calendarMonths(cells);
      assert.ok(labels.length > 0);
      for (const [i, { column, label }] of labels.entries()) {
        assert.ok(column >= 1 && column + 2 <= weeks);
        if (i) assert.ok(column - labels[i - 1].column >= 3);
        assert.match(label, /^[A-Z][a-z]{2}$/);
      }
    }
  }
});

test('practice dates are relative across month, leap day, daylight saving and year boundaries', () => {
  assert.equal(practiceDateLabel('2026-01-01', '2026-01-01'), 'Today');
  assert.equal(practiceDateLabel('2025-12-31', '2026-01-01'), 'Yesterday');
  assert.equal(practiceDateLabel('2024-02-29', '2024-03-01'), 'Yesterday');
  assert.equal(practiceDateLabel('2026-03-08', '2026-03-09'), 'Yesterday');
  assert.equal(practiceDateLabel('2026-12-05', '2026-12-20'), '5 Dec');
  assert.equal(practiceDateLabel('2025-12-05', '2026-12-20'), '5 Dec 2025');
  assert.equal(practiceDateLabel('2026-02-29', '2026-03-01'), '');
});
