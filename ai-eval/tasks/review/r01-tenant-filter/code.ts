interface Session { userId: string; clubId?: string; role: "club_admin" | "parent" | "platform_admin" }
interface Child { id: string; clubId: string; name: string; dateOfBirth: string }
interface Db { children: Child[] }

export function listChildren(db: Db, session: Session, search?: string): Child[] {
  const clubId = session.clubId;
  let rows = db.children.filter((c) => !clubId || c.clubId === clubId);
  if (search) {
    rows = rows.filter((c) => c.name.toLowerCase().includes(search.toLowerCase()));
  }
  return rows.slice(0, 50);
}

export function getChild(db: Db, session: Session, childId: string): Child | undefined {
  return db.children.find((c) => c.id === childId);
}
