import type { GoogleAnswer } from "./google";

/** The browser preview shows the button, to see how it looks, but has no phone to ask. It is never shipped. */
export const hasGoogle = (): boolean => true;
export const askGoogle = async (_clientId: string, _nonce: string): Promise<GoogleAnswer> => ({ state: "failed" });
