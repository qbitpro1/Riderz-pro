import type { Address } from "@contract";
import { mobileOf } from "@/features/account/identify";

export type AddressFields = Omit<Address, "id">;
export type AddressErrors = Partial<Record<keyof AddressFields, string>>;

/** The server's own limits (addressSchema there), said before anything is sent. */
export function checkAddress(a: AddressFields): AddressErrors {
  const e: AddressErrors = {};
  const len = (k: "name" | "address" | "city" | "label", min: number, max: number, what: string) => {
    const n = a[k].trim().length;
    if (n < min) e[k] = what;
    else if (n > max) e[k] = `Use ${max} characters or fewer`;
  };
  len("name", 2, 80, "Enter the name for the parcel");
  len("address", 5, 240, "Enter the house, street and area");
  len("city", 2, 60, "Enter the city");
  len("label", 1, 30, "Give this address a name, such as Home");
  if (!mobileOf(a.mobile)) e.mobile = "Enter a 10-digit mobile number";
  if (!a.state) e.state = "Pick the state";
  if (!/^[1-9]\d{5}$/.test(a.pincode)) e.pincode = "Enter a 6-digit pincode";
  return e;
}
