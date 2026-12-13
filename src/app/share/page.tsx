import { redirect } from "next/navigation";
import { readShared, shareDestination } from "@/lib/share";

// The phone's share sheet opens this page (see share_target in manifest.webmanifest).
// It finds the recipe link and hands off to the normal import, which falls back to pasting the text
// when a site won't let the app read the page.
export default async function SharePage({
  searchParams,
}: {
  searchParams: Promise<{ title?: string; text?: string; url?: string }>;
}) {
  const { title, text, url } = await searchParams;
  redirect(shareDestination(readShared({ title, text, url })));
}
