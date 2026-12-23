import type { ProductCard, ProductDetail } from "@contract";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { lineFromCard, useCart } from "@/stores/cart";
import { InstallChoice } from "./InstallChoice";

const product = (price: number | null) => ({ installation: price === null ? null : { price } }) as ProductDetail;
const card = { lineId: "amp", slug: "amp", seller: null, title: "Amp", image: null, price: 900 } as ProductCard;

it("offers both ways with the price, and tells which was picked", async () => {
  const pick = jest.fn();
  await render(<InstallChoice product={product(1500)} on={false} onPick={pick} />);
  await fireEvent.press(screen.getByLabelText("With installation +₹1,500"));
  expect(pick).toHaveBeenCalledWith(true);
  expect(screen.getByLabelText("Self installation")).toBeSelected();
});

it("asks nothing when there is no price to pick", async () => {
  await render(<InstallChoice product={product(null)} on={false} onPick={() => {}} />);
  expect(screen.queryByText("Installation")).toBeNull();
});

it("changing how many on a card keeps the installation picked on the page", () => {
  const { setQty } = useCart.getState();
  setQty({ ...lineFromCard(card), install: true }, 1);
  setQty(lineFromCard(card), 2);
  expect(useCart.getState().lines).toMatchObject([{ id: "amp", qty: 2, install: true }]);
});
