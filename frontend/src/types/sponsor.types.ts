import { ThemedImage } from "./shared.types";
import { StrapiImage } from "./shared.types";

export type SponsorLevel = "bronze" | "silver" | "gold" | "general";

export type CompanySponsor = {
  type: "company";

  /** Название компании */
  name: string;

  /** Уровень спонсора по умолчанию */
  level: SponsorLevel;

  /** Уровни в отдельных школах, если отличаются от уровня по умолчанию */
  levelsBySchool?:
    | {
        level: SponsorLevel;
        school?: { documentId: string } | null;
      }[]
    | null;

  /** Ссылка на страницу компании */
  url?: string | null;

  /** Логотипы компании */
  logo: ThemedImage;
};

export type PersonSponsor = {
  type: "person";

  /** Имя донора */
  name: string;

  /** Аватар */
  avatar?: StrapiImage | null;
};

export type Sponsor = CompanySponsor | PersonSponsor;

export type SponsorsData = {
  general: CompanySponsor[];
  gold: CompanySponsor[];
  silver: CompanySponsor[];
  bronze: CompanySponsor[];
  personal: PersonSponsor[];
};
