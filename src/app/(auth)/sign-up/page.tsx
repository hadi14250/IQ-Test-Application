import { redirect } from "next/navigation";

// Sign-up uses the same magic-link flow as sign-in. Send users to /sign-in
// to keep one canonical flow.
export default function SignUpPage() {
  redirect("/sign-in");
}
