import { accountReturnPath } from "@/lib/history-routes";
import AccountScreen from "./AccountScreen";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ returnTo?: string | string[] }>;
}) {
  const { returnTo } = await searchParams;
  return <AccountScreen returnTo={accountReturnPath(returnTo)} />;
}
