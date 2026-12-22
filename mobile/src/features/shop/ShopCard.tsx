import type { ProductCard as Product } from "@contract";
import { memo } from "react";
import { ProductCard } from "@/features/catalog/ProductCard";
import { useQty } from "@/stores/cart";

export type CardActions = { onOpen: (p: Product) => void; onQty: (p: Product, qty: number) => void; onTouch: (p: Product) => void };

/** A product card that knows how many of it are in the cart. */
export const ShopCard = memo(function ShopCard({ product, width, fitsText, onOpen, onQty, onTouch }: { product: Product; width: number; fitsText?: string } & CardActions) {
  return <ProductCard product={product} qty={useQty(product.lineId)} width={width} fitsText={fitsText} onOpen={onOpen} onQty={onQty} onTouch={onTouch} />;
});
