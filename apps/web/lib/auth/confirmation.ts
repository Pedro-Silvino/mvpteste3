// Supabase only fills new_email when "Confirm email" is on. A confirmed address has email_confirmed_at.
export function emailConfirmationPending(
  user: { email?: string | null; new_email?: string | null; email_confirmed_at?: string | null } | null,
  submittedEmail: string,
): boolean {
  const want = submittedEmail.trim().toLowerCase();
  if (!user) return true;
  if ((user.new_email ?? "").toLowerCase() === want) return true;
  return user.email?.toLowerCase() === want && !user.email_confirmed_at;
}
