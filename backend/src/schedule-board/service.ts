import type { Core } from "@strapi/strapi";
import { errors } from "@strapi/utils";
import type {
  Board,
  BoardEvent,
  BoardSpeaker,
  EventInput,
  FillMode,
  ScheduleListItem,
} from "./types";
import {
  addDays,
  diffBoards,
  sameContent,
  toBoardDays,
  toBoardEvent,
  treePopulate,
  uniqueEvents,
} from "./utils";

const SCHEDULE = "api::schedule.schedule";
const DAY = "api::schedule-day.schedule-day";
const EVENT = "api::event.event";
const SPEAKER = "api::speaker.speaker";

const TEMPLATE_TITLE = "Шаблон расписания";
/** У дня обязательно есть дата, поэтому дни шаблона живут в заведомо условном году */
const TEMPLATE_START = "2000-01-01";

/**
 * Операции доски. Все правки идут в черновики, сайт меняет только publish().
 * userId нужен, чтобы в Strapi было видно, кто создал и изменил запись.
 */
export const createBoardService = (strapi: Core.Strapi, userId?: number) => {
  // Типы в types/generated описывают связи строже, чем нужно для connect/disconnect
  const docs = (uid: string) => strapi.documents(uid as any) as any;

  const created = { createdBy: userId, updatedBy: userId };
  const updated = { updatedBy: userId };

  const templateStore = strapi.store({
    type: "plugin",
    name: "schedule-board",
    key: "template",
  });

  /** documentId шаблона. Если шаблон удалили в обычной админке — null */
  const getTemplateId = async (): Promise<string | null> => {
    const documentId = (await templateStore.get({})) as string | null;
    if (!documentId) return null;

    const template = await docs(SCHEDULE).findOne({ documentId });

    return template ? documentId : null;
  };

  const loadTree = async (
    documentId: string,
    status: "draft" | "published"
  ) => {
    const schedule = await docs(SCHEDULE).findOne({
      documentId,
      status,
      populate: treePopulate,
    });

    return schedule
      ? { title: schedule.title as string, days: toBoardDays(schedule) }
      : null;
  };

  const getDraft = async (documentId: string) => {
    const draft = await loadTree(documentId, "draft");
    if (!draft) throw new errors.NotFoundError("Расписание не найдено");

    return draft;
  };

  const getBoard = async (documentId: string): Promise<Board> => {
    const draft = await getDraft(documentId);
    const published = await loadTree(documentId, "published");

    return {
      documentId,
      ...draft,
      isTemplate: documentId === (await getTemplateId()),
      isPublished: Boolean(published),
      hasChanges: diffBoards(draft, published).hasChanges,
    };
  };

  const listSchedules = async (): Promise<ScheduleListItem[]> => {
    const templateId = await getTemplateId();
    const published = await docs(SCHEDULE).findMany({ status: "published" });
    const publishedIds = new Set(published.map((s: any) => s.documentId));
    const drafts = await docs(SCHEDULE).findMany({
      populate: { scheduleDays: true },
    });

    // Сначала самые поздние школы, шаблон и расписания без дней — в конце
    const lastDate = (s: any): string =>
      (s.scheduleDays ?? []).reduce(
        (max: string, d: any) => (d.date > max ? d.date : max),
        ""
      );

    return drafts
      .sort((a: any, b: any) => lastDate(b).localeCompare(lastDate(a)))
      .map((s: any) => ({
        documentId: s.documentId,
        title: s.title,
        isTemplate: s.documentId === templateId,
        isPublished: publishedIds.has(s.documentId),
        daysCount: s.scheduleDays?.length ?? 0,
      }));
  };

  const listSpeakers = async (): Promise<BoardSpeaker[]> => {
    const speakers = await docs(SPEAKER).findMany({ sort: "name:asc" });

    return speakers.map((s: any) => ({
      documentId: s.documentId,
      name: s.name,
      credentials: s.credentials || null,
    }));
  };

  const createSpeaker = async (
    name: string,
    credentials: string | null
  ): Promise<BoardSpeaker> => {
    const { documentId } = await docs(SPEAKER).create({
      data: { name, credentials, ...created },
    });

    return { documentId, name, credentials };
  };

  const hasPublished = async (uid: string, documentId: string) =>
    Boolean(await docs(uid).findOne({ documentId, status: "published" }));

  const createDay = async (scheduleId: string, date: string) => {
    const day = await docs(DAY).create({
      data: { date, schedule: scheduleId, ...created },
    });

    return day.documentId as string;
  };

  const createEventEntry = (data: EventInput, dayIds: string[]) =>
    docs(EVENT).create({
      data: {
        isLecture: false,
        isAfterMidnight: false,
        ...data,
        scheduleDays: { connect: dayIds },
        ...created,
      },
    });

  const toInput = (event: BoardEvent): EventInput => ({
    title: event.title,
    start: `${event.start}:00`,
    end: `${event.end}:00`,
    isAfterMidnight: event.isAfterMidnight,
    isLecture: event.isLecture,
    description: event.description,
    speaker: event.speaker?.documentId ?? null,
    image: event.image?.id ?? null,
  });

  /**
   * Убирает событие из дней черновика. Запись, которая больше нигде не нужна, удаляется
   * сразу, если её нет на сайте; иначе её удалит publish()
   */
  const detachEvent = async (event: BoardEvent, dayIds: string[]) => {
    const isUnused =
      event.sharedWith.length === 0 &&
      event.dayIds.every((id) => dayIds.includes(id));

    if (isUnused && !(await hasPublished(EVENT, event.documentId))) {
      await docs(EVENT).delete({ documentId: event.documentId });
      return;
    }

    await docs(EVENT).update({
      documentId: event.documentId,
      data: { scheduleDays: { disconnect: dayIds }, ...updated },
    });
  };

  const findDay = (draft: Pick<Board, "days">, dayId: string) => {
    const day = draft.days.find((d) => d.documentId === dayId);
    if (!day) throw new errors.NotFoundError("День не найден, обновите страницу");

    return day;
  };

  const findEvent = (draft: Pick<Board, "days">, eventId: string) => {
    const event = uniqueEvents(draft.days).get(eventId);
    if (!event) {
      throw new errors.NotFoundError("Событие не найдено, обновите страницу");
    }

    return event;
  };

  const assertDateIsFree = (
    draft: Pick<Board, "days">,
    date: string,
    exceptDayId?: string
  ) => {
    if (draft.days.some((d) => d.date === date && d.documentId !== exceptDayId)) {
      throw new errors.ValidationError("День с такой датой уже есть");
    }
  };

  const addDay = async (scheduleId: string, date: string) => {
    assertDateIsFree(await getDraft(scheduleId), date);
    await createDay(scheduleId, date);
  };

  const updateDay = async (scheduleId: string, dayId: string, date: string) => {
    const draft = await getDraft(scheduleId);
    findDay(draft, dayId);
    assertDateIsFree(draft, date, dayId);
    await docs(DAY).update({ documentId: dayId, data: { date, ...updated } });
  };

  const removeDay = async (scheduleId: string, dayId: string) => {
    const day = findDay(await getDraft(scheduleId), dayId);

    for (const event of day.events) await detachEvent(event, [dayId]);

    if (await hasPublished(DAY, dayId)) {
      await docs(DAY).update({
        documentId: dayId,
        data: { schedule: null, ...updated },
      });
    } else {
      await docs(DAY).delete({ documentId: dayId });
    }
  };

  const addEvent = async (
    scheduleId: string,
    dayIds: string[],
    data: EventInput
  ) => {
    const draft = await getDraft(scheduleId);
    dayIds.forEach((id) => findDay(draft, id));
    await createEventEntry(data, dayIds);
  };

  /**
   * onlyDayId — менять событие только в этом дне, без него — во всех днях расписания.
   * dayIds — в каких днях событие должно оказаться (без него дни не меняются).
   *
   * Если запись нужна кому-то ещё (другому расписанию или остальным дням), правка
   * уходит в копию, а исходная запись остаётся как была.
   */
  const updateEvent = async (
    scheduleId: string,
    eventId: string,
    data: EventInput,
    { onlyDayId, dayIds }: { onlyDayId?: string; dayIds?: string[] }
  ) => {
    const draft = await getDraft(scheduleId);
    const event = findEvent(draft, eventId);
    const scope = onlyDayId ? [onlyDayId] : event.dayIds;
    const target = dayIds ?? scope;

    if (scope.some((id) => !event.dayIds.includes(id))) {
      throw new errors.NotFoundError("Событие уже перенесли, обновите страницу");
    }
    target.forEach((id) => findDay(draft, id));

    const isShared =
      event.sharedWith.length > 0 || scope.length < event.dayIds.length;

    if (Object.keys(data).length > 0 && isShared) {
      await createEventEntry({ ...toInput(event), ...data }, target);
      await detachEvent(event, scope);
      return;
    }

    await docs(EVENT).update({
      documentId: eventId,
      data: {
        ...data,
        scheduleDays: {
          connect: target.filter((id) => !event.dayIds.includes(id)),
          disconnect: scope.filter((id) => !target.includes(id)),
        },
        ...updated,
      },
    });
  };

  const removeEvent = async (
    scheduleId: string,
    eventId: string,
    onlyDayId?: string
  ) => {
    const event = findEvent(await getDraft(scheduleId), eventId);
    await detachEvent(event, onlyDayId ? [onlyDayId] : event.dayIds);
  };

  /**
   * Копирует события: первый день в первый, второй во второй и так далее. События
   * создаются заново, поэтому правки в копии не задевают источник. Повторяющееся
   * событие (завтрак) остаётся одной записью на все дни нового расписания.
   */
  const copyEvents = async (sourceId: string, targetDayIds: string[]) => {
    const { days } = await getDraft(sourceId);
    const dayMap = new Map(
      days.map((d, i) => [d.documentId, targetDayIds[i]] as const)
    );

    for (const event of uniqueEvents(days).values()) {
      const dayIds = event.dayIds.map((id) => dayMap.get(id)).filter(Boolean);
      if (dayIds.length > 0) await createEventEntry(toInput(event), dayIds);
    }
  };

  const createDays = async (scheduleId: string, start: string, count: number) => {
    const ids: string[] = [];
    for (let i = 0; i < count; i++) {
      ids.push(await createDay(scheduleId, addDays(start, i)));
    }

    return ids;
  };

  const createSchedule = async (params: {
    title: string;
    startDate: string;
    daysCount: number;
    sourceId?: string;
  }): Promise<string> => {
    const { title, startDate, daysCount, sourceId } = params;

    if (await docs(SCHEDULE).findFirst({ filters: { title } })) {
      throw new errors.ValidationError("Расписание с таким названием уже есть");
    }

    const { documentId } = await docs(SCHEDULE).create({
      data: { title, ...created },
    });
    const dayIds = await createDays(documentId, startDate, daysCount);
    if (sourceId) await copyEvents(sourceId, dayIds);

    return documentId;
  };

  const clearEvents = async (scheduleId: string) => {
    const { days } = await getDraft(scheduleId);
    for (const event of uniqueEvents(days).values()) {
      await detachEvent(event, event.dayIds);
    }
  };

  /** Заполняет существующее расписание. Недостающие дни добавляются в конец */
  const fillSchedule = async (
    scheduleId: string,
    sourceId: string,
    mode: FillMode,
    startDate?: string
  ) => {
    if (scheduleId === sourceId) {
      throw new errors.ValidationError("Нельзя заполнить расписание из него самого");
    }

    const target = await getDraft(scheduleId);
    const source = await getDraft(sourceId);
    if (target.days.length === 0 && !startDate) {
      throw new errors.ValidationError("Укажите дату первого дня");
    }

    if (mode === "replace") await clearEvents(scheduleId);

    const dayIds = target.days.map((d) => d.documentId);
    const missing = source.days.length - dayIds.length;
    if (missing > 0) {
      const next = target.days.length
        ? addDays(target.days[target.days.length - 1].date, 1)
        : startDate;
      dayIds.push(...(await createDays(scheduleId, next, missing)));
    }

    await copyEvents(sourceId, dayIds);
  };

  /** Удалить можно только то, чего нет на сайте. Остальное — через обычную админку */
  const deleteSchedule = async (scheduleId: string) => {
    if (await hasPublished(SCHEDULE, scheduleId)) {
      throw new errors.ValidationError(
        "Опубликованное расписание нельзя удалить с доски"
      );
    }

    const { days } = await getDraft(scheduleId);
    for (const day of days) await removeDay(scheduleId, day.documentId);
    await docs(SCHEDULE).delete({ documentId: scheduleId });
  };

  /** Делает из расписания шаблон (копию). Прежний шаблон заменяется */
  const saveAsTemplate = async (sourceId: string) => {
    const source = await getDraft(sourceId);
    let templateId = await getTemplateId();
    if (templateId === sourceId) {
      throw new errors.ValidationError("Это и есть шаблон");
    }

    if (templateId) {
      const template = await getDraft(templateId);
      for (const day of template.days) await removeDay(templateId, day.documentId);
      const dayIds = await createDays(templateId, TEMPLATE_START, source.days.length);
      await copyEvents(sourceId, dayIds);
    } else {
      templateId = await createSchedule({
        title: TEMPLATE_TITLE,
        startDate: TEMPLATE_START,
        daysCount: source.days.length,
        sourceId,
      });
      await templateStore.set({ value: templateId });
    }

    return templateId;
  };

  /** Событие убрали из черновика этого расписания, но на сайте оно в нём ещё есть */
  const unpublishRemovedEvent = async (scheduleId: string, event: BoardEvent) => {
    const { documentId } = event;
    const populate = treePopulate.scheduleDays.populate.events.populate;
    const draft = await docs(EVENT).findOne({ documentId, populate });
    const draftEvent = draft && toBoardEvent(draft, scheduleId);

    if (!draftEvent || draftEvent.sharedWith.length === 0) {
      await docs(EVENT).delete({ documentId });
      return;
    }

    const published = await docs(EVENT).findOne({
      documentId,
      status: "published",
      populate,
    });
    const foreignDays = (entry: any) =>
      entry.scheduleDays
        .filter((d: any) => d.schedule && d.schedule.documentId !== scheduleId)
        .map((d: any) => d.documentId)
        .sort()
        .join();

    // Запись общая с другим расписанием. Если там нет своих неопубликованных правок,
    // публикуем её как обычно, иначе только отвязываем, чтобы не выложить чужой черновик
    if (
      sameContent(draftEvent, event) &&
      foreignDays(draft) === foreignDays(published)
    ) {
      await docs(EVENT).publish({ documentId });
      return;
    }

    await strapi.db.query(EVENT).update({
      where: { id: published.id },
      data: {
        scheduleDays: {
          disconnect: published.scheduleDays
            .filter((d: any) => d.schedule?.documentId === scheduleId)
            .map((d: any) => ({ id: d.id })),
        },
      },
    });
  };

  /** Выкладывает на сайт только то, что изменилось */
  const publish = async (scheduleId: string) => {
    if (scheduleId === (await getTemplateId())) {
      throw new errors.ValidationError("Шаблон не публикуется");
    }

    const diff = diffBoards(
      await getDraft(scheduleId),
      await loadTree(scheduleId, "published")
    );

    // Порядок важен: связь попадает на сайт, только если обе записи опубликованы
    if (diff.schedule) await docs(SCHEDULE).publish({ documentId: scheduleId });

    for (const { documentId } of diff.days) {
      await docs(DAY).publish({ documentId });
    }

    for (const { documentId, speaker } of diff.events) {
      if (speaker && !(await hasPublished(SPEAKER, speaker.documentId))) {
        await docs(SPEAKER).publish({ documentId: speaker.documentId });
      }
      await docs(EVENT).publish({ documentId });
    }

    for (const event of diff.removedEvents) {
      await unpublishRemovedEvent(scheduleId, event);
    }

    for (const { documentId } of diff.removedDays) {
      await docs(DAY).delete({ documentId });
    }
  };

  return {
    listSchedules,
    listSpeakers,
    createSpeaker,
    getBoard,
    createSchedule,
    deleteSchedule,
    fillSchedule,
    saveAsTemplate,
    publish,
    addDay,
    updateDay,
    removeDay,
    addEvent,
    updateEvent,
    removeEvent,
  };
};
