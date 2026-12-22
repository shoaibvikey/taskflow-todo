// Spread automatic refreshes across clients after a deployment or reconnect.
export function refreshDelay(random = Math.random) {
  return Math.round(90000 + random() * 60000);
}
export function retryDelay(failures, random = Math.random) {
  return Math.round(Math.min(600000, 15000 * 2 ** Math.min(6, Math.max(0, failures - 1))) *
    (0.75 + random() * 0.25));
}
export function canRefresh(timing, now = Date.now()) {
  return now >= timing.nextAllowed && now - timing.lastAttempt >= 15000;
}
