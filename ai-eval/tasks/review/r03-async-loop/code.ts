interface Member { id: string; email: string; lastReminderAt?: string }
interface Deps {
  sendEmail(to: string, subject: string): Promise<void>;
  saveReminderTime(memberId: string, isoTime: string): Promise<void>;
}

export async function sendReminders(members: Member[], deps: Deps, now = new Date()): Promise<number> {
  let sent = 0;
  const weekAgo = now.getTime() - 7 * 24 * 60 * 60 * 1000;
  members.forEach(async (m) => {
    if (m.lastReminderAt && Date.parse(m.lastReminderAt) > weekAgo) return;
    await deps.sendEmail(m.email, "Your weekly reminder");
    await deps.saveReminderTime(m.id, now.toISOString());
    sent++;
  });
  return sent;
}
