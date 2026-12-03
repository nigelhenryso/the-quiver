import type { PaymentModeType } from "./enums";

export type PaymentMode = {
    payment_mode_id: string;
    name: string;
    type: PaymentModeType;
    fund_source: string | null; // Maya fundSource.type this mode stands for (maya-wallet, card, qrph, …)
}
