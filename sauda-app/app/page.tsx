
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/session";

export default function Home() {
  const user = getSessionUser();
  if (!user) redirect("/login");
  if (user.role === "purchase") redirect("/purchase");
  if (user.role === "sales") redirect("/sales");
  if (user.role === "warehouse") redirect("/warehouse");
  redirect("/dashboard");
}
