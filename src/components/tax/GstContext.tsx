"use client";

import { createContext, useContext, type ReactNode } from "react";

const Gst = createContext(false);

/** Tells client components whether Riderzpro is registered for GST. The root layout sets it from gstRegistered(). */
export const GstProvider = ({ registered, children }: { registered: boolean; children: ReactNode }) => <Gst.Provider value={registered}>{children}</Gst.Provider>;

/** Whether Riderzpro's own prices and bills may mention GST. */
export const useGst = () => useContext(Gst);
