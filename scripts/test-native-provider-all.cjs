const {spawnSync} = require('node:child_process');
const suites = [
  'test-hall-navigation-status', 'test-atl-loader', 'test-video-fullscreen', 'test-provider-post-grid', 'test-listing-media-recovery', 'test-jobs', 'test-verification-checklist', 'test-media-library-picker', 'test-retained-feeds', 'test-keyboard-frame', 'test-keyboard-inputs', 'test-native-provider', 'test-provider-entry', 'test-workspace-transport', 'test-auth-workspace', 'test-provider-workspace', 'test-provider-workspace-ux', 'test-provider-onboarding', 'test-provider-onboarding-screen',
  'test-provider-video-processing', 'test-provider-video-preparation', 'test-provider-profile', 'test-provider-publishing', 'test-provider-catalog-screen', 'test-price-display', 'test-referrals', 'test-provider-inbox', 'test-provider-driver',
  'test-provider-bookings', 'test-provider-booking-screen', 'test-provider-booking-images', 'test-provider-orders', 'test-notification-destinations', 'test-provider-address-search', 'test-provider-location-picker', 'test-notification-diagnostics', 'test-notification-setup',
  'test-driver-presence-session', 'test-driver-location-task', 'test-driver-panel', 'test-automatic-driver-availability', 'test-chat-links', 'test-chat-location', 'test-chat-location-capture', 'test-chat-composer', 'test-nearby-discovery', 'test-business-contact', 'test-promoted-carousel', 'test-sponsored-viewer', 'test-discovery', 'test-discovery-cache', 'test-resilient-image', 'test-provider-chat', 'test-town-hall-feed', 'test-provider-tier-benefits', 'test-provider-subscription', 'test-provider-subscription-screen', 'test-play-subscription', 'test-play-subscription-screen', 'test-provider-fulfillment-screen', 'test-provider-staging',
];
for (const suite of suites) {
  const result = spawnSync(process.execPath, [`scripts/${suite}.cjs`], {stdio: 'inherit'});
  if (result.error) {console.error(`Could not start ${suite}`); process.exit(1);}
  if (result.status !== 0) process.exit(result.status || 1);
}
console.log(`Native provider regression gate passed (${suites.length} suites). Device acceptance remains separate.`);
