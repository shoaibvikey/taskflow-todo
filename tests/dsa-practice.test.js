import test from 'node:test';
import assert from 'node:assert/strict';
import { activityDays, calendarDays, emptyDsa, normalizeDsa, recentPracticeEntries, safeProblemUrl, streak, syncTimeLabel, validDay, validHandle } from '../src/dsa-practice.js';
import { parseCodeChefProfile, parseLeetCode } from '../supabase/functions/_shared/dsa-parsers.js';

test('platform handles and dates reject unsafe input', () => {
  assert.equal(validHandle('leetcode','user_12'),true);
  assert.equal(validHandle('codechef','user.name'),true);
  for (const name of ['../admin','a/b','..','<script>']) assert.equal(validHandle('codechef',name),false);
  assert.equal(validDay('2026-02-30'),false);
  assert.equal(validDay('2024-02-29'),true);
  assert.equal(safeProblemUrl('javascript:alert(1)'),null);
  assert.equal(safeProblemUrl('https://leetcode.com.evil.test/x'),null);
  assert.equal(safeProblemUrl('https://leetcode.com/problems/two-sum/'),'https://leetcode.com/problems/two-sum/');
});
test('CodeChef public profile heatmap is parsed and checked against the requested user', () => {
  const html = '<meta property="og:url" content="https://www.codechef.com/users/Admin"><script>var userDailySubmissionsStats = [{"date":"2026-1-2","value":3},{"date":"2026-02-30","value":2}];</script>';
  assert.deepEqual(parseCodeChefProfile(html,'admin').days, {'2026-01-02':3});
  assert.throws(() => parseCodeChefProfile(html,'other'));
  assert.throws(() => parseCodeChefProfile('<html>Unavailable</html>','admin'));
});
test('LeetCode calendar and accepted submissions are normalized', () => {
  const data = { matchedUser: { submitStatsGlobal: { acSubmissionNum: [{ difficulty:'All',count:12 }] } },
    recentAcSubmissionList: [{title:'Two Sum',titleSlug:'two-sum',timestamp:'1767225600'}] };
  const parsed = parseLeetCode(data,['{"1767225600":4}']);
  assert.equal(parsed.days['2026-01-01'],4);
  assert.equal(parsed.solved,12);
  assert.equal(parsed.recent[0].url,'https://leetcode.com/problems/two-sum/');
  assert.throws(() => parseLeetCode({matchedUser:null},[]));
});
test('combined activity avoids counting manual and synced activity twice', () => {
  const state = emptyDsa();
  state.profiles.leetcode = {snapshot:{days:{'2026-01-02':3,'2026-01-01':1}}};
  state.profiles.codechef = {snapshot:{days:{'2026-01-02':2}}};
  state.entries = [{platform:'leetcode',date:'2026-01-02'}];
  assert.equal(activityDays(state,'all')['2026-01-02'],5);
  assert.equal(activityDays(state,'leetcode')['2026-01-02'],3);
  assert.equal(streak(activityDays(state,'all'),'2026-01-03'),2);
  assert.equal(calendarDays('2026-01-03',2).filter(Boolean).length,13);
  assert.equal(normalizeDsa({goal:-1}).goal,1);
});

test('recent practice combines platforms by date and filters by platform', () => {
  const state = emptyDsa();
  state.profiles.leetcode = { snapshot: { recent: [{ title: 'Two Sum', date: '2026-01-03' }] } };
  state.entries = [{ id: '1', platform: 'codechef', title: 'Practice', date: '2026-01-04' }];
  assert.deepEqual(recentPracticeEntries(state).map(e => e.platform), ['codechef', 'leetcode']);
  assert.equal(recentPracticeEntries(state, 'leetcode')[0].title, 'Two Sum');
  assert.equal(recentPracticeEntries(state, 'codechef')[0].manual, true);
});

test('sync time uses elapsed minutes, hours and days', () => {
  const synced = '2026-12-19T12:00:00Z';
  const now = Date.parse(synced);
  assert.equal(syncTimeLabel(synced, now + 59000), 'just now');
  assert.equal(syncTimeLabel(synced, now + 60000), '1 minute ago');
  assert.equal(syncTimeLabel(synced, now + 59 * 60000), '59 minutes ago');
  assert.equal(syncTimeLabel(synced, now + 60 * 60000), '1 hour ago');
  assert.equal(syncTimeLabel(synced, now + 125 * 60000), '2 hours ago');
  assert.equal(syncTimeLabel(synced, now + 1440 * 60000), '1 day ago');
  assert.equal(syncTimeLabel(synced, now - 1000), 'just now');
  assert.equal(syncTimeLabel('invalid', now), '');
});
