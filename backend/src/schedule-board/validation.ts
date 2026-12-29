import { errors } from "@strapi/utils";
import type { EventInput, FillMode } from "./types";

const fail = (message: string): never => {
  throw new errors.ValidationError(message);
};

export const parseString = (value: unknown, name: string): string => {
  if (typeof value !== "string" || !value.trim()) {
    return fail(`Поле «${name}» обязательно`);
  }

  if (value.trim().length > 255) return fail(`Поле «${name}» длиннее 255 символов`);

  return value.trim();
};

/** Необязательный текст любой длины */
export const parseText = (value: unknown, name: string): string | null => {
  if (value == null || value === "") return null;

  return typeof value === "string"
    ? value
    : fail(`Поле «${name}» должно быть текстом`);
};

export const parseDate = (value: unknown): string => {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    Number.isNaN(Date.parse(value)) ||
    new Date(value).toISOString().slice(0, 10) !== value
  ) {
    return fail("Некорректная дата");
  }

  return value;
};

export const parseIds = (value: unknown): string[] => {
  if (
    !Array.isArray(value) ||
    value.length === 0 ||
    !value.every((id) => typeof id === "string" && id)
  ) {
    return fail("Нужен хотя бы один день");
  }

  return [...new Set(value as string[])];
};

export const parseDaysCount = (value: unknown): number => {
  const count = Number(value);

  return Number.isInteger(count) && count >= 1 && count <= 31
    ? count
    : fail("Количество дней — от 1 до 31");
};

export const parseFillMode = (value: unknown): FillMode =>
  value === "append" || value === "replace"
    ? value
    : fail("Некорректный режим заполнения");

const parseTime = (value: unknown): string =>
  typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
    ? `${value}:00`
    : fail("Время нужно в формате ЧЧ:ММ");

const parseBoolean = (value: unknown): boolean =>
  typeof value === "boolean" ? value : fail("Ожидалось true или false");

/** Берёт из запроса только известные поля. Не переданные поля не меняются */
export const parseEvent = (value: unknown, isNew = false): EventInput => {
  const body = (value && typeof value === "object" ? value : {}) as Record<
    string,
    unknown
  >;
  const has = (key: string) => body[key] !== undefined;
  const result: EventInput = {};

  if (isNew || has("title")) result.title = parseString(body.title, "Название");
  if (isNew || has("start")) result.start = parseTime(body.start);
  if (isNew || has("end")) result.end = parseTime(body.end);
  if (has("isLecture")) result.isLecture = parseBoolean(body.isLecture);
  if (has("isAfterMidnight")) {
    result.isAfterMidnight = parseBoolean(body.isAfterMidnight);
  }

  if (has("description")) {
    result.description = parseText(body.description, "Описание");
  }

  if (has("speaker")) {
    if (body.speaker !== null && typeof body.speaker !== "string") {
      fail("Некорректный спикер");
    }
    result.speaker = (body.speaker as string) || null;
  }

  if (has("image")) {
    if (body.image !== null && !Number.isInteger(body.image)) {
      fail("Некорректная картинка");
    }
    result.image = body.image as number | null;
  }

  return result;
};
