import type { Permission } from "@strapi/strapi/admin";

export const PERMISSIONS = [
  { action: "api::schedule-board.use", subject: null },
] as Permission[];

const WEEKDAYS = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];

/** «Ср, 27.01» — как на вкладках сайта */
export const formatDate = (date: string): string => {
  const [, month, day] = date.split("-");

  return `${WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()]}, ${day}.${month}`;
};

export const nextDate = (date: string): string => {
  const result = new Date(`${date}T00:00:00Z`);
  result.setUTCDate(result.getUTCDate() + 1);

  return result.toISOString().slice(0, 10);
};

/** Понимает «9», «930», «9:30», «9.30», «14 05». Непонятное — null */
export const parseTime = (value: string): string | null => {
  const match =
    value.trim().match(/^(\d{1,2})(?:[:.,\s-](\d{2}))?$/) ??
    value.trim().match(/^(\d{1,2})(\d{2})$/);
  if (!match) return null;

  const [hours, minutes] = [Number(match[1]), Number(match[2] ?? 0)];
  if (hours > 23 || minutes > 59) return null;

  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
};

export const addHour = (time: string): string => {
  const [hours, minutes] = time.split(":");

  return `${String((Number(hours) + 1) % 24).padStart(2, "0")}:${minutes}`;
};

/** Ночные события относятся к предыдущему дню и на сайте стоят в его конце */
export const isNight = (start: string): boolean => start < "06:00";

/** «1 день», «3 дня», «5 дней» */
export const pluralDays = (count: number): string => {
  const [tens, ones] = [count % 100, count % 10];
  if (ones === 1 && tens !== 11) return `${count} день`;
  if (ones >= 2 && ones <= 4 && (tens < 12 || tens > 14)) return `${count} дня`;

  return `${count} дней`;
};
