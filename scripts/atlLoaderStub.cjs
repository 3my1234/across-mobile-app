// Stand-in for components/AtlLoader in screen tests that load one component at a time.
module.exports = {
  ATL_GREEN: '#0F7B5C', ATL_MINT: '#6FE3B5', HOP_STAGGER_MS: 150, HOP_LOOP_MS: 1200,
  AtlRefreshControl: 'AtlRefreshControl', AtlPageLoader: 'AtlPageLoader', AtlLetters: 'AtlLetters', AtlBubble: 'AtlBubble',
  usePullRefresh: () => ({refreshing: false, onRefresh() {}}),
};
