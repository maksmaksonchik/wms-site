import type { Core } from "@strapi/strapi";
import { createBoardService } from "./service";
import {
  parseDate,
  parseDaysCount,
  parseEvent,
  parseFillMode,
  parseIds,
  parseString,
  parseText,
} from "./validation";

type Service = ReturnType<typeof createBoardService>;

const PERMISSION = "api::schedule-board.use";

/**
 * Доска расписания: страница в админке, где события редактируются карточками по дням.
 * Интерфейс — в src/admin/schedule-board. Своих таблиц нет, доска работает с обычными
 * Schedule, Schedule Day и Event. Как отключить — в README, «Доска расписания».
 */
export const registerScheduleBoard = (strapi: Core.Strapi) => {
  // Правки идут по одной: одновременные запросы не должны дважды отделить одно событие
  let queue: Promise<unknown> = Promise.resolve();

  const exclusive = <T>(run: () => Promise<T>): Promise<T> => {
    const result = queue.then(run);
    queue = result.catch(() => undefined);

    return result;
  };

  const read =
    (run: (service: Service, ctx: any) => Promise<unknown>) =>
    async (ctx: any) => {
      ctx.body = await run(createBoardService(strapi), ctx);
    };

  /** Правка целиком в транзакции: при ошибке не остаётся половины изменений */
  const write =
    (run: (service: Service, ctx: any, body: any) => Promise<unknown>) =>
    async (ctx: any) => {
      const service = createBoardService(strapi, ctx.state.user?.id);
      const body = ctx.request.body ?? {};

      ctx.body = await exclusive(() =>
        strapi.db.transaction(() => run(service, ctx, body))
      );
    };

  /** Правка расписания из адреса. В ответе — вся доска после изменений */
  const edit = (
    run: (service: Service, id: string, body: any, ctx: any) => Promise<unknown>
  ) =>
    write(async (service, ctx, body) => {
      await run(service, ctx.params.id, body, ctx);

      return service.getBoard(ctx.params.id);
    });

  const optionalId = (value: unknown) =>
    value ? parseString(value, "id") : undefined;

  const routes: [string, string, (ctx: any) => Promise<void>][] = [
    ["GET", "/schedules", read((service) => service.listSchedules())],
    [
      "POST",
      "/schedules",
      write(async (service, _ctx, body) => {
        const id = await service.createSchedule({
          title: parseString(body.title, "Название"),
          startDate: parseDate(body.startDate),
          daysCount: parseDaysCount(body.daysCount),
          sourceId: optionalId(body.sourceId),
        });

        return service.getBoard(id);
      }),
    ],
    [
      "GET",
      "/schedules/:id",
      read((service, ctx) => service.getBoard(ctx.params.id)),
    ],
    [
      "DELETE",
      "/schedules/:id",
      write(async (service, ctx) => {
        await service.deleteSchedule(ctx.params.id);

        return { ok: true };
      }),
    ],
    [
      "POST",
      "/schedules/:id/fill",
      edit((service, id, body) =>
        service.fillSchedule(
          id,
          parseString(body.sourceId, "Источник"),
          parseFillMode(body.mode),
          body.startDate ? parseDate(body.startDate) : undefined
        )
      ),
    ],
    [
      "POST",
      "/schedules/:id/save-as-template",
      write(async (service, ctx) =>
        service.getBoard(await service.saveAsTemplate(ctx.params.id))
      ),
    ],
    [
      "POST",
      "/schedules/:id/publish",
      edit((service, id) => service.publish(id)),
    ],
    [
      "POST",
      "/schedules/:id/days",
      edit((service, id, body) => service.addDay(id, parseDate(body.date))),
    ],
    [
      "PUT",
      "/schedules/:id/days/:dayId",
      edit((service, id, body, ctx) =>
        service.updateDay(id, ctx.params.dayId, parseDate(body.date))
      ),
    ],
    [
      "DELETE",
      "/schedules/:id/days/:dayId",
      edit((service, id, _body, ctx) => service.removeDay(id, ctx.params.dayId)),
    ],
    [
      "POST",
      "/schedules/:id/events",
      edit((service, id, body) =>
        service.addEvent(id, parseIds(body.dayIds), parseEvent(body.data, true))
      ),
    ],
    [
      "PUT",
      "/schedules/:id/events/:eventId",
      edit((service, id, body, ctx) =>
        service.updateEvent(id, ctx.params.eventId, parseEvent(body.data), {
          onlyDayId: optionalId(body.onlyDayId),
          dayIds: body.dayIds === undefined ? undefined : parseIds(body.dayIds),
        })
      ),
    ],
    [
      "DELETE",
      "/schedules/:id/events/:eventId",
      edit((service, id, _body, ctx) =>
        service.removeEvent(id, ctx.params.eventId, optionalId(ctx.query.dayId))
      ),
    ],
    ["GET", "/speakers", read((service) => service.listSpeakers())],
    [
      "POST",
      "/speakers",
      write((service, _ctx, body) =>
        service.createSpeaker(
          parseString(body.name, "Имя"),
          parseText(body.credentials, "Регалии")
        )
      ),
    ],
  ];

  // Адреса внутри /admin уже закрыты в nginx по allowed-ips, отдельный location не нужен
  strapi.server.routes({
    type: "admin",
    prefix: "/admin/schedule-board",
    routes: routes.map(([method, path, handler]) => ({
      method: method as any,
      path,
      handler,
      info: { type: "admin" } as any,
      config: {
        policies: [
          "admin::isAuthenticatedAdmin",
          { name: "admin::hasPermissions", config: { actions: [PERMISSION] } },
        ],
      },
    })),
  });
};

/** Право в Settings → Roles → (роль) → Settings → Расписание. У Super Admin оно есть сразу */
export const registerScheduleBoardPermission = (strapi: Core.Strapi) =>
  strapi.service("admin::permission").actionProvider.registerMany([
    {
      section: "settings",
      category: "Расписание",
      displayName: "Редактировать и публиковать на доске",
      uid: "schedule-board.use",
    },
  ]);
