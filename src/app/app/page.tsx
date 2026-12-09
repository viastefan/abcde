import { redirect } from "next/navigation";
import { currentUser } from "@/lib/session";
import Clock from "@/components/Clock";

export default async function AppPage() {
  const user = await currentUser();
  if (!user) redirect("/login");
  return <Clock userName={user.name} />;
}
