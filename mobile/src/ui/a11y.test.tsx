import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import type { ProductCard as CardProduct } from "@contract";
import { ProductCard } from "@/features/catalog/ProductCard";
import { TOUCH_MIN } from "@/theme";
import { AddButton } from "./AddButton";
import { Button } from "./Button";
import { Chip } from "./Chip";
import { IconButton } from "./IconButton";
import { Input } from "./Input";
import { X } from "./icons";

const styleOf = (label: string) => StyleSheet.flatten(screen.getByLabelText(label).props.style) as { height?: number; minHeight?: number; maxHeight?: number };

test("things to tap are at least 44 points high, and grow with their words", async () => {
  await render(
    <>
      <Chip label="In stock" />
      <Button title="Checkout" />
      <IconButton icon={X} label="Close" />
    </>,
  );
  for (const label of ["In stock", "Checkout"]) {
    expect(styleOf(label).minHeight).toBeGreaterThanOrEqual(TOUCH_MIN);
    expect(styleOf(label).height).toBeUndefined();
  }
  expect(styleOf("Close").height).toBeGreaterThanOrEqual(TOUCH_MIN);
});

test("a long button label is never cut off", async () => {
  await render(<Button title="Remove what can't be ordered" />);
  expect(screen.getByText("Remove what can't be ordered").props.numberOfLines).toBeUndefined();
});

test("the Add button is 44 points high in both its forms", async () => {
  const { rerender } = await render(<AddButton name="cover" qty={0} onChange={() => {}} />);
  const box = () => StyleSheet.flatten((screen.toJSON() as unknown as { props: { style: object } }).props.style) as { height: number };
  expect(box().height).toBeGreaterThanOrEqual(TOUCH_MIN);
  await rerender(<AddButton name="cover" qty={2} onChange={() => {}} />);
  expect(box().height).toBeGreaterThanOrEqual(TOUCH_MIN);
});

test("a choice that can't be picked says so", async () => {
  await render(<Chip label="Red (not available)" />);
  expect(screen.getByRole("button", { name: "Red (not available)" })).toBeDisabled();
});

test("a text box says its label once, and its error", async () => {
  await render(<Input label="Pincode" error="Enter 6 digits" />);
  expect(screen.getByLabelText("Pincode").props.accessibilityHint).toBe("Enter 6 digits");
  expect(screen.getByText("Pincode").props.accessible).toBe(false);
});

test("a product card is said once: name, seller and fit together", async () => {
  const p: CardProduct = { slug: "a", lineId: "a", seller: { slug: "s", name: "Shop" }, from: false, rating: null, title: "Seat Cover", brand: "Autoform", price: 999, mrp: null, image: null, buyable: true, note: null, fits: true, hasOptions: false };
  await render(<ProductCard product={p} qty={0} width={180} onOpen={() => {}} onQty={() => {}} />);
  expect(screen.getByLabelText("Seat Cover, sold by Shop, Fits your car")).toBeTruthy();
  expect(screen.queryByText("Seat Cover")).toBeNull();
});
