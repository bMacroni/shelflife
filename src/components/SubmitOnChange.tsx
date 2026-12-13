"use client";

import type { SelectHTMLAttributes } from "react";

/** A select that saves its form as soon as a new option is picked, so there's no extra Save button. */
export function SubmitOnChange(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} onChange={(e) => e.currentTarget.form?.requestSubmit()} />;
}
