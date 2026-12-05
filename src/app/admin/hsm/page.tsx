import { redirect } from "next/navigation";

/** HSM theater pruned — signing is env/Ed25519, managed outside this UI. */
export default function AdminHsmRedirect() {
  redirect("/admin/tenants");
}
