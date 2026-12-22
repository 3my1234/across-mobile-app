// The Android start screen (BrowserLauncherActivity) must pass a tapped notification's
// details on to MainActivity. Without this, tapping a chat notification opened the app
// on its normal start screen instead of the chat (found on build 111).
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const plugin = require('../plugins/withNotificationLauncher.js');

const source = plugin.launcherSource('com.atlanticexpress.mobile');
assert(source.startsWith('package com.atlanticexpress.mobile\n'), 'package line');
assert(source.includes('class BrowserLauncherActivity : Activity()'), 'replaces the stock start screen');
for (const key of ['google.message_id', 'notificationResponse', 'textInputNotificationResponse']) assert(source.includes(`"${key}"`), `recognises ${key}`);
assert(source.includes('next.putExtras(extras)'), 'forwards the tap details');
assert(/if \(fromNotification \|\| !application\.isActivityInBackStack\(MainActivity::class\.java\)\)/.test(source), 'a tap opens MainActivity even when the app is already running');
assert(!/putExtras\(extras\)\s*\n\s*startActivity/.test(source.replace('if (fromNotification && extras != null) next.putExtras(extras)', '')), 'icon launches carry no extras');
assert.throws(() => plugin.launcherSource(''), /android.package/);
assert.throws(() => plugin.launcherSource('bad package; rm'), /android.package/);

// The plugin must stay registered, and the web-browser start screen it fixes must still be on.
const app = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'app.json'), 'utf8')).expo;
assert(app.plugins.includes('./plugins/withNotificationLauncher.js'), 'plugin registered in app.json');
const browser = app.plugins.find(item => Array.isArray(item) && item[0] === 'expo-web-browser');
assert(browser && browser[1].experimentalLauncherActivity === true, 'payment-page start screen still on');
console.log('notification launcher tests passed');
