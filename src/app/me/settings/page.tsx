import { redirect } from "next/navigation";

// /settings is the one canonical profile/account settings page (Account/
// Publishing/Appearance/Notifications/Privacy tabs — the Publishing tab
// covers exactly what this page used to: display_name/title/bio). This
// used to be a full second implementation of that same display_name/title/
// bio editor, writing to the identical saveMyAuthorProfile()/POST
// /api/authors/me — kept only as a redirect so any existing link/bookmark
// to /me/settings still lands somewhere useful, landing directly on the
// Publishing tab rather than the default Account tab.
export default function MeSettingsRedirect() {
  redirect("/settings?tab=publishing");
}
