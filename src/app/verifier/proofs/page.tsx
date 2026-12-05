import { redirect } from "next/navigation";

/** Fake Merkle inspector pruned — desk runs real Ed25519 + status checks. */
export default function VerifierProofsRedirect() {
  redirect("/verifier");
}
