import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useAddresses } from "@/api/account";
import { Problem } from "@/features/shop/Problem";
import { useMe } from "@/stores/session";
import { radius, space } from "@/theme";
import { Button, Card, EmptyState, Pressable, Screen, Skeleton, Text } from "@/ui";
import { MapPin, Plus } from "@/ui/icons";

export default function Addresses() {
  const router = useRouter();
  const me = useMe();
  const { data, isError, error, refetch } = useAddresses();
  if (!me) return <EmptyState icon={MapPin} title="Sign in to see your addresses" action="Sign in" onAction={() => router.push("/sign-in")} />;
  return (
    <Screen header>
      {isError ? (
        <Problem error={error} onRetry={refetch} />
      ) : !data ? (
        <Skeleton height={104} round={radius.lg} />
      ) : (
        <View style={styles.list}>
          {data.map((a) => (
            <Pressable key={a.id} onPress={() => router.push({ pathname: "/address", params: { id: a.id } })} accessibilityLabel={`${a.label}: ${a.address}, ${a.city}. Edit`}>
              <Card style={styles.card}>
                <Text variant="strong">
                  {a.label}
                  {a.isDefault ? " · default" : ""}
                </Text>
                <Text variant="small" color="muted">
                  {a.name}, {a.address}, {a.city}, {a.state} {a.pincode}
                </Text>
                <Text variant="small" color="muted">
                  {a.mobile}
                </Text>
              </Card>
            </Pressable>
          ))}
          <Button title="Add an address" icon={Plus} kind="outline" full onPress={() => router.push("/address")} />
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({ list: { gap: space.md }, card: { gap: space.xs } });
