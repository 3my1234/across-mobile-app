// Stand-in for components/PinchZoom in screen tests that load one component at a time.
module.exports = {MAX_ZOOM: 4, PinchZoom: 'PinchZoom', pinchState: () => null, pinchTransform: () => ({scale: 1, x: 0, y: 0}), zoomFromPinch: () => ({scale: 1, x: 0, y: 0})};
