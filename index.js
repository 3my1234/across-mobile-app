import "react-native-gesture-handler";
import "fast-text-encoding";
import "react-native-get-random-values";
import "@ethersproject/shims";

import React from "react";
import { registerRootComponent } from "expo";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import "./components/driverLocationTask";
import App from "./App";

// Two-finger zoom (components/PinchZoom) needs the gesture library's root around the whole app.
function Root() {
  return React.createElement(GestureHandlerRootView, { style: { flex: 1 } }, React.createElement(App));
}

registerRootComponent(Root);
