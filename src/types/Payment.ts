export type Payment ={
    payment_id: string;
    order_id: string;
    payment_mode_id: string;
    amount: number;
    made_at: string;
    reference: string | null; // provider payment id (Maya)
    receipt_number: string | null; // Maya receiptNumber (issuer reference)
}