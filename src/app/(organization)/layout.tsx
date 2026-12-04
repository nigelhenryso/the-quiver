import { Header } from '@/src/components/ui/Header';

export default function OrganizationLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div className="fixed top-0 left-0 z-50 w-full">
        <Header loggedIn student={false} />
      </div>
      <div className="pt-24 lg:pt-[59px]">{children}</div>
    </>
  );
}
