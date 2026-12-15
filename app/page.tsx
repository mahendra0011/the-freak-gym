import HomeClient from "@/components/home/HomeClient";
import { getPublicPlans } from "@/lib/os/public-plans";

export default async function HomePage() {
  const { plans, live } = await getPublicPlans();
  return <HomeClient plans={plans} plansLive={live} />;
}
