const fs = require('fs');
const path = require('path');
const {AndroidConfig, withDangerousMod} = require('expo/config-plugins');

// expo-web-browser's experimentalLauncherActivity (kept on so a payment page survives
// the person leaving and coming back from the app icon) makes BrowserLauncherActivity
// the app's Android start screen. Its stock version opens MainActivity with an EMPTY
// intent, or does nothing when the app is already running, so a tapped notification
// lost its details and the app opened on its normal start screen instead of the chat.
// This version passes a tapped notification's details on to MainActivity, so
// expo-notifications sees the tap both when the app was closed and when it was in the
// background. Opening the app from its icon behaves exactly as before.
const marker = '// atl-notification-launcher';
const notificationKeys = ['google.message_id', 'notificationResponse', 'textInputNotificationResponse'];

function launcherSource(androidPackage) {
  if (!/^[A-Za-z_][\w]*(\.[A-Za-z_][\w]*)+$/.test(androidPackage || '')) throw new Error('Notification launcher: android.package is missing or invalid.');
  return `package ${androidPackage}

import android.app.Activity
import android.content.Intent
import android.os.Bundle

${marker}
class BrowserLauncherActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    val application = application as MainApplication
    val extras: Bundle? = intent?.extras
    var fromNotification = false
    if (extras != null) {
      for (key in listOf(${notificationKeys.map(key => `"${key}"`).join(', ')})) {
        if (extras.containsKey(key)) fromNotification = true
      }
    }
    if (fromNotification || !application.isActivityInBackStack(MainActivity::class.java)) {
      val next = Intent(this, MainActivity::class.java)
      if (fromNotification && extras != null) next.putExtras(extras)
      startActivity(next)
    }
    finish()
  }
}
`;
}

function withNotificationLauncher(config) {
  return withDangerousMod(config, ['android', async mod => {
    const mainApplication = AndroidConfig.Paths.getProjectFilePath(mod.modRequest.projectRoot, 'MainApplication');
    const file = path.join(path.dirname(mainApplication), 'BrowserLauncherActivity.kt');
    // Written whatever order the plugins run in: expo-web-browser skips writing when the file exists.
    await fs.promises.writeFile(file, launcherSource(mod.android?.package || config.android?.package));
    return mod;
  }]);
}

module.exports = withNotificationLauncher;
module.exports.launcherSource = launcherSource;
module.exports.notificationKeys = notificationKeys;
