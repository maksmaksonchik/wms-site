export type SponsorsGallery = {
  __component: "blocks.sponsors-gallery";
  id: number;

  /** Школа, спонсоров которой показывать. Не выбрана — показываются все */
  school?: {
    id: number;
    documentId: string;
  } | null;

  generalHeading: string;
  goldHeading: string;
  silverHeading: string;
  bronzeHeading: string;
  personalHeading: string;
};
