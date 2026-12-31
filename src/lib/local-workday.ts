/** Pakistan shop day, independent of Vercel/server or a cashier device timezone. */
export function karachiWorkday(now = new Date()) {
  const offset = 5*3_600_000, day = 86_400_000;
  const start = Math.floor((now.getTime()+offset)/day)*day-offset;
  return { gte:new Date(start), lt:new Date(start+day) };
}

