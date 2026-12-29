import type { StrapiApp } from "@strapi/strapi/admin";
import { Calendar } from "@strapi/icons";
import { PERMISSIONS } from "./utils";

/** Пункт меню и страница доски. Серверная часть — в src/schedule-board */
export const registerScheduleBoard = (app: StrapiApp) => {
  app.addMenuLink({
    to: "schedule-board",
    icon: Calendar,
    intlLabel: {
      id: "schedule-board.menu",
      defaultMessage: "Доска расписания",
    },
    permissions: PERMISSIONS,
    position: 2,
    Component: () => import("./page"),
  });
};
