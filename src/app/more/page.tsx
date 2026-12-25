import Link from "next/link";
import { Page } from "@/components/TabBar";
import { signOut } from "../auth-actions";

export default function MorePage() {
  return (
    <Page title="More" tone="lilac">
      <ul className="card divide-y divide-stone-100">
        <li>
          <Link href="/more/staples" className="block px-4 py-4 font-medium">
            Staples
            <span className="block text-sm font-normal text-stone-500">Milk, eggs and the rest of every week&apos;s list</span>
          </Link>
        </li>
        <li>
          <Link href="/more/templates" className="block px-4 py-4 font-medium">
            Week templates
            <span className="block text-sm font-normal text-stone-500">A week of dinners you can load into any week</span>
          </Link>
        </li>
        <li>
          <Link href="/more/supplies" className="block px-4 py-4 font-medium">
            Household supplies
            <span className="block text-sm font-normal text-stone-500">Diapers, wipes, dish soap: on the list when they run low</span>
          </Link>
        </li>
        <li>
          <Link href="/more/receipts" className="block px-4 py-4 font-medium">
            Receipts and prices
            <span className="block text-sm font-normal text-stone-500">Snap a receipt to see what you spend and what things cost</span>
          </Link>
        </li>
        <li>
          <Link href="/more/stores" className="block px-4 py-4 font-medium">
            Stores
            <span className="block text-sm font-normal text-stone-500">Add a store, and put its sections in the order you walk them</span>
          </Link>
        </li>
        <li>
          <Link href="/more/household" className="block px-4 py-4 font-medium">
            Household
            <span className="block text-sm font-normal text-stone-500">Who&apos;s in, and the invite link</span>
          </Link>
        </li>
      </ul>
      <form action={signOut} className="mt-6">
        <button className="text-sm text-stone-500 underline">Sign out</button>
      </form>
    </Page>
  );
}
