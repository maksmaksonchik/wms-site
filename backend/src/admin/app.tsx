import type { StrapiApp } from "@strapi/strapi/admin";
import { registerScheduleBoard } from "./schedule-board";

export default {
  config: {
    locales: [
      "en-GB",
      // "ru",
    ],
  },
  register(app: StrapiApp) {
    registerScheduleBoard(app);
  },
  bootstrap(app: StrapiApp) {
    console.log(app);
  },
};
