import type { Board, BoardDay, BoardEvent } from "./types";

/** Общий для дерева расписания populate: дни, события и чьи ещё это события */
export const treePopulate = {
  scheduleDays: {
    populate: {
      events: {
        populate: {
          speaker: true,
          image: true,
          scheduleDays: { populate: { schedule: true } },
        },
      },
    },
  },
};

export const addDays = (date: string, count: number): string => {
  const result = new Date(`${date}T00:00:00Z`);
  result.setUTCDate(result.getUTCDate() + count);

  return result.toISOString().slice(0, 10);
};

/** Порядок как на сайте: сначала события до полуночи, потом после, внутри — по времени */
const compareEvents = (a: BoardEvent, b: BoardEvent): number =>
  Number(a.isAfterMidnight) - Number(b.isAfterMidnight) ||
  a.start.localeCompare(b.start) ||
  a.end.localeCompare(b.end) ||
  a.title.localeCompare(b.title);

export const toBoardEvent = (event: any, scheduleId: string): BoardEvent => {
  const days = event.scheduleDays ?? [];
  const foreign = days
    .filter((d: any) => d.schedule && d.schedule.documentId !== scheduleId)
    .map((d: any) => d.schedule.title);

  return {
    documentId: event.documentId,
    title: event.title,
    start: event.start.slice(0, 5),
    end: event.end.slice(0, 5),
    isAfterMidnight: Boolean(event.isAfterMidnight),
    isLecture: Boolean(event.isLecture),
    description: event.description || null,
    speaker: event.speaker
      ? {
          documentId: event.speaker.documentId,
          name: event.speaker.name,
          credentials: event.speaker.credentials || null,
        }
      : null,
    image: event.image
      ? { id: event.image.id, url: event.image.url, name: event.image.name }
      : null,
    dayIds: days
      .filter((d: any) => d.schedule?.documentId === scheduleId)
      .map((d: any) => d.documentId)
      .sort(),
    sharedWith: [...new Set<string>(foreign)],
  };
};

export const toBoardDays = (schedule: any): BoardDay[] =>
  (schedule?.scheduleDays ?? [])
    .map((day: any) => ({
      documentId: day.documentId,
      date: day.date,
      events: (day.events ?? [])
        .map((event: any) => toBoardEvent(event, schedule.documentId))
        .sort(compareEvents),
    }))
    .sort((a: BoardDay, b: BoardDay) => a.date.localeCompare(b.date));

export const uniqueEvents = (days: BoardDay[]): Map<string, BoardEvent> =>
  new Map(days.flatMap((d) => d.events).map((e) => [e.documentId, e]));

export const sameContent = (a: BoardEvent, b: BoardEvent): boolean =>
  a.title === b.title &&
  a.start === b.start &&
  a.end === b.end &&
  a.isAfterMidnight === b.isAfterMidnight &&
  a.isLecture === b.isLecture &&
  a.description === b.description &&
  a.speaker?.documentId === b.speaker?.documentId &&
  a.image?.id === b.image?.id;

const sameDays = (a: BoardEvent, b: BoardEvent): boolean =>
  a.dayIds.join() === b.dayIds.join();

/** Чем черновик расписания отличается от опубликованного */
export const diffBoards = (
  draft: Pick<Board, "title" | "days">,
  published: Pick<Board, "title" | "days"> | null
) => {
  const publishedDays = new Map(
    published?.days.map((d) => [d.documentId, d]) ?? []
  );
  const publishedEvents = uniqueEvents(published?.days ?? []);
  const draftEvents = uniqueEvents(draft.days);
  const draftDayIds = new Set(draft.days.map((d) => d.documentId));

  const diff = {
    schedule: draft.title !== published?.title,
    days: draft.days.filter(
      (d) => publishedDays.get(d.documentId)?.date !== d.date
    ),
    events: [...draftEvents.values()].filter((e) => {
      const other = publishedEvents.get(e.documentId);

      return !other || !sameContent(e, other) || !sameDays(e, other);
    }),
    removedDays: [...publishedDays.values()].filter(
      (d) => !draftDayIds.has(d.documentId)
    ),
    removedEvents: [...publishedEvents.values()].filter(
      (e) => !draftEvents.has(e.documentId)
    ),
  };

  return {
    ...diff,
    hasChanges: Object.values(diff).some((v) =>
      Array.isArray(v) ? v.length > 0 : v
    ),
  };
};
