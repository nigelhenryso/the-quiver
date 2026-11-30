import type { OrderStatus } from "./enums";

export type OrderPayment = "online" | "pickup";
export type OrgOrderAction = "process" | "claim";

export type PickupWindow = { id: string; date: string; start: string; end: string };
export type PickupVenue = { id: string; name: string; windows: PickupWindow[] };

export type OrgOrder = {
  id: string;
  reference: string;
  customer: string;
  email: string | null;
  date: string;
  status: OrderStatus;
  payment: OrderPayment;
  paid: boolean;
  items: {
    id: string;
    name: string;
    price: number;
    quantity: number;
    size: string | null;
    variant: string | null;
    imageUrl: string | null;
  }[];
  total: number;
};
