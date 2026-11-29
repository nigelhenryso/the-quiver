export type Organization ={
    organization_id: string;
    name: string;
    acronym: string;
    organization_email: string;
    contact_person: string | null; // pickup point person shown at checkout
    contact_person_email: string | null;
    contact_number: string | null;
    contact_person_link: string | null; // the point person's profile / social link
    date_joined: string;
    social_media_link: string;
}