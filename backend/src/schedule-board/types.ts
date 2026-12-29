/** То, что доска получает от сервера. Эти же типы использует страница в src/admin/schedule-board */

export type BoardSpeaker = {
  documentId: string;
  name: string;
  credentials: string | null;
};

export type BoardImage = { id: number; url: string; name: string };

export type BoardEvent = {
  documentId: string;
  title: string;
  /** HH:MM */
  start: string;
  /** HH:MM */
  end: string;
  isAfterMidnight: boolean;
  isLecture: boolean;
  description: string | null;
  speaker: BoardSpeaker | null;
  image: BoardImage | null;
  /** Дни этого расписания, в которых стоит событие */
  dayIds: string[];
  /** Названия других расписаний, где используется эта же запись */
  sharedWith: string[];
};

export type BoardDay = {
  documentId: string;
  /** YYYY-MM-DD */
  date: string;
  events: BoardEvent[];
};

export type Board = {
  documentId: string;
  title: string;
  isTemplate: boolean;
  isPublished: boolean;
  /** Есть правки, которых ещё нет на сайте */
  hasChanges: boolean;
  days: BoardDay[];
};

export type ScheduleListItem = {
  documentId: string;
  title: string;
  isTemplate: boolean;
  isPublished: boolean;
  daysCount: number;
};

export type EventInput = {
  title?: string;
  start?: string;
  end?: string;
  isAfterMidnight?: boolean;
  isLecture?: boolean;
  description?: string | null;
  /** documentId спикера */
  speaker?: string | null;
  /** id файла в медиатеке */
  image?: number | null;
};

export type FillMode = "append" | "replace";
