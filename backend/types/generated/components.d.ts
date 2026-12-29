import type { Schema, Struct } from '@strapi/strapi';

export interface BlocksAccordion extends Struct.ComponentSchema {
  collectionName: 'components_blocks_accordions';
  info: {
    displayName: 'Accordion';
  };
  attributes: {
    items: Schema.Attribute.Component<'shared.accordion-item', true> &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMax<
        {
          min: 1;
        },
        number
      >;
  };
}

export interface BlocksCallToAction extends Struct.ComponentSchema {
  collectionName: 'components_blocks_call_to_actions';
  info: {
    displayName: 'Call To Action';
  };
  attributes: {
    button: Schema.Attribute.Component<'shared.link', false> &
      Schema.Attribute.Required;
    description: Schema.Attribute.String;
    title: Schema.Attribute.String & Schema.Attribute.Required;
  };
}

export interface BlocksImage extends Struct.ComponentSchema {
  collectionName: 'components_blocks_images';
  info: {
    displayName: 'Image';
  };
  attributes: {
    alt: Schema.Attribute.String & Schema.Attribute.Required;
    src: Schema.Attribute.Media<'images'> & Schema.Attribute.Required;
  };
}

export interface BlocksImageWithAccordion extends Struct.ComponentSchema {
  collectionName: 'components_blocks_image_with_accordions';
  info: {
    displayName: 'Image With Accordion';
  };
  attributes: {
    accordion: Schema.Attribute.Component<'blocks.accordion', false> &
      Schema.Attribute.Required;
    image: Schema.Attribute.Component<'blocks.image', false> &
      Schema.Attribute.Required;
    isReversed: Schema.Attribute.Boolean &
      Schema.Attribute.Required &
      Schema.Attribute.DefaultTo<false>;
  };
}

export interface BlocksInfo extends Struct.ComponentSchema {
  collectionName: 'components_blocks_infos';
  info: {
    displayName: 'Info';
  };
  attributes: {
    description: Schema.Attribute.RichText;
    title: Schema.Attribute.String & Schema.Attribute.Required;
    type: Schema.Attribute.Enumeration<['note']> &
      Schema.Attribute.Required &
      Schema.Attribute.DefaultTo<'note'>;
  };
}

export interface BlocksLinkCard extends Struct.ComponentSchema {
  collectionName: 'components_blocks_link_cards';
  info: {
    displayName: 'Link Card';
  };
  attributes: {
    href: Schema.Attribute.String & Schema.Attribute.Required;
    subtitle: Schema.Attribute.String;
    title: Schema.Attribute.String & Schema.Attribute.Required;
  };
}

export interface BlocksLinkCardGrid extends Struct.ComponentSchema {
  collectionName: 'components_blocks_link_card_grids';
  info: {
    displayName: 'Link Card Grid';
  };
  attributes: {
    cards: Schema.Attribute.Component<'blocks.link-card', true> &
      Schema.Attribute.Required &
      Schema.Attribute.SetMinMax<
        {
          min: 2;
        },
        number
      >;
  };
}

export interface BlocksMarkdown extends Struct.ComponentSchema {
  collectionName: 'components_blocks_markdowns';
  info: {
    displayName: 'Markdown';
  };
  attributes: {
    text: Schema.Attribute.RichText & Schema.Attribute.Required;
  };
}

export interface BlocksSchedule extends Struct.ComponentSchema {
  collectionName: 'components_blocks_schedules';
  info: {
    displayName: 'Schedule';
  };
  attributes: {
    schedule: Schema.Attribute.Relation<'oneToOne', 'api::schedule.schedule'>;
  };
}

export interface BlocksSchoolIsGallery extends Struct.ComponentSchema {
  collectionName: 'components_blocks_school_is_galleries';
  info: {
    displayName: 'School Is Gallery';
  };
  attributes: {
    view: Schema.Attribute.Enumeration<['carousel']> &
      Schema.Attribute.Required &
      Schema.Attribute.DefaultTo<'carousel'>;
  };
}

export interface BlocksSponsorsGallery extends Struct.ComponentSchema {
  collectionName: 'components_blocks_sponsors_galleries';
  info: {
    displayName: 'Sponsors Gallery';
  };
  attributes: {
    bronzeHeading: Schema.Attribute.String & Schema.Attribute.Required;
    generalHeading: Schema.Attribute.String & Schema.Attribute.Required;
    goldHeading: Schema.Attribute.String & Schema.Attribute.Required;
    personalHeading: Schema.Attribute.String & Schema.Attribute.Required;
    school: Schema.Attribute.Relation<'oneToOne', 'api::school.school'>;
    silverHeading: Schema.Attribute.String & Schema.Attribute.Required;
  };
}

export interface LayoutFooter extends Struct.ComponentSchema {
  collectionName: 'components_layout_footers';
  info: {
    displayName: 'Footer';
  };
  attributes: {
    copyright: Schema.Attribute.String & Schema.Attribute.Required;
    link: Schema.Attribute.Component<'shared.link', false>;
  };
}

export interface LayoutHeader extends Struct.ComponentSchema {
  collectionName: 'components_layout_headers';
  info: {
    displayName: 'Header';
  };
  attributes: {
    navLinks: Schema.Attribute.Component<'shared.link', true>;
  };
}

export interface LayoutHero extends Struct.ComponentSchema {
  collectionName: 'components_layout_heroes';
  info: {
    displayName: 'Hero';
  };
  attributes: {
    background: Schema.Attribute.Media<'images'> & Schema.Attribute.Required;
    badge: Schema.Attribute.String & Schema.Attribute.Required;
    dates: Schema.Attribute.String;
    heading: Schema.Attribute.String & Schema.Attribute.Required;
    location: Schema.Attribute.Component<'shared.link', false>;
  };
}

export interface SharedAccordionItem extends Struct.ComponentSchema {
  collectionName: 'components_shared_accordion_items';
  info: {
    displayName: 'Accordion Item';
  };
  attributes: {
    content: Schema.Attribute.RichText & Schema.Attribute.Required;
    trigger: Schema.Attribute.String & Schema.Attribute.Required;
  };
}

export interface SharedLink extends Struct.ComponentSchema {
  collectionName: 'components_shared_links';
  info: {
    displayName: 'Link';
  };
  attributes: {
    href: Schema.Attribute.String & Schema.Attribute.Required;
    label: Schema.Attribute.String & Schema.Attribute.Required;
  };
}

export interface SharedSponsorLevel extends Struct.ComponentSchema {
  collectionName: 'components_shared_sponsor_levels';
  info: {
    description: '\u0423\u0440\u043E\u0432\u0435\u043D\u044C \u0441\u043F\u043E\u043D\u0441\u043E\u0440\u0430 \u0432 \u043A\u043E\u043D\u043A\u0440\u0435\u0442\u043D\u043E\u0439 \u0448\u043A\u043E\u043B\u0435';
    displayName: 'Sponsor Level';
  };
  attributes: {
    level: Schema.Attribute.Enumeration<
      ['general', 'gold', 'silver', 'bronze']
    > &
      Schema.Attribute.Required;
    school: Schema.Attribute.Relation<'oneToOne', 'api::school.school'>;
  };
}

export interface SharedThemedImage extends Struct.ComponentSchema {
  collectionName: 'components_shared_themed_images';
  info: {
    displayName: 'Themed Image';
  };
  attributes: {
    darkTheme: Schema.Attribute.Media<'images'> & Schema.Attribute.Required;
    lightTheme: Schema.Attribute.Media<'images'> & Schema.Attribute.Required;
  };
}

declare module '@strapi/strapi' {
  export module Public {
    export interface ComponentSchemas {
      'blocks.accordion': BlocksAccordion;
      'blocks.call-to-action': BlocksCallToAction;
      'blocks.image': BlocksImage;
      'blocks.image-with-accordion': BlocksImageWithAccordion;
      'blocks.info': BlocksInfo;
      'blocks.link-card': BlocksLinkCard;
      'blocks.link-card-grid': BlocksLinkCardGrid;
      'blocks.markdown': BlocksMarkdown;
      'blocks.schedule': BlocksSchedule;
      'blocks.school-is-gallery': BlocksSchoolIsGallery;
      'blocks.sponsors-gallery': BlocksSponsorsGallery;
      'layout.footer': LayoutFooter;
      'layout.header': LayoutHeader;
      'layout.hero': LayoutHero;
      'shared.accordion-item': SharedAccordionItem;
      'shared.link': SharedLink;
      'shared.sponsor-level': SharedSponsorLevel;
      'shared.themed-image': SharedThemedImage;
    }
  }
}
