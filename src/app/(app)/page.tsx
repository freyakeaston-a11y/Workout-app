import { redirect } from "next/navigation";

/** Me is the home page. */
export default function Home() {
  redirect("/me");
}
