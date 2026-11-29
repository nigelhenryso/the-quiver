import type { OrderStatus } from "@/src/types/enums";

export type OrderPayment = "online" | "pickup";

export type PickupWindow = { id: string; date: string; start: string; end: string };
export type PickupVenue = { id: string; name: string; windows: PickupWindow[] };

export type SampleOrderItem = {
  name: string;
  price: number;
  quantity: number;
  size?: string;
  color: string;
};

export type SampleOrder = {
  id: string;
  customer: string;
  date: string;
  status: OrderStatus;
  payment: OrderPayment;
  items: SampleOrderItem[];
  total: number;
  pickupVenues?: PickupVenue[];
};

const customers = [
  "Jensen Huang", "Alice Huang", "Lori Huang", "Madison Huang",
  "Alex Reyes", "Sam Cruz", "Jamie Santos", "Casey Lim",
  "Taylor Garcia", "Jordan Tan", "Avery Sy", "Quinn Rivera",
];

const merchandise: SampleOrderItem[] = [
  { name: "Org Shirt", size: "L", color: "Green", price: 650, quantity: 1 },
  { name: "LSCS Jacket", size: "M", color: "Red", price: 600, quantity: 1 },
  { name: "Campus Tote", color: "Natural", price: 300, quantity: 1 },
  { name: "Enamel Pin", color: "Gold", price: 180, quantity: 1 },
];

function sampleStatus(index: number): OrderStatus {
  if (index === 0 || (index >= 4 && index < 23)) return "Processing";
  return index < 30 ? "R4P" : "Claimed";
}

export const sampleOrders: SampleOrder[] = Array.from({ length: 50 }, (_, index) => {
  const items = index < 4
    ? merchandise.slice(0, 2)
    : [merchandise[index % merchandise.length], {
        ...merchandise[(index + 1) % merchandise.length],
        quantity: index % 5 === 0 ? 2 : 1,
      }];
  return {
    id: `ABCD-${1234 + index}`,
    customer: customers[index % customers.length],
    date: new Date(Date.UTC(2026, 1, 17 - Math.floor(index / 4), 4)).toISOString(),
    status: sampleStatus(index),
    payment: index % 4 === 0 ? "online" : "pickup",
    items,
    total: items.reduce((total, item) => total + item.price * item.quantity, 0),
  };
});
