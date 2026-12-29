import * as React from "react";
import { Box, Flex, IconButton, Typography } from "@strapi/design-system";
import { Drag, Pencil, Trash } from "@strapi/icons";
import { styled } from "styled-components";
import type {
  BoardEvent,
  BoardSpeaker,
  EventInput,
} from "../../schedule-board/types";
import { isNight, parseTime } from "./utils";

/** saved — записано, cancelled — вернуть как было, failed — оставить введённое */
export type SaveResult = "saved" | "cancelled" | "failed";

type Values = { start: string; end: string; title: string; speaker: string };

type Props = {
  /** Без события карточка создаёт новое */
  event?: BoardEvent;
  defaults?: Pick<Values, "start" | "end">;
  speakers: BoardSpeaker[];
  onSave: (data: EventInput) => Promise<SaveResult>;
  /** Новая карточка больше не нужна */
  onDiscard?: () => void;
  onInvalidTime: () => void;
  onOpen?: () => void;
  onRemove?: () => void;
  onDragStart?: () => void;
  onDragEnd?: () => void;
};

const Card = styled(Box)`
  border: 1px solid ${({ theme }) => theme.colors.neutral200};
  border-radius: ${({ theme }) => theme.borderRadius};
  background: ${({ theme }) => theme.colors.neutral0};
  padding: 8px;

  &:hover,
  &:focus-within {
    border-color: ${({ theme }) => theme.colors.primary500};
  }

  .on-hover {
    opacity: 0;
  }
  &:hover .on-hover,
  &:focus-within .on-hover {
    opacity: 1;
  }
  @media (hover: none) {
    .on-hover {
      opacity: 1;
    }
  }
`;

/** Поля выглядят как обычный текст, пока на них не наведёшь */
const field = `
  font: inherit;
  color: inherit;
  background: transparent;
  border: none;
  border-radius: 4px;
  padding: 2px 4px;
  min-width: 0;
`;

const Input = styled.input`
  ${field}
  width: 48px;
  font-size: 1.3rem;
  color: ${({ theme }) => theme.colors.neutral600};
  &:hover,
  &:focus {
    background: ${({ theme }) => theme.colors.neutral100};
  }
`;

const Title = styled.textarea`
  ${field}
  display: block;
  width: 100%;
  resize: none;
  overflow: hidden;
  font-size: 1.4rem;
  font-weight: 600;
  line-height: 1.35;
  color: ${({ theme }) => theme.colors.neutral800};
  &:hover,
  &:focus {
    background: ${({ theme }) => theme.colors.neutral100};
  }
`;

const Select = styled.select`
  ${field}
  width: 100%;
  font-size: 1.2rem;
  margin-left: -4px;
  text-overflow: ellipsis;
  color: ${({ theme }) => theme.colors.neutral600};
  &:hover,
  &:focus {
    background: ${({ theme }) => theme.colors.neutral100};
  }
  option {
    color: ${({ theme }) => theme.colors.neutral800};
    background: ${({ theme }) => theme.colors.neutral0};
  }
`;

const Handle = styled.span`
  cursor: grab;
  line-height: 0;
  svg {
    width: 12px;
    fill: ${({ theme }) => theme.colors.neutral500};
  }
`;

const Mark = ({ title, children }: { title: string; children: string }) => (
  <Typography variant="pi" textColor="neutral600" title={title}>
    {children}
  </Typography>
);

export const EventCard = ({
  event,
  defaults,
  speakers,
  onSave,
  onDiscard,
  onInvalidTime,
  onOpen,
  onRemove,
  onDragStart,
  onDragEnd,
}: Props) => {
  const initial: Values = {
    start: event?.start ?? defaults?.start ?? "",
    end: event?.end ?? defaults?.end ?? "",
    title: event?.title ?? "",
    speaker: event?.speaker?.documentId ?? "",
  };
  const [values, setValues] = React.useState(initial);
  const cardRef = React.useRef<HTMLDivElement>(null);
  const titleRef = React.useRef<HTMLTextAreaElement>(null);
  const isSaving = React.useRef(false);

  const initialKey = JSON.stringify(initial);
  React.useEffect(() => setValues(JSON.parse(initialKey)), [initialKey]);

  // Высота названия — по содержимому
  React.useLayoutEffect(() => {
    const element = titleRef.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${element.scrollHeight}px`;
  }, [values.title]);

  React.useEffect(() => {
    if (!event) titleRef.current?.focus();
  }, [event]);

  const set = (patch: Partial<Values>) => setValues((v) => ({ ...v, ...patch }));

  const reset = () => (event ? setValues(initial) : onDiscard?.());

  /** Сохраняем, когда фокус ушёл с карточки целиком, чтобы не писать по одному полю */
  const commit = async () => {
    if (isSaving.current) return;

    const title = values.title.trim();
    if (!title) return reset();

    const start = parseTime(values.start);
    const end = parseTime(values.end);
    if (!start || !end) {
      onInvalidTime();
      set({ start: start ?? initial.start, end: end ?? initial.end });
      return;
    }

    const data: EventInput = {};
    if (title !== initial.title) data.title = title;
    if (!event || start !== initial.start) {
      data.start = start;
      data.isAfterMidnight = isNight(start);
    }
    if (!event || end !== initial.end) data.end = end;
    if (values.speaker !== initial.speaker) data.speaker = values.speaker || null;

    set({ title, start, end });
    if (Object.keys(data).length === 0) return;

    isSaving.current = true;
    const result = await onSave(data);
    isSaving.current = false;
    if (result === "cancelled") reset();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).tagName === "BUTTON") return;

    if (e.key === "Enter" && !e.nativeEvent.isComposing) {
      e.preventDefault();
      // Уход фокуса сам вызовет commit
      (e.target as HTMLElement).blur();
    }

    if (e.key === "Escape") {
      reset();
    }
  };

  return (
    <Card
      ref={cardRef}
      data-testid={event ? "event-card" : "new-event-card"}
      onKeyDown={onKeyDown}
      onBlur={(e: React.FocusEvent<HTMLElement>) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) commit();
      }}
    >
      <Flex justifyContent="space-between" gap={1}>
        <Flex gap={0}>
          <Input
            aria-label="Начало"
            value={values.start}
            onChange={(e) => set({ start: e.target.value })}
            onFocus={(e) => e.target.select()}
          />
          <Typography textColor="neutral500">–</Typography>
          <Input
            aria-label="Конец"
            value={values.end}
            onChange={(e) => set({ end: e.target.value })}
            onFocus={(e) => e.target.select()}
          />
        </Flex>

        {event && (
          <Flex gap={1} className="on-hover">
            <IconButton size="XS" variant="ghost" label="Все поля" onClick={onOpen}>
              <Pencil />
            </IconButton>
            <IconButton size="XS" variant="ghost" label="Удалить" onClick={onRemove}>
              <Trash />
            </IconButton>
            <Handle
              draggable
              title="Перетащить в другой день"
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", values.title);
                if (cardRef.current) {
                  e.dataTransfer.setDragImage(cardRef.current, 20, 20);
                }
                onDragStart?.();
              }}
              onDragEnd={onDragEnd}
            >
              <Drag />
            </Handle>
          </Flex>
        )}
      </Flex>

      <Title
        ref={titleRef}
        rows={1}
        aria-label="Название"
        placeholder="Название события"
        value={values.title}
        onChange={(e) => set({ title: e.target.value.replace(/\n/g, " ") })}
      />

      <Select
        aria-label="Спикер"
        className={values.speaker ? undefined : "on-hover"}
        value={values.speaker}
        onChange={(e) => set({ speaker: e.target.value })}
      >
        <option value="">Без спикера</option>
        {speakers.map((s) => (
          <option key={s.documentId} value={s.documentId}>
            {s.name}
          </option>
        ))}
      </Select>

      {event && (
        <Flex gap={2} paddingLeft={1} wrap="wrap">
          {event.dayIds.length > 1 && (
            <Mark title="Одно событие на несколько дней">
              {`↻ ×${event.dayIds.length}`}
            </Mark>
          )}
          {event.isAfterMidnight && (
            <Mark title="После полуночи, в конце дня">🌙</Mark>
          )}
          {event.isLecture && <Mark title="Лекция">лекция</Mark>}
          {event.description && <Mark title="Есть описание">описание</Mark>}
          {event.image && <Mark title="Есть картинка">картинка</Mark>}
        </Flex>
      )}
    </Card>
  );
};
