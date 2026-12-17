import MemberStoreClient from "@/components/os/member/MemberStoreClient";

export default async function MemberStorePage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const { tab } = await searchParams;
  const initialTab =
    tab === "cart" ? "cart" : tab === "orders" ? "orders" : tab === "wishlist" ? "wishlist" : "products";
  return <MemberStoreClient initialTab={initialTab} />;
}
