import type { ProductCard } from "@contract";
import { useRouter } from "expo-router";
import { useRef, type Ref, useImperativeHandle } from "react";
import { wishAfterSignIn } from "@/features/account/sync";
import { Button, Sheet, Text, type SheetRef } from "@/ui";

/** "Sign in to save this": asked when the heart is tapped while signed out. The product is saved once they are in. */
export function WishSignIn({ ref, card }: { ref: Ref<SheetRef>; card: ProductCard }) {
  const router = useRouter();
  const sheet = useRef<SheetRef>(null);
  useImperativeHandle(ref, () => sheet.current!);
  const signIn = () => {
    wishAfterSignIn(card);
    sheet.current?.dismiss();
    router.push("/sign-in");
  };
  return (
    <Sheet ref={sheet} title="Sign in to save this">
      <Text variant="strong" numberOfLines={2}>
        {card.title}
      </Text>
      <Text color="muted">Your wishlist is kept in your account, so you find it on every phone and on the website.</Text>
      <Button title="Sign in or create an account" kind="accent" full onPress={signIn} />
      <Button title="Not now" kind="ghost" full onPress={() => sheet.current?.dismiss()} />
    </Sheet>
  );
}
