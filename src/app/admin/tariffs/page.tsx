import { redirect } from "next/navigation";

/** Wholesale tariffs UI pruned from admin nav. */
export default function AdminTariffsRedirect() {
  redirect("/admin/tenants");
}
