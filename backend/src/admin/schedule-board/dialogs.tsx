import * as React from "react";
import {
  Button,
  Dialog,
  Field,
  Flex,
  Modal,
  NumberInput,
  Radio,
  SingleSelect,
  SingleSelectOption,
  TextInput,
  Typography,
} from "@strapi/design-system";
import type {
  Board,
  FillMode,
  ScheduleListItem,
} from "../../schedule-board/types";
import { pluralDays } from "./utils";

export type Choice = { label: string; value: string; danger?: boolean };

export type Question = {
  title: string;
  text?: string;
  choices: Choice[];
  /** null — отмена */
  resolve: (value: string | null) => void;
};

/** Вопрос с одним или двумя вариантами ответа */
export const QuestionDialog = ({ question }: { question: Question }) => (
  <Dialog.Root
    open
    onOpenChange={(open: boolean) => !open && question.resolve(null)}
  >
    <Dialog.Content>
      <Dialog.Header>{question.title}</Dialog.Header>
      <Dialog.Body>
        <Flex direction="column" alignItems="stretch" gap={4} width="100%">
          {question.text && (
            <Typography textAlign="center">{question.text}</Typography>
          )}
          {question.choices.map(({ value, label, danger }, i) => (
            <Button
              key={value}
              fullWidth
              variant={danger ? "danger-light" : i === 0 ? "default" : "secondary"}
              onClick={() => question.resolve(value)}
            >
              {label}
            </Button>
          ))}
          <Button
            fullWidth
            variant="tertiary"
            onClick={() => question.resolve(null)}
          >
            Отмена
          </Button>
        </Flex>
      </Dialog.Body>
    </Dialog.Content>
  </Dialog.Root>
);

const FormModal = ({
  title,
  submitLabel,
  isValid,
  onSubmit,
  onClose,
  children,
}: {
  title: string;
  submitLabel: string;
  isValid: boolean;
  /** true — закрыть окно */
  onSubmit: () => Promise<boolean>;
  onClose: () => void;
  children: React.ReactNode;
}) => {
  const [isSaving, setIsSaving] = React.useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValid || isSaving) return;

    setIsSaving(true);
    const isDone = await onSubmit();
    setIsSaving(false);
    if (isDone) onClose();
  };

  return (
    <Modal.Root open onOpenChange={(open: boolean) => !open && onClose()}>
      <Modal.Content>
        <form onSubmit={submit}>
          <Modal.Header closeLabel="Закрыть">
            <Modal.Title>{title}</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <Flex direction="column" alignItems="stretch" gap={4}>
              {children}
            </Flex>
          </Modal.Body>
          <Modal.Footer>
            <Button variant="tertiary" onClick={onClose}>
              Отмена
            </Button>
            <Button type="submit" disabled={!isValid} loading={isSaving}>
              {submitLabel}
            </Button>
          </Modal.Footer>
        </form>
      </Modal.Content>
    </Modal.Root>
  );
};

const SourceOptions = (schedules: ScheduleListItem[]) =>
  schedules.map((s) => (
    <SingleSelectOption key={s.documentId} value={s.documentId}>
      {`${s.title} (${pluralDays(s.daysCount)})`}
    </SingleSelectOption>
  ));

const DateField = ({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) => (
  <Field.Root required>
    <Field.Label>Дата первого дня</Field.Label>
    <TextInput
      type="date"
      value={value}
      onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
        onChange(e.target.value)
      }
    />
  </Field.Root>
);

const EMPTY = "empty";

export const CreateScheduleModal = ({
  schedules,
  onSubmit,
  onClose,
}: {
  schedules: ScheduleListItem[];
  onSubmit: (body: {
    title: string;
    startDate: string;
    daysCount: number;
    sourceId?: string;
  }) => Promise<boolean>;
  onClose: () => void;
}) => {
  const template = schedules.find((s) => s.isTemplate);
  const [title, setTitle] = React.useState("");
  const [startDate, setStartDate] = React.useState("");
  const [source, setSource] = React.useState(template?.documentId ?? EMPTY);
  const [daysCount, setDaysCount] = React.useState<number | undefined>(
    template?.daysCount || 9
  );

  return (
    <FormModal
      title="Новое расписание"
      submitLabel="Создать"
      isValid={Boolean(title.trim() && startDate && daysCount)}
      onClose={onClose}
      onSubmit={() =>
        onSubmit({
          title,
          startDate,
          daysCount: daysCount!,
          sourceId: source === EMPTY ? undefined : source,
        })
      }
    >
      <Field.Root required>
        <Field.Label>Название</Field.Label>
        <TextInput
          placeholder="ЗМШ-62"
          value={title}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
            setTitle(e.target.value)
          }
        />
      </Field.Root>
      <DateField value={startDate} onChange={setStartDate} />
      <Field.Root>
        <Field.Label>Заполнить из</Field.Label>
        <SingleSelect
          value={source}
          onChange={(value) => {
            setSource(String(value));
            const item = schedules.find((s) => s.documentId === value);
            if (item?.daysCount) setDaysCount(item.daysCount);
          }}
        >
          <SingleSelectOption value={EMPTY}>Не заполнять</SingleSelectOption>
          {SourceOptions(schedules)}
        </SingleSelect>
      </Field.Root>
      <Field.Root required>
        <Field.Label>Количество дней</Field.Label>
        <NumberInput
          value={daysCount}
          onValueChange={(value: number | undefined) => setDaysCount(value)}
        />
      </Field.Root>
    </FormModal>
  );
};

export const FillModal = ({
  board,
  schedules,
  onSubmit,
  onClose,
}: {
  board: Board;
  schedules: ScheduleListItem[];
  onSubmit: (body: {
    sourceId: string;
    mode: FillMode;
    startDate?: string;
  }) => Promise<boolean>;
  onClose: () => void;
}) => {
  const sources = schedules.filter((s) => s.documentId !== board.documentId);
  const [source, setSource] = React.useState(
    (sources.find((s) => s.isTemplate) ?? sources[0])?.documentId ?? ""
  );
  const [mode, setMode] = React.useState<FillMode>("append");
  const [startDate, setStartDate] = React.useState("");

  const hasDays = board.days.length > 0;
  const hasEvents = board.days.some((d) => d.events.length > 0);

  return (
    <FormModal
      title={`Заполнить «${board.title}»`}
      submitLabel="Заполнить"
      isValid={Boolean(source && (hasDays || startDate))}
      onClose={onClose}
      onSubmit={() =>
        onSubmit({ sourceId: source, mode, startDate: startDate || undefined })
      }
    >
      <Field.Root required>
        <Field.Label>Откуда</Field.Label>
        <SingleSelect
          value={source}
          onChange={(value) => setSource(String(value))}
        >
          {SourceOptions(sources)}
        </SingleSelect>
      </Field.Root>
      {!hasDays && <DateField value={startDate} onChange={setStartDate} />}
      {hasEvents && (
        <Radio.Group
          aria-label="Что делать с событиями, которые уже есть"
          value={mode}
          onValueChange={(value: string) => setMode(value as FillMode)}
        >
          <Radio.Item value="append">Добавить к тому, что уже есть</Radio.Item>
          <Radio.Item value="replace">
            Заменить: убрать все нынешние события
          </Radio.Item>
        </Radio.Group>
      )}
      <Typography variant="pi" textColor="neutral600">
        События копируются по порядку дней: первый в первый, второй во второй.
        Недостающие дни добавятся в конец. Копии не связаны с источником.
      </Typography>
    </FormModal>
  );
};
