import { StyleSheet } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";

/** Dark at the bottom, clear at the top: white words over a photo stay readable. */
export function Shade() {
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none" pointerEvents="none">
      <Defs>
        <LinearGradient id="shade" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#050607" stopOpacity="0.1" />
          <Stop offset="0.45" stopColor="#050607" stopOpacity="0.62" />
          <Stop offset="1" stopColor="#050607" stopOpacity="0.94" />
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#shade)" />
    </Svg>
  );
}
