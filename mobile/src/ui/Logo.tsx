import Svg, { Path } from "react-native-svg";
import { useColors } from "@/theme";
import { LOGO_INK, LOGO_RED } from "./logo-paths";

/** The registered logo, drawn from the website's own paths. The red never changes. */
export function Logo({ height = 48 }: { height?: number }) {
  const c = useColors();
  return (
    <Svg width={(height * 167.5) / 70} height={height} viewBox="0 0 167.5 70" accessibilityRole="image" accessibilityLabel="Riderzpro, car and bike accessories">
      <Path fill={c.text} fillRule="evenodd" d={LOGO_INK} />
      <Path fill="#F03030" fillRule="evenodd" d={LOGO_RED} />
    </Svg>
  );
}
