// When ATL is very busy the server asks phones to check for updates less often:
// 1 = normal, 2 = half as often, 4 = a quarter as often. Live messages, taps and
// pull-to-refresh are never slowed; only the quiet checks in the background are.
let pace = 1;
export function setServerPace(value: unknown) { pace = value === 2 || value === 4 ? value : 1; }
export const serverPace = () => pace;
// Wraps a repeating check so only every second or fourth turn runs while ATL is busy.
// `most` limits the slowing where old information would be misleading (driver positions).
export function paced(run: () => void, most = 4) {
  let turn = 0;
  return () => { turn = (turn + 1) % Math.min(pace, most); if (turn === 0) run(); };
}
