import { Image } from "expo-image";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Polyline } from "react-native-svg";
import { radius, space, useColors } from "@/theme";
import { Text } from "@/ui";
import { Bike, House } from "@/ui/icons";
import { fit, project, tilesFor, type Point } from "./tiles";

const HEIGHT = 230;
const PIN = 34;
/** OpenStreetMap asks every app to say who it is. */
const HEADERS = { "User-Agent": "RiderzproApp/1 (+https://riderzpro.com)" };

/** Rider, home and the road between, always fitted into view. The website's own map squares, so no Google key. */
export function RiderMap({ rider, home, route }: { rider: Point; home: Point | null; route: [number, number][] | null }) {
  const c = useColors();
  const [width, setWidth] = useState(0);
  const points = home ? [rider, home] : [rider];
  const view = width ? fit(points, width, HEIGHT) : null;
  const at = (p: Point) => {
    const q = project(p, view!.zoom);
    return { x: q.x - view!.left, y: q.y - view!.top };
  };
  const line = (route ?? (home ? [[rider.lat, rider.lng], [home.lat, home.lng]] : [])) as [number, number][];
  return (
    <View onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))} accessible accessibilityLabel="Map with your rider and your address" style={[styles.box, { backgroundColor: c.raised }]}>
      {view && (
        <>
          {tilesFor(view, width, HEIGHT).map((t) => (
            <Image key={t.key} source={{ uri: t.url, headers: HEADERS }} cachePolicy="memory-disk" style={[styles.tile, { left: t.x, top: t.y }]} />
          ))}
          {line.length > 1 && (
            <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
              <Polyline points={line.map(([lat, lng]) => { const p = at({ lat, lng }); return `${p.x},${p.y}`; }).join(" ")} fill="none" stroke="#C81E1E" strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" strokeOpacity={route ? 0.9 : 0.4} />
            </Svg>
          )}
          {home && <Pin at={at(home)} color="#0A0C0F" icon={<House size={18} color="#FFFFFF" />} />}
          <Pin at={at(rider)} color="#C81E1E" icon={<Bike size={18} color="#FFFFFF" />} />
        </>
      )}
      <Text variant="tiny" style={styles.credit}>
        © OpenStreetMap
      </Text>
    </View>
  );
}

const Pin = ({ at, color, icon }: { at: { x: number; y: number }; color: string; icon: React.ReactNode }) => <View style={[styles.pin, { left: at.x - PIN / 2, top: at.y - PIN / 2, backgroundColor: color }]}>{icon}</View>;

const styles = StyleSheet.create({
  box: { height: HEIGHT, borderRadius: radius.lg, overflow: "hidden" },
  tile: { position: "absolute", width: 256, height: 256 },
  pin: { position: "absolute", width: PIN, height: PIN, borderRadius: PIN / 2, borderWidth: 2, borderColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  credit: { position: "absolute", right: 0, bottom: 0, color: "#0A0C0F", backgroundColor: "rgba(255,255,255,0.8)", paddingHorizontal: space.xs },
});
