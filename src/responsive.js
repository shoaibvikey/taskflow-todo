import { useSyncExternalStore } from 'react';

const queries = ['(max-width: 760px)', '(max-width: 374px)'];
function subscribe(callback) {
  const media = queries.map(query => window.matchMedia(query));
  media.forEach(item => item.addEventListener('change', callback));
  return () => media.forEach(item => item.removeEventListener('change', callback));
}
function snapshot() {
  if (window.matchMedia(queries[1]).matches) return 'small';
  return window.matchMedia(queries[0]).matches ? 'mobile' : 'desktop';
}
export function useHeatmapRange() {
  const size = useSyncExternalStore(subscribe, snapshot, () => 'desktop');
  return {
    months: size === 'small' ? 2 : 3,
    weeks: size === 'small' ? 9 : size === 'mobile' ? 13 : 26
  };
}
