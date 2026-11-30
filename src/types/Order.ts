import type { OrderStatus } from "./enums";

export type Order = {
    order_id: string;
    student_id: string;
    placed_at: string;
    status: OrderStatus | null;
    pickup_deadline: string | null; // set when the org marks it Ready for Pick up
    pickup_location: string | null;
    claimed_at: string | null;
    discount: number | null; // null = no discount
}
