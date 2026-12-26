import { checkDatabase } from "@/lib/db-check";
import { householdCount, householdExists } from "@/lib/household";
import { householdIdForNote, newHouseholdKey, readNewHouseholdToken } from "@/lib/new-household-invite";
import { setUp } from "../auth-actions";

export const dynamic = "force-dynamic";

function Message({ title, text }: { title: string; text: string }) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6">
      <h1 className="text-2xl font-bold">{title}</h1>
      <p className="mt-4 text-stone-600">{text}</p>
    </main>
  );
}

export default async function SetupPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; invite?: string }>;
}) {
  const { error, invite } = await searchParams;
  const problem = await checkDatabase();
  if (problem) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6">
        <h1 className="text-2xl font-bold">Shelf Life isn&apos;t ready yet</h1>
        <p className="mt-4 font-medium">{problem.title}</p>
        <p className="mt-2 text-stone-600">{problem.fix}</p>
      </main>
    );
  }
  let invitedBy: string | null = null;
  if (invite) {
    const key = newHouseholdKey();
    const note = readNewHouseholdToken(invite, key);
    if (!note) {
      return <Message title="This link has run out" text="Links to start a household last 7 days. Ask for a new one." />;
    }
    if (await householdExists(householdIdForNote(note, key))) {
      return (
        <Message
          title="This link was already used"
          text="Someone already started a household with it. Sign in, or ask for a new link."
        />
      );
    }
    invitedBy = note.by || "Someone";
  }
  const open = Boolean(invite) || process.env.ALLOW_NEW_HOUSEHOLDS === "true" || (await householdCount()) === 0;
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6">
      <h1 className="text-2xl font-bold">{invitedBy ? "Start your own household" : "Set up Shelf Life"}</h1>
      {invitedBy && (
        <p className="mt-2 text-stone-600">
          {invitedBy} invited you to Shelf Life. This makes a household of your own, with its own plan, recipes and
          list. Nobody else sees it unless you invite them.
        </p>
      )}
      {!open ? (
        <p className="mt-4 text-stone-600">Shelf Life is already set up here. Ask your household for their invite link.</p>
      ) : (
        <>
          <p className="mt-2 text-stone-600">
            You&apos;ll start with Aldi, Trader Joe&apos;s and the usual store sections. You can invite the rest of the
            household after this.
          </p>
          {error && <p className="mt-4 rounded-xl bg-red-50 p-3 text-red-700">{error}</p>}
          <form action={setUp} className="mt-6 space-y-3">
            {invite && <input type="hidden" name="invite" value={invite} />}
            <label className="block text-sm font-medium">
              Household name
              <input name="household" className="input mt-1" placeholder="The Smiths" required />
            </label>
            <label className="block text-sm font-medium">
              Your name
              <input name="name" className="input mt-1" required />
            </label>
            <label className="block text-sm font-medium">
              Email
              <input name="email" type="email" autoComplete="email" className="input mt-1" required />
            </label>
            <label className="block text-sm font-medium">
              Password (at least 8 characters)
              <input name="password" type="password" minLength={8} autoComplete="new-password" className="input mt-1" required />
            </label>
            <button className="btn-primary w-full">Start planning</button>
          </form>
        </>
      )}
    </main>
  );
}
