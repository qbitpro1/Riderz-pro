import type { Receipt } from "@contract";
import { useLocalSearchParams } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useInvoice } from "@/api/account";
import { Sum } from "@/features/checkout/Sum";
import { invoiceHtml, receiptHtml } from "@/features/orders/invoiceHtml";
import { day } from "@/features/orders/words";
import { Problem } from "@/features/shop/Problem";
import { rupees } from "@/lib/money";
import { canPrint, printPage } from "@/platform/print";
import { radius, space } from "@/theme";
import { Button, Card, EmptyState, Screen, Skeleton, Text } from "@/ui";
import { FileText, Printer } from "@/ui/icons";

export default function InvoiceScreen() {
  const { number } = useLocalSearchParams<{ number: string }>();
  const { data, isError, error, refetch } = useInvoice(number);
  if (!data) return <Screen header>{isError ? <Problem error={error} onRetry={refetch} /> : <Skeleton height={320} round={radius.lg} />}</Screen>;
  if (data.state !== "issued" && data.receipt) return <ReceiptView r={data.receipt} />;
  if (data.state !== "issued") {
    return <EmptyState icon={FileText} title={data.state === "pending" ? "Not ready yet" : "No invoice from Riderzpro"} body={data.state === "pending" ? "It comes as soon as the order is confirmed." : "The sellers in this order send their own invoices."} />;
  }
  const i = data.invoice;
  return (
    <Screen header>
      <View>
        <Text variant="title" accessibilityRole="header">
          Tax invoice
        </Text>
        <Text color="muted" selectable>
          {i.number} · {day(i.issuedAt)}
        </Text>
      </View>
      {canPrint() && <Button title="Print or save as PDF" icon={Printer} full onPress={() => void printPage(invoiceHtml(i))} />}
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
    </Screen>
  );
}

/** Given while Riderzpro isn't registered for GST: what was bought and what it cost, nothing about tax. */
function ReceiptView({ r }: { r: Receipt }) {
  return (
    <Screen header>
      <View>
        <Text variant="title" accessibilityRole="header">
          Order receipt
        </Text>
        <Text color="muted" selectable>
          {r.number} · {day(r.placedAt)}
        </Text>
      </View>
      {canPrint() && <Button title="Print or save as PDF" icon={Printer} full onPress={() => void printPage(receiptHtml(r))} />}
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
    </Screen>
  );
}

const styles = StyleSheet.create({ tight: { gap: space.xs }, line: { flexDirection: "row", gap: space.md }, grow: { flex: 1 } });
