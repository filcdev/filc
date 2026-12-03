/** Room identity shared by the bootstrap and the room picker. */

/** `A.007` and `As007` are the same room; only letters and digits count. */
export function roomCode(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** Turn a bare legacy name like `a123` into the `A.123` spelling. */
export function canonicalRoomShort(name: string): string {
  const match = /^([a-z])(\d{3})$/i.exec(name.trim());
  return match ? `${match[1]?.toUpperCase()}.${match[2]}` : name.trim();
}
