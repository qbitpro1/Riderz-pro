import type { Bill, Invoice, Receipt } from "@contract";
import { useLocalSearchParams } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useInvoice } from "@/api/account";
import { Sum } from "@/features/checkout/Sum";
import { billsOf, invoiceHtml, markText, receiptHtml } from "@/features/orders/invoiceHtml";
import { day } from "@/features/orders/words";
import { Problem } from "@/features/shop/Problem";
import { rupees } from "@/lib/money";
import { canPrint, printPage } from "@/platform/print";
import { radius, space } from "@/theme";
import { Button, Card, EmptyState, Screen, Skeleton, Text } from "@/ui";
import { FileText, Printer } from "@/ui/icons";

/** The order's bills once delivered: Riderzpro's and each seller's by itself. */
export default function InvoiceScreen() {
  const { number } = useLocalSearchParams<{ number: string }>();
  const { data, isError, error, refetch } = useInvoice(number);
  if (!data) return <Screen header>{isError ? <Problem error={error} onRetry={refetch} /> : <Skeleton height={320} round={radius.lg} />}</Screen>;
  const all = billsOf(data);
  const ready = all.filter((b) => b.invoice || b.receipt);
  const later = all.some((b) => b.state === "pending");
  if (ready.length === 0) {
    return <EmptyState icon={FileText} title={later ? "Not ready yet" : "No bill for this order"} body={later ? "Your bill will be here once your order is delivered." : "Nothing was sold, or the order was cancelled."} />;
  }
  return (
    <Screen header>
      {ready.map((b) => (b.invoice ? <InvoiceView key={b.key} i={b.invoice} mark={b.mark} /> : <ReceiptView key={b.key} r={b.receipt!} mark={b.mark} />))}
      {later && <Text color="muted">The bill for the rest of this order will be here once it is delivered.</Text>}
    </Screen>
  );
}

const Mark = ({ mark }: { mark: Bill["mark"] }) => (mark ? <Text variant="strong" color="danger">{markText(mark)}</Text> : null);

function InvoiceView({ i, mark }: { i: Invoice; mark: Bill["mark"] }) {
  return (
    <>
      <View>
        <Text variant="strong">{i.supplier.tradeName}</Text>
        <Text variant="title" accessibilityRole="header">
          Tax invoice
        </Text>
        <Text color="muted" selectable>
          {i.number} · {day(i.issuedAt)}
        </Text>
        <Mark mark={mark} />
      </View>
      {canPrint() && <Button title="Print or save as PDF" icon={Printer} full onPress={() => void printPage(invoiceHtml(i, mark))} />}
      <Card style={styles.tight}>
        <Text variant="strong">{i.supplier.legalName}</Text>
        <Text variant="small" color="muted">
          {[i.supplier.address, i.supplier.state].filter(Boolean).join(", ")}
        </Text>
        <Text variant="small" color="muted" selectable>
          GSTIN {i.supplier.gstin}
        </Text>
      </Card>
      <Card style={styles.tight}>
        <Text variant="strong">{i.buyer.name}</Text>
        <Text variant="small" color="muted">
          {i.buyer.address}, {i.buyer.city}, {i.buyer.state} {i.buyer.pincode}
        </Text>
      </Card>
      <Card>
        {i.lines.map((l, n) => (
          <View key={n} style={styles.line}>
            <View style={styles.grow}>
              <Text variant="strong">{l.title}</Text>
              <Text variant="small" color="muted">
                {[l.variant, `${l.qty} × ${rupees(l.rate)}`, l.hsn ? `HSN ${l.hsn}` : null, `GST ${l.gstRate}%`].filter(Boolean).join(" · ")}
              </Text>
            </View>
            <Text variant="strong">{rupees(l.amount)}</Text>
          </View>
        ))}
      </Card>
      <Card>
        <Sum label="Taxable value" value={rupees(i.totals.taxable)} />
        {i.intraState ? (
          <>
            <Sum label="CGST" value={rupees(i.totals.cgst)} />
            <Sum label="SGST" value={rupees(i.totals.sgst)} />
          </>
        ) : (
          <Sum label="IGST" value={rupees(i.totals.igst)} />
        )}
        <Sum label="Total" value={rupees(i.totals.amount)} strong />
        <Text variant="small" color="dim">
          {i.amountInWords}
        </Text>
      </Card>
      {i.sellerItems.length > 0 && (
        <Text variant="small" color="dim">
          Sold and invoiced by their sellers: {i.sellerItems.map((x) => `${x.title} (${x.seller})`).join(", ")}
        </Text>
      )}
    </>
  );
}

/** Given while Riderzpro isn't registered for GST: what was bought and what it cost, nothing about tax. */
function ReceiptView({ r, mark }: { r: Receipt; mark: Bill["mark"] }) {
  return (
    <>
      <View>
        <Text variant="title" accessibilityRole="header">
          Order receipt
        </Text>
        <Text color="muted" selectable>
          {r.number} · {day(r.placedAt)}
        </Text>
        <Mark mark={mark} />
      </View>
      {canPrint() && <Button title="Print or save as PDF" icon={Printer} full onPress={() => void printPage(receiptHtml(r, mark))} />}
      <Card style={styles.tight}>
        <Text variant="strong">{r.buyer.name}</Text>
        <Text variant="small" color="muted">
          {r.buyer.address}, {r.buyer.city}, {r.buyer.state} {r.buyer.pincode}
        </Text>
      </Card>
      <Card>
        {r.items.map((i, n) => (
          <View key={n} style={styles.line}>
            <View style={styles.grow}>
              <Text variant="strong">{i.title}</Text>
              <Text variant="small" color="muted">
                {[i.variant, `${i.qty} × ${rupees(i.unitPrice)}`, i.installPrice > 0 ? `installation ${rupees(i.installPrice)}` : null, i.seller ? `sold by ${i.seller}` : null].filter(Boolean).join(" · ")}
              </Text>
            </View>
            <Text variant="strong">{rupees(i.amount)}</Text>
          </View>
        ))}
      </Card>
      <Card>
        <Sum label="Products" value={rupees(r.subtotal)} />
        {r.discount > 0 && <Sum label={r.couponCode ? `Coupon ${r.couponCode}` : "Discount"} value={`−${rupees(r.discount)}`} good />}
        <Sum label="Delivery" value={r.delivery === 0 ? "Free" : rupees(r.delivery)} good={r.delivery === 0} />
        <Sum label="Total" value={rupees(r.total)} strong />
        {r.payment !== "" && <Text color="muted">{r.payment}</Text>}
      </Card>
    </>
  );
}

const styles = StyleSheet.create({ tight: { gap: space.xs }, line: { flexDirection: "row", gap: space.md }, grow: { flex: 1 } });
