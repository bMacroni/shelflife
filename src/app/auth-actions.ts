"use server";

import { redirect } from "next/navigation";
import { checkLogin, createUser, currentUser, endSession, startSession, validatePassword } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { createHousehold, householdCount, joinHousehold } from "@/lib/household";

function safeNext(value: FormDataEntryValue | null): string {
  const next = String(value ?? "/");
  return next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

function back(path: string, error: string): never {
  const sep = path.includes("?") ? "&" : "?";
  redirect(`${path}${sep}error=${encodeURIComponent(error)}`);
}

export async function signIn(formData: FormData) {
  const next = safeNext(formData.get("next"));
  const user = await checkLogin(String(formData.get("email") ?? ""), String(formData.get("password") ?? ""));
  if (!user) back(`/login?next=${encodeURIComponent(next)}`, "That email and password don't match.");
  await startSession(user.id);
  redirect(next);
}

export async function signOut() {
  await endSession();
  redirect("/login");
}

/** First-time setup: makes an account and a new household. */
export async function setUp(formData: FormData) {
  const allowed = process.env.ALLOW_NEW_HOUSEHOLDS === "true" || (await householdCount()) === 0;
  if (!allowed) back("/setup", "Shelf Life is already set up here. Ask for an invite link.");
  const password = String(formData.get("password") ?? "");
  const problem = validatePassword(password);
  if (problem) back("/setup", problem);
  let userId: string;
  try {
    userId = (await createUser(String(formData.get("email") ?? ""), password)).id;
    await createHousehold(userId, String(formData.get("household") ?? ""), String(formData.get("name") ?? ""));
  } catch (error) {
    back("/setup", (error as Error).message);
  }
  await startSession(userId);
  redirect("/week");
}

/** Joining from an invite link: makes an account, or uses the signed-in one. */
export async function acceptInvite(formData: FormData) {
  const code = String(formData.get("code") ?? "");
  const page = `/invite/${encodeURIComponent(code)}`;
  const name = String(formData.get("name") ?? "");
  let user = await currentUser();
  try {
    if (!user) {
      const invite = await queryOne("select 1 from household where invite_code = $1", [code]);
      if (!invite) throw new Error("That invite link isn't valid.");
      const password = String(formData.get("password") ?? "");
      const problem = validatePassword(password);
      if (problem) throw new Error(problem);
      user = await createUser(String(formData.get("email") ?? ""), password);
      await joinHousehold(user.id, code, name);
      await startSession(user.id);
    } else {
      await joinHousehold(user.id, code, name);
    }
  } catch (error) {
    back(page, (error as Error).message);
  }
  redirect("/week");
}
