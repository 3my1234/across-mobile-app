const {withMainApplication} = require('expo/config-plugins');

// React Native's Android network client has no connect timeout and never checks that a
// kept-alive connection still works. After a mobile network change or packet loss, every
// request can wait on a dead connection until the person gives up. This client notices a
// dead connection, replaces it, and allows more requests at once to our API.
const imports = ['import com.facebook.react.modules.network.OkHttpClientFactory', 'import com.facebook.react.modules.network.OkHttpClientProvider', 'import java.util.concurrent.TimeUnit', 'import okhttp3.Dispatcher'];
const marker = '// atl-connection-health';
const code = `    ${marker}
    OkHttpClientProvider.setOkHttpClientFactory(OkHttpClientFactory {
      OkHttpClientProvider.createClientBuilder(this)
        .connectTimeout(15, TimeUnit.SECONDS)
        .pingInterval(15, TimeUnit.SECONDS)
        .dispatcher(Dispatcher().apply { maxRequestsPerHost = 12 })
        .build()
    })
`;

function addConnectionHealth(source) {
  if (source.includes(marker)) return source;
  const start = /(override fun onCreate\(\) \{\s*\n\s*super\.onCreate\(\)\s*\n)/;
  if (!start.test(source) || !/^package .+$/m.test(source)) throw new Error('Connection health: MainApplication.onCreate was not found. Review plugins/withConnectionHealth.js.');
  const missing = imports.filter(line => !source.includes(line));
  return source.replace(/^package .+$/m, line => `${line}\n\n${missing.join('\n')}`).replace(start, (_all, head) => head + code);
}

module.exports = config => withMainApplication(config, mod => {
  if (mod.modResults.language !== 'kt') throw new Error('Connection health: expected a Kotlin MainApplication.');
  mod.modResults.contents = addConnectionHealth(mod.modResults.contents);
  return mod;
});
module.exports.addConnectionHealth = addConnectionHealth;
