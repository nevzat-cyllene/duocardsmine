import { HomeEntry } from "@/components/home-entry";

/** Client cache-first home — tab switches never wait on a full RSC reload. */
export default function DashboardPage() {
  return <HomeEntry />;
}
