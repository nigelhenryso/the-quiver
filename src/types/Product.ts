export type Product = {
    product_id: string;
    organization_id: string;
    category_id: string | null;
    name: string;
    price: number;
    description: string | null;
    is_active: boolean;
    is_for_members_only: boolean;
    cover_video_path: string | null;
    pickup_contact_person: string | null;
    pickup_contact_email: string | null;
    pickup_contact_number: string | null;
    pickup_social_url: string | null;
    preorder_start_date: string | null;
    preorder_end_date: string | null;
    product_line: string | null; // "Org's Product Line or Collection Name" on the details page
    size_chart_url: string | null; // storage path of the size chart image
    last_inventory_edit_id: string | null;
    created_at: string;
    updated_at: string;
}
