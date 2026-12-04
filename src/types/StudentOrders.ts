import type { OrderStatus } from "./enums";
import type { PickupVenue } from "./OrgOrders";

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
  lines: (Pick<CartLine, "cartItemId" | "productName" | "variant" | "imageUrl" | "unitPrice" | "quantity" | "available"> & {
    /** Pre-orders have no stock limit at checkout. */
    stock: number | null;
  })[];
  selectedIds: string[];
  student: { name: string; dlsuEmail: string | null; personalEmail: string | null; contactNo: string | null };
  /** The organization's point person for pickups (null if the org hasn't set one). */
  pickupContact: PickupContact | null;
};

export type PaymentChoice = "ftf" | "online";

export type StudentOrderLine = {
  /** null when the product was deleted. */
  productId: string | null;
  productName: string;
  variant: string;
  imageUrl: string | null;
  quantity: number;
  unitPrice: number;
  totalCost: number;
};

/** The recorded payment of an order (online orders paid through Maya). */
export type StudentOrderPayment = {
  amount: number;
  paidAt: string;
  mode: string | null; // PaymentMode name, ex: "Maya Wallet"
  reference: string | null; // Maya payment id
  receiptNumber: string | null;
};

export type StudentOrder = {
  id: string;
  reference: string; // short, human-readable order id
  status: OrderStatus;
  placedAt: string;
  claimedAt: string | null;
  pickupDeadline: string | null;
  pickupLocation: string | null;
  pickupVenues: PickupVenue[] | null;
  organization: OrgSummary | null;
  lines: StudentOrderLine[];
  totalItems: number;
  totalCost: number;
  paid: boolean;
  /** The student's stars per product in this order (productId → 1–5). */
  ratings: Record<string, number>;
  /** Average of `ratings` once every product in the order is rated; null until then. */
  rating: number | null;
  /** How the student chose to pay at checkout. */
  paymentChoice: "online" | "ftf";
  payment: StudentOrderPayment | null;
  /** The organization's pickup point person. */
  pickupContact: PickupContact | null;
};
