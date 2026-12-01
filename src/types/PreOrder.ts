import type { OrgSummary } from "./StudentOrders";

export type PreOrder = {
    preorder_id: string;
    variant_id: string;
    student_id: string;
    organization_id: string;
    quantity: number;
    created_at: string;
    updated_at: string;
}

export type StudentPreOrder = {
  id: string;
  organization: OrgSummary;
  productId: string | null;
  productName: string;
  editable: boolean;
  variant: string;
  imageUrl: string | null;
  quantity: number;
  version: string;
};
