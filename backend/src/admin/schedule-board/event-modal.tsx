import * as React from "react";
import {
  Box,
  Button,
  Checkbox,
  Combobox,
  ComboboxOption,
  Field,
  Flex,
  Grid,
  Modal,
  Textarea,
  TextInput,
  Typography,
} from "@strapi/design-system";
import { useStrapiApp } from "@strapi/strapi/admin";
import type {
  BoardDay,
  BoardEvent,
  BoardImage,
  BoardSpeaker,
  EventInput,
} from "../../schedule-board/types";
import type { CardValues, SaveResult } from "./event-card";
import { isNight, parseTime } from "./utils";

type MediaLibraryProps = {
  allowedTypes?: string[];
  multiple?: boolean;
  onClose: () => void;
  onSelectAssets: (assets: BoardImage[]) => void;
};

type CreateSpeaker = (
  name: string,
  credentials: string
) => Promise<BoardSpeaker | null>;

type Props = {
  /** У нового события пустой documentId */
  event: BoardEvent;
  /** Что уже ввели на карточке */
  draft: CardValues;
  /** Меняем повторяющееся событие только в этом дне, в остальных оно остаётся прежним */
  onlyDayId?: string;
  days: BoardDay[];
  dayLabel: (day: BoardDay) => string;
  speakers: BoardSpeaker[];
  onCreateSpeaker: CreateSpeaker;
  /** null — не загрузилось */
  onUploadImage: (file: File) => Promise<BoardImage | null>;
  onSave: (data: EventInput, dayIds?: string[]) => Promise<SaveResult>;
  onRemove: () => void;
  onClose: () => void;
};

const imageSrc = (url: string) => {
  const { backendURL } = window.strapi as unknown as { backendURL: string };

  return url.startsWith("/") ? `${backendURL}${url}` : url;
};

const SpeakerField = ({
  value,
  onChange,
  speakers,
  onCreate,
}: {
  value: string;
  onChange: (value: string) => void;
  speakers: BoardSpeaker[];
  onCreate: CreateSpeaker;
}) => {
  const [isCreating, setIsCreating] = React.useState(false);
  const [isSaving, setIsSaving] = React.useState(false);
  const [name, setName] = React.useState("");
  const [credentials, setCredentials] = React.useState("");

  const create = async () => {
    setIsSaving(true);
    const speaker = await onCreate(name, credentials);
    setIsSaving(false);
    if (!speaker) return;

    onChange(speaker.documentId);
    setIsCreating(false);
    setName("");
    setCredentials("");
  };

  if (isCreating) {
    return (
      <Flex
        direction="column"
        alignItems="stretch"
        gap={3}
        padding={4}
        background="neutral100"
        hasRadius
      >
        <Field.Root required>
          <Field.Label>Имя нового спикера</Field.Label>
          <TextInput
            autoFocus
            value={name}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
              setName(e.target.value)
            }
          />
        </Field.Root>
        <Field.Root>
          <Field.Label>Регалии</Field.Label>
          <TextInput
            value={credentials}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
              setCredentials(e.target.value)
            }
          />
        </Field.Root>
        <Flex gap={2}>
          <Button size="S" disabled={!name.trim()} loading={isSaving} onClick={create}>
            Добавить спикера
          </Button>
          <Button size="S" variant="tertiary" onClick={() => setIsCreating(false)}>
            Отмена
          </Button>
        </Flex>
      </Flex>
    );
  }

  return (
    <Flex direction="column" alignItems="stretch" gap={2}>
      <Field.Root>
        <Field.Label>Спикер</Field.Label>
        <Combobox
          placeholder="Без спикера — начните вводить имя"
          // Ищем по любой части имени, а не только с начала строки
          autocomplete={{ type: "list", filter: "contains" }}
          noOptionsMessage={() => "Никого не нашлось"}
          value={value}
          onChange={(id?: string) => onChange(id ?? "")}
          onClear={() => onChange("")}
        >
          {speakers.map((s) => (
            <ComboboxOption key={s.documentId} value={s.documentId}>
              {s.name}
            </ComboboxOption>
          ))}
        </Combobox>
      </Field.Root>
      <Box>
        <Button size="S" variant="tertiary" onClick={() => setIsCreating(true)}>
          Новый спикер
        </Button>
      </Box>
    </Flex>
  );
};

/** Все поля события */
export const EventModal = ({
  event,
  draft,
  onlyDayId,
  days,
  dayLabel,
  speakers,
  onCreateSpeaker,
  onUploadImage,
  onSave,
  onRemove,
  onClose,
}: Props) => {
  const draftStart = parseTime(draft.start);
  const [values, setValues] = React.useState({
    ...draft,
    isAfterMidnight:
      draftStart && draftStart !== event.start
        ? isNight(draftStart)
        : event.isAfterMidnight,
    isLecture: event.isLecture,
    description: event.description ?? "",
    speaker: event.speaker?.documentId ?? "",
  });
  const [image, setImage] = React.useState(event.image);
  const initialDayIds = onlyDayId ? [onlyDayId] : event.dayIds;
  const [dayIds, setDayIds] = React.useState(initialDayIds);
  const [isPickingImage, setIsPickingImage] = React.useState(false);
  const [isSaving, setIsSaving] = React.useState(false);
  const [isUploading, setIsUploading] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const MediaLibrary = useStrapiApp(
    "ScheduleBoard",
    (state) => state.components["media-library"]
  ) as React.ComponentType<MediaLibraryProps> | undefined;

  const set = (patch: Partial<typeof values>) =>
    setValues((v) => ({ ...v, ...patch }));

  const start = parseTime(values.start);
  const end = parseTime(values.end);
  const title = values.title.trim();
  const isValid = Boolean(title && start && end && dayIds.length > 0);

  const data: EventInput = {};
  if (title !== event.title) data.title = title;
  if (start && start !== event.start) data.start = start;
  if (end && end !== event.end) data.end = end;
  if (values.isAfterMidnight !== event.isAfterMidnight) {
    data.isAfterMidnight = values.isAfterMidnight;
  }
  if (values.isLecture !== event.isLecture) data.isLecture = values.isLecture;
  if (values.description !== (event.description ?? "")) {
    data.description = values.description || null;
  }
  if (values.speaker !== (event.speaker?.documentId ?? "")) {
    data.speaker = values.speaker || null;
  }
  if (image?.id !== event.image?.id) data.image = image?.id ?? null;

  const daysChanged = [...dayIds].sort().join() !== [...initialDayIds].sort().join();
  const isDirty = daysChanged || Object.keys(data).length > 0;

  const save = async () => {
    if (!isDirty) return onClose();

    setIsSaving(true);
    const result = await onSave(data, daysChanged ? dayIds : undefined);
    setIsSaving(false);
    if (result === "saved") onClose();
  };

  const upload = async (file?: File) => {
    if (!file) return;

    setIsUploading(true);
    const uploaded = await onUploadImage(file);
    setIsUploading(false);
    if (uploaded) setImage(uploaded);
  };

  // Окно медиатеки открывается вместо формы: два модальных окна сразу делят фокус
  if (isPickingImage && MediaLibrary) {
    return (
      <MediaLibrary
        allowedTypes={["images"]}
        multiple={false}
        onClose={() => setIsPickingImage(false)}
        onSelectAssets={([asset]) => {
          if (asset) setImage({ id: asset.id, url: asset.url, name: asset.name });
          setIsPickingImage(false);
        }}
      />
    );
  }

  return (
    <Modal.Root open onOpenChange={(open: boolean) => !open && onClose()}>
      <Modal.Content
        // Случайный клик мимо окна не должен терять введённое
        onInteractOutside={(e) => isDirty && e.preventDefault()}
      >
        <Modal.Header closeLabel="Закрыть">
          <Modal.Title>
            {!event.documentId
              ? "Новое событие"
              : onlyDayId
                ? `Событие, только ${dayLabel(days.find((d) => d.documentId === onlyDayId)!)}`
                : "Событие"}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Flex direction="column" alignItems="stretch" gap={4}>
            <Field.Root required error={title ? undefined : "Обязательное поле"}>
              <Field.Label>Название</Field.Label>
              <TextInput
                value={values.title}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                  set({ title: e.target.value })
                }
              />
              <Field.Error />
            </Field.Root>

            <Grid.Root gap={4}>
              <Grid.Item col={6} direction="column" alignItems="stretch">
                <Field.Root required error={start ? undefined : "Формат ЧЧ:ММ"}>
                  <Field.Label>Начало</Field.Label>
                  <TextInput
                    value={values.start}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                      const time = parseTime(e.target.value);
                      set({
                        start: e.target.value,
                        ...(time && { isAfterMidnight: isNight(time) }),
                      });
                    }}
                  />
                  <Field.Error />
                </Field.Root>
              </Grid.Item>
              <Grid.Item col={6} direction="column" alignItems="stretch">
                <Field.Root required error={end ? undefined : "Формат ЧЧ:ММ"}>
                  <Field.Label>Конец</Field.Label>
                  <TextInput
                    value={values.end}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                      set({ end: e.target.value })
                    }
                  />
                  <Field.Error />
                </Field.Root>
              </Grid.Item>
            </Grid.Root>

            <Flex gap={6} wrap="wrap">
              <Checkbox
                checked={values.isAfterMidnight}
                onCheckedChange={(checked: boolean | "indeterminate") =>
                  set({ isAfterMidnight: checked === true })
                }
              >
                После полуночи (в конце дня)
              </Checkbox>
              <Checkbox
                checked={values.isLecture}
                onCheckedChange={(checked: boolean | "indeterminate") =>
                  set({ isLecture: checked === true })
                }
              >
                Лекция
              </Checkbox>
            </Flex>

            <SpeakerField
              value={values.speaker}
              onChange={(speaker) => set({ speaker })}
              speakers={speakers}
              onCreate={onCreateSpeaker}
            />

            <Field.Root hint="Можно использовать markdown">
              <Field.Label>Описание</Field.Label>
              <Textarea
                value={values.description}
                onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) =>
                  set({ description: e.target.value })
                }
              />
              <Field.Hint />
            </Field.Root>

            <Flex direction="column" alignItems="flex-start" gap={2}>
              <Typography variant="pi" fontWeight="bold">
                Картинка
              </Typography>
              {image && (
                <Box
                  tag="img"
                  src={imageSrc(image.url)}
                  alt={image.name}
                  maxHeight="160px"
                  maxWidth="100%"
                />
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                aria-label="Файл картинки"
                hidden
                onChange={(e) => {
                  upload(e.target.files?.[0]);
                  // Чтобы тот же файл можно было выбрать ещё раз
                  e.target.value = "";
                }}
              />
              <Flex gap={2}>
                <Button
                  variant="secondary"
                  size="S"
                  loading={isUploading}
                  onClick={() => fileInputRef.current?.click()}
                >
                  Загрузить с компьютера
                </Button>
                <Button
                  variant="tertiary"
                  size="S"
                  disabled={!MediaLibrary || isUploading}
                  onClick={() => setIsPickingImage(true)}
                >
                  Выбрать из медиатеки
                </Button>
                {image && (
                  <Button
                    variant="tertiary"
                    size="S"
                    disabled={isUploading}
                    onClick={() => setImage(null)}
                  >
                    Убрать
                  </Button>
                )}
              </Flex>
            </Flex>

            <Flex direction="column" alignItems="flex-start" gap={2}>
              <Typography variant="pi" fontWeight="bold">
                Дни
              </Typography>
              <Flex gap={4} wrap="wrap">
                {days.map((day) => (
                  <Checkbox
                    key={day.documentId}
                    checked={dayIds.includes(day.documentId)}
                    // Там стоит исходное событие, копия рядом с ним была бы дубликатом
                    disabled={Boolean(
                      onlyDayId &&
                        day.documentId !== onlyDayId &&
                        event.dayIds.includes(day.documentId)
                    )}
                    onCheckedChange={(checked: boolean | "indeterminate") =>
                      setDayIds((ids) =>
                        checked === true
                          ? [...ids, day.documentId]
                          : ids.filter((id) => id !== day.documentId)
                      )
                    }
                  >
                    {dayLabel(day)}
                  </Checkbox>
                ))}
              </Flex>
              {dayIds.length === 0 && (
                <Typography variant="pi" textColor="danger600">
                  Выберите хотя бы один день
                </Typography>
              )}
            </Flex>
          </Flex>
        </Modal.Body>
        <Modal.Footer>
          {event.documentId ? (
            <Button variant="danger-light" onClick={onRemove}>
              Удалить
            </Button>
          ) : (
            <Button variant="tertiary" onClick={onClose}>
              Отмена
            </Button>
          )}
          <Button
            onClick={save}
            disabled={!isValid || isUploading}
            loading={isSaving}
          >
            Сохранить
          </Button>
        </Modal.Footer>
      </Modal.Content>
    </Modal.Root>
  );
};
