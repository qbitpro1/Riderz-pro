import { fireEvent, render, screen } from "@testing-library/react-native";
import { useState } from "react";
import type { ProductCard as CardProduct } from "@contract";
import { ProductCard } from "@/features/catalog/ProductCard";
import { AddButton } from "./AddButton";
import { Button } from "./Button";
import { Price } from "./Price";

function Stepper({ max }: { max?: number }) {
  const [qty, setQty] = useState(0);
  return <AddButton name="body cover" qty={qty} onChange={setQty} max={max} />;
}

test("Add becomes a counter, stops at the limit, and goes back to Add at zero", async () => {
  await render(<Stepper max={2} />);
  await fireEvent.press(screen.getByLabelText("Add body cover to cart"));
  expect(screen.getByLabelText("1 in cart")).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("One more body cover"));
  expect(screen.getByLabelText("2 in cart")).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("One more body cover"));
  expect(screen.getByLabelText("2 in cart")).toBeTruthy();
  await fireEvent.press(screen.getByLabelText("One less body cover"));
  await fireEvent.press(screen.getByLabelText("Remove body cover from cart"));
  expect(screen.getByLabelText("Add body cover to cart")).toBeTruthy();
});

test("a busy button can't be pressed twice", async () => {
  const onPress = jest.fn();
  await render(<Button title="Place order" busy onPress={onPress} />);
  await fireEvent.press(screen.getByLabelText("Place order"));
  expect(onPress).not.toHaveBeenCalled();
});

test("a disabled button looks disabled", async () => {
  await render(<Button title="Sold out" disabled />);
  expect(screen.getByLabelText("Sold out")).toHaveStyle({ opacity: 0.45 });
});

test("no saving is shown when MRP equals the price", async () => {
  await render(<Price price={2499} mrp={2499} />);
  expect(screen.queryByText(/off/)).toBeNull();
});

const product: CardProduct = { slug: "a", lineId: "a", seller: null, from: false, rating: null, title: "Seat Cover", brand: "Autoform", price: 999, mrp: 1999, image: null, buyable: true, note: null, fits: true, hasOptions: false };
const card = (p: Partial<CardProduct>) => <ProductCard product={{ ...product, ...p }} qty={0} width={180} onOpen={open} onQty={onQty} />;
const open = jest.fn();
const onQty = jest.fn();
beforeEach(() => jest.clearAllMocks());

test("a product that can't be bought says why and has no Add button", async () => {
  await render(card({ buyable: false, note: "Coming soon" }));
  expect(screen.getByText("Coming soon")).toBeTruthy();
  expect(screen.queryByLabelText(/to cart/)).toBeNull();
});

test("a product with options opens instead of being added", async () => {
  await render(card({ hasOptions: true }));
  await fireEvent.press(screen.getByLabelText("Choose options for Seat Cover"));
  expect(open).toHaveBeenCalledWith(expect.objectContaining({ slug: "a" }));
  expect(onQty).not.toHaveBeenCalled();
});
