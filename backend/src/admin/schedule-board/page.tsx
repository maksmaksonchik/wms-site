import * as React from "react";
import {
  Box,
  Button,
  EmptyStateLayout,
  Flex,
  IconButton,
  SingleSelect,
  SingleSelectOption,
  Typography,
} from "@strapi/design-system";
import { Plus, Trash } from "@strapi/icons";
import {
  Layouts,
  Page,
  useAPIErrorHandler,
  useFetchClient,
  useNotification,
} from "@strapi/strapi/admin";
import { useSearchParams } from "react-router-dom";
import { styled } from "styled-components";
import type {
  Board,
  BoardDay,
  BoardEvent,
  BoardImage,
  BoardSpeaker,
  EventInput,
  ScheduleListItem,
} from "../../schedule-board/types";
import {
  type Choice,
  CreateScheduleModal,
  FillModal,
  type Question,
  QuestionDialog,
} from "./dialogs";
import { type CardValues, EventCard, type SaveResult } from "./event-card";
import { EventModal } from "./event-modal";
import { addHour, formatDate, nextDate, PERMISSIONS } from "./utils";

const API = "/admin/schedule-board";
/** Папка в корне медиатеки, куда загружаются картинки событий */
const IMAGES_FOLDER = "lectures";

const Columns = styled(Flex)`
  overflow-x: auto;
  align-items: flex-start;
  padding-bottom: 16px;
`;

const Column = styled(Box)<{ $isTarget: boolean }>`
  flex: 0 0 264px;
  border-radius: ${({ theme }) => theme.borderRadius};
  background: ${({ theme }) => theme.colors.neutral150};
  outline: 2px solid
    ${({ theme, $isTarget }) =>
      $isTarget ? theme.colors.primary500 : "transparent"};
  padding: 8px;
`;

const DateInput = styled.input`
  font: inherit;
  font-size: 1.2rem;
  color: ${({ theme }) => theme.colors.neutral600};
  color-scheme: ${({ theme }) =>
    theme.colors.neutral0 === "#ffffff" ? "light" : "dark"};
  background: transparent;
  border: none;
  width: 110px;
`;

type Dragged = { event: BoardEvent; dayId: string };

type Scope = "all" | "day";

type Opened = Dragged & {
  draft: CardValues;
  /** Где менять событие, если об этом уже спросили */
  scope?: Scope;
};

/** Пустое событие для формы: всё введённое в ней считается изменением */
const blankEvent = (dayId: string): BoardEvent => ({
  documentId: "",
  title: "",
  start: "",
  end: "",
  isAfterMidnight: false,
  isLecture: false,
  description: null,
  speaker: null,
  image: null,
  dayIds: [dayId],
  sharedWith: [],
});

const ScheduleBoard = () => {
  const { get, post, put, del } = useFetchClient();
  const { toggleNotification } = useNotification();
  const { formatAPIError } = useAPIErrorHandler();
  const [searchParams, setSearchParams] = useSearchParams();

  const [schedules, setSchedules] = React.useState<ScheduleListItem[]>();
  const [speakers, setSpeakers] = React.useState<BoardSpeaker[]>([]);
  const [board, setBoard] = React.useState<Board>();
  const [hasFailed, setHasFailed] = React.useState(false);
  const [pending, setPending] = React.useState(0);

  const [question, setQuestion] = React.useState<Question>();
  const [modal, setModal] = React.useState<"create" | "fill">();
  const [opened, setOpened] = React.useState<Opened>();
  const [newEventDayId, setNewEventDayId] = React.useState<string>();
  const [dragged, setDragged] = React.useState<Dragged>();
  const [dropDayId, setDropDayId] = React.useState<string>();

  const selectedId =
    schedules?.find((s) => s.documentId === searchParams.get("schedule"))
      ?.documentId ??
    schedules?.find((s) => !s.isTemplate)?.documentId ??
    schedules?.[0]?.documentId;
  const selectedRef = React.useRef(selectedId);
  selectedRef.current = selectedId;

  const select = (id: string) => setSearchParams({ schedule: id });

  const showError = (error: unknown) =>
    toggleNotification({
      type: "danger",
      message: formatAPIError(error as Parameters<typeof formatAPIError>[0]),
    });

  const loadSchedules = async () => {
    const { data } = await get<ScheduleListItem[]>(`${API}/schedules`);
    setSchedules(data);
  };

  React.useEffect(() => {
    Promise.all([
      loadSchedules(),
      get<BoardSpeaker[]>(`${API}/speakers`).then(({ data }) => setSpeakers(data)),
    ]).catch(() => setHasFailed(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    if (!selectedId) return;

    let isStale = false;
    setNewEventDayId(undefined);
    get<Board>(`${API}/schedules/${selectedId}`)
      .then(({ data }) => !isStale && setBoard(data))
      .catch(() => !isStale && setHasFailed(true));

    return () => {
      isStale = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  if (hasFailed) return <Page.Error />;
  if (!schedules || (selectedId && board?.documentId !== selectedId)) {
    return <Page.Loading />;
  }

  /** Выполняет правку. Сервер отвечает доской целиком, её и показываем */
  const run = async (
    request: () => Promise<{ data: Board }>
  ): Promise<Board | null> => {
    setPending((n) => n + 1);
    try {
      const { data } = await request();
      if (data.documentId === selectedRef.current) setBoard(data);

      return data;
    } catch (error) {
      showError(error);

      return null;
    } finally {
      setPending((n) => n - 1);
    }
  };

  const ask = (title: string, choices: Choice[], text?: string) =>
    new Promise<string | null>((resolve) =>
      setQuestion({
        title,
        text,
        choices,
        resolve: (value) => {
          setQuestion(undefined);
          resolve(value);
        },
      })
    );

  const header = (
    <Layouts.Header
      title="Доска расписания"
      subtitle={
        pending > 0
          ? "Сохраняю…"
          : !board
            ? undefined
            : board.isTemplate
              ? "Это шаблон: на сайте его нет, из него заполняются новые расписания"
              : board.hasChanges
                ? "Черновик сохранён. На сайте изменений пока нет — нажмите «Опубликовать»"
                : "Всё опубликовано"
      }
      primaryAction={
        board &&
        !board.isTemplate && (
          <Button
            disabled={!board.hasChanges || pending > 0}
            onClick={async () => {
              const url = `${API}/schedules/${board.documentId}/publish`;
              if (await run(() => post<Board>(url))) {
                toggleNotification({
                  type: "success",
                  message: "Опубликовано, на сайте появится в течение минуты",
                });
                await loadSchedules().catch(showError);
              }
            }}
          >
            Опубликовать
          </Button>
        )
      }
    />
  );

  const createModal = modal === "create" && (
    <CreateScheduleModal
      schedules={schedules}
      onClose={() => setModal(undefined)}
      onSubmit={async (body) => {
        const created = await run(() => post<Board>(`${API}/schedules`, body));
        if (!created) return false;
        await loadSchedules().catch(showError);
        select(created.documentId);

        return true;
      }}
    />
  );

  if (!board) {
    return (
      <>
        {header}
        <Layouts.Content>
          <EmptyStateLayout
            content="Расписаний пока нет"
            action={<Button onClick={() => setModal("create")}>Создать</Button>}
          />
        </Layouts.Content>
        {createModal}
      </>
    );
  }

  const url = `${API}/schedules/${board.documentId}`;
  const template = schedules.find((s) => s.isTemplate);

  const dayLabel = (day: BoardDay) =>
    board.isTemplate
      ? `День ${board.days.findIndex((d) => d.documentId === day.documentId) + 1}`
      : formatDate(day.date);

  /** Для события на несколько дней спрашивает, где его менять. null — отмена */
  const askScope = async (
    event: BoardEvent,
    dayId: string,
    verb: "Изменить" | "Удалить"
  ): Promise<Scope | null> => {
    if (event.dayIds.length < 2) return "all";

    const day = board.days.find((d) => d.documentId === dayId)!;
    const danger = verb === "Удалить";

    const answer = await ask(`${verb} «${event.title}»?`, [
      {
        value: "all",
        label: `Во всех днях этого расписания (${event.dayIds.length})`,
        danger,
      },
      { value: "day", label: `Только ${dayLabel(day)}`, danger },
    ]);

    return answer as Scope | null;
  };

  /** Начатую на карточке правку повторяющегося события сначала уточняем, потом форма */
  const openEvent = async (item: Dragged, draft: CardValues) => {
    const { event, dayId } = item;
    const isEdited =
      draft.title.trim() !== event.title ||
      draft.start !== event.start ||
      draft.end !== event.end;

    if (!isEdited || event.dayIds.length < 2) {
      setOpened({ ...item, draft });
      return;
    }

    const scope = await askScope(event, dayId, "Изменить");
    if (scope) setOpened({ ...item, draft, scope });
  };

  const saveEvent = async (
    { event, dayId, scope: knownScope }: Dragged & { scope?: Scope },
    data: EventInput,
    dayIds?: string[]
  ): Promise<SaveResult> => {
    if (!event.documentId) {
      const created = await run(() =>
        post<Board>(`${url}/events`, { dayIds: dayIds ?? event.dayIds, data })
      );

      return created ? "saved" : "failed";
    }

    // Если в форме выбрали дни, вопрос «где менять» уже решён
    const scope =
      knownScope ??
      (dayIds ? "all" : await askScope(event, dayId, "Изменить"));
    if (!scope) return "cancelled";

    const saved = await run(() =>
      put<Board>(`${url}/events/${event.documentId}`, {
        data,
        dayIds,
        onlyDayId: scope === "day" ? dayId : undefined,
      })
    );

    return saved ? "saved" : "failed";
  };

  const removeEvent = async ({ event, dayId }: Dragged) => {
    const scope =
      event.dayIds.length > 1
        ? await askScope(event, dayId, "Удалить")
        : await ask(`Удалить «${event.title}»?`, [
            { value: "all", label: "Удалить", danger: true },
          ]);
    if (!scope) return;

    const query = scope === "day" ? `?dayId=${dayId}` : "";
    if (await run(() => del<Board>(`${url}/events/${event.documentId}${query}`))) {
      setOpened(undefined);
    }
  };

  const drop = (targetDayId: string) => {
    setDragged(undefined);
    setDropDayId(undefined);
    if (!dragged || dragged.dayId === targetDayId) return;

    run(() =>
      put<Board>(`${url}/events/${dragged.event.documentId}`, {
        onlyDayId: dragged.dayId,
        dayIds: [targetDayId],
      })
    );
  };

  const removeDay = async (day: BoardDay) => {
    const answer = await ask(
      `Удалить ${dayLabel(day)}?`,
      [{ value: "yes", label: "Удалить день", danger: true }],
      day.events.length > 0
        ? `В этом дне есть события (${day.events.length}), они тоже уберутся из него.`
        : undefined
    );
    if (answer) run(() => del<Board>(`${url}/days/${day.documentId}`));
  };

  const saveAsTemplate = async () => {
    const answer = await ask(
      template ? "Заменить шаблон?" : "Сделать шаблон?",
      [{ value: "yes", label: template ? "Заменить" : "Сделать шаблон" }],
      template
        ? `Всё в нынешнем шаблоне заменится копией «${board.title}».`
        : `Шаблоном станет копия «${board.title}», само расписание не изменится.`
    );
    if (!answer) return;

    const saved = await run(() => post<Board>(`${url}/save-as-template`));
    if (!saved) return;
    await loadSchedules().catch(showError);
    select(saved.documentId);
  };

  const removeSchedule = async () => {
    const answer = await ask(
      `Удалить «${board.title}»?`,
      [{ value: "yes", label: "Удалить", danger: true }],
      "Расписание удалится со всеми днями и событиями, вернуть его будет нельзя."
    );
    if (!answer) return;

    try {
      await del(url);
      setSearchParams({});
      await loadSchedules();
    } catch (error) {
      showError(error);
    }
  };

  /**
   * Новое событие по умолчанию начинается, когда кончается последнее дневное. Те, что
   * тянутся за полночь, не считаем, иначе новое событие само оказалось бы ночным
   */
  const newEventTime = (day: BoardDay) => {
    const last = day.events
      .filter((e) => !e.isAfterMidnight && e.end > e.start)
      .at(-1);
    const start = last?.end ?? "10:00";

    return { start, end: addHour(start) };
  };

  const lastDay = board.days.at(-1);

  return (
    <>
      {header}
      <Layouts.Content>
        <Flex gap={2} wrap="wrap" paddingBottom={4}>
          <Box width="240px">
            <SingleSelect
              aria-label="Расписание"
              value={board.documentId}
              onChange={(value) => select(String(value))}
            >
              {schedules.map((s) => (
                <SingleSelectOption key={s.documentId} value={s.documentId}>
                  {s.isTemplate || s.isPublished ? s.title : `${s.title} (черновик)`}
                </SingleSelectOption>
              ))}
            </SingleSelect>
          </Box>
          <Button
            variant="secondary"
            startIcon={<Plus />}
            onClick={() => setModal("create")}
          >
            Новое расписание
          </Button>
          {schedules.length > 1 && !board.isTemplate && (
            <Button variant="tertiary" onClick={() => setModal("fill")}>
              Заполнить из шаблона
            </Button>
          )}
          {!board.isTemplate && board.days.length > 0 && (
            <Button variant="tertiary" onClick={saveAsTemplate}>
              Сделать шаблоном
            </Button>
          )}
          {!board.isPublished && (
            <Button variant="danger-light" onClick={removeSchedule}>
              Удалить
            </Button>
          )}
        </Flex>

        <Columns key={board.documentId} gap={3}>
          {board.days.map((day) => (
            <Column
              key={day.documentId}
              data-testid="day"
              $isTarget={dropDayId === day.documentId}
              onDragOver={(e: React.DragEvent) => {
                if (!dragged) return;
                e.preventDefault();
                setDropDayId(day.documentId);
              }}
              onDrop={(e: React.DragEvent) => {
                e.preventDefault();
                drop(day.documentId);
              }}
            >
              <Flex justifyContent="space-between" paddingBottom={2}>
                <Typography variant="delta" tag="h2">
                  {dayLabel(day)}
                </Typography>
                <Flex gap={1}>
                  {!board.isTemplate && (
                    <DateInput
                      type="date"
                      aria-label="Дата дня"
                      key={day.date}
                      defaultValue={day.date}
                      // Сохраняем по уходу с поля: при наборе с клавиатуры дата меняется
                      // по частям
                      onBlur={async (e) => {
                        const input = e.currentTarget;
                        const date = input.value;
                        if (date === day.date) return;
                        const saved =
                          date &&
                          (await run(() =>
                            put<Board>(`${url}/days/${day.documentId}`, { date })
                          ));
                        if (!saved) input.value = day.date;
                      }}
                    />
                  )}
                  <IconButton
                    size="XS"
                    variant="ghost"
                    label="Удалить день"
                    onClick={() => removeDay(day)}
                  >
                    <Trash />
                  </IconButton>
                </Flex>
              </Flex>

              <Flex direction="column" alignItems="stretch" gap={2}>
                {day.events.map((event) => {
                  const item = { event, dayId: day.documentId };

                  return (
                    <EventCard
                      key={event.documentId}
                      event={event}
                      onSave={(data) => saveEvent(item, data)}
                      onInvalidTime={() =>
                        toggleNotification({
                          type: "warning",
                          message: "Время не распознано, вернули прежнее",
                        })
                      }
                      onOpen={(draft) => openEvent(item, draft)}
                      onRemove={() => removeEvent(item)}
                      onDragStart={() => setDragged(item)}
                      onDragEnd={() => {
                        setDragged(undefined);
                        setDropDayId(undefined);
                      }}
                    />
                  );
                })}

                {newEventDayId === day.documentId ? (
                  <EventCard
                    defaults={newEventTime(day)}
                    onOpen={(draft) => {
                      setNewEventDayId(undefined);
                      setOpened({
                        event: blankEvent(day.documentId),
                        dayId: day.documentId,
                        draft,
                      });
                    }}
                    onDiscard={() => setNewEventDayId(undefined)}
                    onInvalidTime={() =>
                      toggleNotification({
                        type: "warning",
                        message: "Время не распознано, проверьте его",
                      })
                    }
                    onSave={async (data) => {
                      const saved = await run(() =>
                        post<Board>(`${url}/events`, {
                          dayIds: [day.documentId],
                          data,
                        })
                      );
                      if (!saved) return "failed";
                      // Пока шёл запрос, могли открыть новую карточку в другом дне
                      setNewEventDayId((id) =>
                        id === day.documentId ? undefined : id
                      );

                      return "saved";
                    }}
                  />
                ) : (
                  <Button
                    fullWidth
                    variant="ghost"
                    startIcon={<Plus />}
                    onClick={() => setNewEventDayId(day.documentId)}
                  >
                    Событие
                  </Button>
                )}
              </Flex>
            </Column>
          ))}

          {lastDay ? (
            <Box style={{ flex: "0 0 auto" }}>
              <Button
                variant="tertiary"
                startIcon={<Plus />}
                onClick={() =>
                  run(() =>
                    post<Board>(`${url}/days`, { date: nextDate(lastDay.date) })
                  )
                }
              >
                День
              </Button>
            </Box>
          ) : (
            <Box width="100%">
              <EmptyStateLayout
                content="В расписании пока нет дней"
                action={
                  <Flex gap={2}>
                    {!board.isTemplate && schedules.length > 1 && (
                      <Button onClick={() => setModal("fill")}>
                        Заполнить из шаблона
                      </Button>
                    )}
                    <Button
                      variant="secondary"
                      onClick={() =>
                        run(() =>
                          post<Board>(`${url}/days`, {
                            date: new Date().toISOString().slice(0, 10),
                          })
                        )
                      }
                    >
                      Добавить день
                    </Button>
                  </Flex>
                }
              />
            </Box>
          )}
        </Columns>
      </Layouts.Content>

      {createModal}
      {modal === "fill" && (
        <FillModal
          board={board}
          schedules={schedules}
          onClose={() => setModal(undefined)}
          onSubmit={async (body) =>
            Boolean(await run(() => post<Board>(`${url}/fill`, body)))
          }
        />
      )}
      {opened && (
        <EventModal
          event={opened.event}
          draft={opened.draft}
          onlyDayId={opened.scope === "day" ? opened.dayId : undefined}
          days={board.days}
          dayLabel={dayLabel}
          speakers={speakers}
          onCreateSpeaker={async (name, credentials) => {
            try {
              const { data } = await post<BoardSpeaker>(`${API}/speakers`, {
                name,
                credentials,
              });
              setSpeakers((all) =>
                [...all, data].sort((a, b) => a.name.localeCompare(b.name))
              );

              return data;
            } catch (error) {
              showError(error);

              return null;
            }
          }}
          onUploadImage={async (file) => {
            try {
              // Папки может не быть (новая база, переименовали) — тогда в корень
              const { data: folders } = await get<{ data: { id: number }[] }>(
                "/upload/folders",
                {
                  params: {
                    filters: {
                      name: IMAGES_FOLDER,
                      parent: { id: { $null: true } },
                    },
                  },
                }
              );
              const body = new FormData();
              body.append("files", file);
              body.append(
                "fileInfo",
                JSON.stringify({ folder: folders.data[0]?.id ?? null })
              );

              const {
                data: [{ id, url: imageUrl, name }],
              } = await post<BoardImage[]>("/upload", body);

              return { id, url: imageUrl, name };
            } catch (error) {
              showError(error);

              return null;
            }
          }}
          onSave={(data, dayIds) => saveEvent(opened, data, dayIds)}
          onRemove={() => removeEvent(opened)}
          onClose={() => setOpened(undefined)}
        />
      )}
      {question && <QuestionDialog question={question} />}
    </>
  );
};

const ProtectedScheduleBoard = () => (
  <Page.Protect permissions={PERMISSIONS}>
    <Page.Title>Доска расписания</Page.Title>
    <ScheduleBoard />
  </Page.Protect>
);

export default ProtectedScheduleBoard;
