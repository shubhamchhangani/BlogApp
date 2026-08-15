import { redirect } from "next/navigation";

export default function MeIndexRedirect() {
  redirect("/me/stories");
}
