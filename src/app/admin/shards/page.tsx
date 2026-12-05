import { redirect } from "next/navigation";

/** Shards UI pruned — admin home is tenants. */
export default function AdminShardsRedirect() {
  redirect("/admin/tenants");
}
