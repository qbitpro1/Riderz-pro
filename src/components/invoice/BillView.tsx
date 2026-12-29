import type { FoundBill } from "@/lib/server/customer-invoice";
import { CustomerInvoice, InvoiceNotice } from "./CustomerInvoice";
import { OrderReceiptView } from "./OrderReceiptView";

/** Something to print, not a notice. */
export const isBill = (b: FoundBill) => b.state === "issued" || b.state === "receipt";

/** A bill, or a plain sentence saying why it isn't here, for whoever is looking. */
export function BillView({ bill, reader }: { bill: FoundBill; reader: "customer" | "seller" | "house" | "admin" }) {
  if (bill.state === "issued") return <CustomerInvoice inv={bill.invoice.snapshot} kind={bill.kind} mark={bill.mark} />;
  if (bill.state === "receipt") return <OrderReceiptView r={bill.receipt} mark={bill.mark} />;
  if (bill.state === "pending") {
    return (
      <InvoiceNotice
        title="Not ready yet"
        body={
          reader === "customer" ? "Your bill will be here once your order is delivered."
          : reader === "seller" ? "The bill is made when you accept the order."
          : reader === "house" ? "The bill is made when you confirm the order."
          : "The bill is made when the order is confirmed or paid, or when the seller accepts its part."
        }
      />
    );
  }
  if (bill.state === "waiting") return <InvoiceNotice title="Not ready yet" body="Your bill will be here once your order is delivered." />;
  if (bill.state === "incomplete") {
    const missing = bill.missing.join(" and ");
    return (
      <InvoiceNotice
        title="This bill can't be made yet"
        body={
          reader === "seller" ? `We need ${missing}. Send it to us from Support in your seller panel; the bill is here as soon as we have added it.`
          : reader === "customer" ? "The seller still has to finish this bill. Send us a message and we will get it for you."
          : `The seller's tax details are incomplete: ${bill.missing.map((m) => m.replace("your", "their")).join(" and ")}.`
        }
      />
    );
  }
  return (
    <InvoiceNotice
      title="No bill"
      body={
        reader === "customer" ? "There is no bill from Riderzpro here. Each seller's bill is beside its items in the order, and a cancelled order has none."
        : "There is no bill for this: it was cancelled before a bill was made, or it has nothing to bill."
      }
    />
  );
}
