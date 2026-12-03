# The Quiver

**The Quiver** is a campus marketplace where students shop official merchandise from their university organizations, and organizations manage their products, orders and sales in one place.

<p align="center">
  <img width="100%" alt="The Quiver" src="https://github.com/user-attachments/assets/bd1e6a29-7941-49f0-a53d-b78388617120" />
</p>

---

## 📸 Screenshots

### Student Side

<table>
  <tr>
    <td><img alt="Student screen 1" src="https://github.com/user-attachments/assets/c260c67f-125f-4a6e-8fa3-19692a92696c" /></td>
    <td><img alt="Student screen 2" src="https://github.com/user-attachments/assets/c5197638-d59d-44a7-9105-745a709783d0" /></td>
  </tr>
  <tr>
    <td colspan="2" align="center"><img width="50%" alt="Student screen 3" src="https://github.com/user-attachments/assets/0e7d3f1f-8d1a-4064-b9dd-20242ffffbec" /></td>
  </tr>
</table>

### Organization Side

<table>
  <tr>
    <td><img alt="Organization screen 1" src="https://github.com/user-attachments/assets/337e7759-349d-4b6c-ac1f-824a454a5ff3" /></td>
    <td><img alt="Organization screen 2" src="https://github.com/user-attachments/assets/9d8ed5e0-4e24-478b-9bc2-25db39ab9215" /></td>
  </tr>
  <tr>
    <td colspan="2" align="center"><img width="50%" alt="Organization screen 3" src="https://github.com/user-attachments/assets/65bcd24b-2097-4c80-b998-a0cebf6e5f5e" /></td>
  </tr>
</table>

---

## Features

### For Students
- **Account & Profile** – Sign up with a university email, verify with a one-time code, and manage personal details.
- **Browse Merchandise** – Discover products from joined organizations and explore other campus orgs.
- **Organization Storefronts** – View each organization's page and full product catalog.
- **Members-Only Access** – See exclusive merchandise from organizations you're a member of.
- **Product Details & Reviews** – View variants, sizes, stock, photos and ratings from other students.
- **Shopping Cart** – Keep separate carts per organization and adjust items and quantities.
- **Checkout & Payment** – Place orders and pay face-to-face or online.
- **Pre-Orders** – Reserve upcoming merchandise during an organization's pre-order period.
- **Order Tracking** – Follow orders from processing to pickup, and view receipts.
- **Ratings & Reviews** – Rate each product from claimed orders.

### For Organizations
- **Dashboard** – At-a-glance stats and recent orders.
- **Inventory Tracking** – Add, edit and manage products, variants, sizes, stock and images.
- **Order Management** – Review, update and complete customer orders and pickups.
- **Pre-Order Management** – Open and track pre-orders for upcoming merchandise.
- **Sales Tracking** – Monitor sales, best sellers and category breakdowns over time.
- **Member Management** – Upload the organization's member list to control members-only access.
- **Account Settings** – Manage the organization's profile, logo, pickup contact and password.

---

## Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | [Next.js](https://nextjs.org/) (App Router), [React](https://react.dev/), [TypeScript](https://www.typescriptlang.org/) |
| **Styling** | [Tailwind CSS](https://tailwindcss.com/), Radix UI, React Icons, Lucide |
| **Backend** | Next.js Server Actions & Route Handlers |
| **Database & Auth** | [Supabase](https://supabase.com/) (PostgreSQL, Auth, Storage, Row Level Security) |
| **Payments** | [Maya Checkout](https://developers.maya.ph/) (sandbox) |
| **Testing** | Jest, Vitest |
| **Deployment** | [Vercel](https://vercel.com/), Docker |

---

### 1. Clone the repository
```bash
git clone https://github.com/<your-org>/the-quiver.git
cd the-quiver
```

### 2. Install dependencies
```bash
pnpm install
```

### 3. Set up environment variables
Create a `.env` file in the project root:

```env
# Supabase
NEXT_PUBLIC_SUPABASE_URL=your-supabase-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key

# Maya Checkout (sandbox)
MAYA_PUBLIC_KEY=your-maya-public-key
MAYA_SECRET_KEY=your-maya-secret-key

# Server-only token for recording payments
PAYMENT_SERVER_TOKEN=your-payment-server-token
```

### 4. Start the development server
```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000)

---

## 👥 Team

Developed by **STSWENG Group 010** for STSWENG at De La Salle University.
