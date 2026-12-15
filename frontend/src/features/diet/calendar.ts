export type DateRange = { start: string; end: string };
const iso = new Intl.DateTimeFormat("en-CA");
const shortDate = new Intl.DateTimeFormat("zh-CN", { month: "long", day: "numeric" });
const fullDate = new Intl.DateTimeFormat("zh-CN", {
  year: "numeric",
  month: "long",
  day: "numeric",
});
export const weekday = new Intl.DateTimeFormat("zh-CN", { weekday: "long" });
export const date = (day: string) => new Date(day + "T12:00:00");
export function dateLabel(day: string, today: string) {
  return (day.slice(0, 4) !== today.slice(0, 4) ? fullDate : shortDate).format(date(day));
}
export function shift(day: string, offset: number) {
  const current = date(day);
  current.setDate(current.getDate() + offset);
  return iso.format(current);
}
