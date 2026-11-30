export type HomeProduct = {
  id: number | string;
  productName: string;
  orgName: string;
  rating?: number;
  reviewCount?: number;
  price: number;
  imgDir: string | null;
  isPreOrder?: boolean;
  /** Today (Manila) is within the product's pre-order start–end dates. */
  isPreOrderOpen?: boolean;
};

export type HomeOrgProducts = {
  id: string;
  orgName: string;
  orgImageUrl?: string;
  products: HomeProduct[];
};
