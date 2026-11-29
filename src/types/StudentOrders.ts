import type { OrderStatus } from "./enums";

export type OrgSummary = {
  id: string;
  name: string;
  acronym: string | null;
  logoUrl: string | null;
};

export type CartLine = {
  cartItemId: string;
  productId: string | null;
  productName: string;
  variant: string; // "Blue / M", "" for the default variant
  imageUrl: string | null;
  unitPrice: number;
  quantity: number;
  stock: number;
  available: boolean; // false when the product was delisted
  inventoryId: string | null;
  /** Other options of the same product the line can switch to (the "v" next to the variant). */
  options: { inventoryId: string; label: string; stock: number }[];
};

export type OrgCart = {
  organization: OrgSummary;
  lines: CartLine[];
};

export type PickupContact = {
  person: string | null;
  email: string | null;
  number: string | null;
  link: string | null;
};


export type CheckoutData = {
  organization: OrgSummary;
  /** The whole org cart; `selectedIds` are the lines chosen in the cart. */
  lines: CartLine[];
  selectedIds: string[];
  student: { name: string; contactNo: string | null };
  /** The organization's point person for pickups (null if the org hasn't set one). */
  pickupContact: PickupContact | null;
};

export type PaymentChoice = "ftf" | "online";

export type StudentOrderLine = {
  productName: string;
  variant: string;
  imageUrl: string | null;
  quantity: number;
  totalCost: number;
};

export type StudentOrder = {
  id: string;
  reference: string; // short, human-readable order id
  status: OrderStatus;
  placedAt: string;
  claimedAt: string | null;
  pickupDeadline: string | null;
  pickupLocation: string | null;
  organization: OrgSummary | null;
  lines: StudentOrderLine[];
  totalItems: number;
  totalCost: number;
  paid: boolean;
  rating: number | null;
};
