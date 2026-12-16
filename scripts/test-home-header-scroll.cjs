// Scrolling Home once pushed the search bar under the clock and the categories under Ask ATL.
const assert=require('node:assert/strict'),fs=require('node:fs');
const app=fs.readFileSync('App.tsx','utf8'),ask=fs.readFileSync('components/AskATL.tsx','utf8'),bell=fs.readFileSync('components/NotificationPopover.tsx','utf8');
const header=app.slice(app.indexOf('{activeTab === "home" && ('),app.indexOf('<DriverPresenceNotice token'));
assert.match(header,/height: logoHeight/);assert.doesNotMatch(header,/translateY/,'only the logo row may move the search bar up');
assert.match(header,/paddingRight: homeCompact \? HOME_ACTIONS_WIDTH : 14/);
assert.match(app,/<AskButton compact=\{activeTab==='home'&&homeCompact\}/);assert.match(ask,/width < 340 \|\| compact/);
// right 12 + bell 44 + gap 6 + badge (28 + 4 + 4 padding + 2 border)
assert.match(bell,/minWidth: 44/);assert.ok(Number(/HOME_ACTIONS_WIDTH = (\d+)/.exec(app)[1])>=12+44+6+38,'the search bar stops before the buttons');
// The bar sits 6 below the shrinking 52 logo row; the buttons end about 44 down.
const threshold=Number(/compact = y > (\d+)/.exec(app)[1]);assert.ok(52-threshold+6>=48,'the bar narrows before it reaches the buttons');
console.log('Home header passed: no double lift, and the search bar leaves room for Ask and the bell.');
