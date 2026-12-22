/** The package ships no types for its entry file. Only what we use is described. */
declare module "react-native-razorpay" {
  type Options = {
    key: string;
    /** Paise. */
    amount: number;
    currency: "INR";
    name: string;
    description?: string;
    order_id?: string;
    prefill?: { name?: string; contact?: string; email?: string };
    theme?: { color: string };
    /** Seconds until the payment screen closes itself. */
    timeout?: number;
  };
  type Success = { razorpay_payment_id: string; razorpay_order_id?: string; razorpay_signature?: string };
  const RazorpayCheckout: { open(options: Options): Promise<Success> };
  export default RazorpayCheckout;
}
