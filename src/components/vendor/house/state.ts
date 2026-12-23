const STATES = ["all", "selling", "soon", "low", "out", "no_price", "hidden"] as const;

/** ?state= of the product pages, as the overview's tiles link to them. */
export const houseState = (v: string | undefined): (typeof STATES)[number] => STATES.find((s) => s === v) ?? "all";
