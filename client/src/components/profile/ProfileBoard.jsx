import { useEffect, useRef, useState } from "react";
import ProfileTooltip from "./ProfileTooltip";
import { games as catalogue } from "../../data/games";
import { ProfileIcon, profileRequest } from "./ProfilePrimitives";
import {
  boardWidgets,
  profileWidgets,
  experienceTags,
  ratingTags,
  searchTags,
  gameTagEntries,
  gameTagSymbol,
  toggleGameTag,
  reorderVisibleWidgets,
  withProfileOrder,
} from "./boardModel";
import {
  ProfileBoardInteraction,
  ProfileSortableList,
  useProfileBoardInteraction,
} from "./ProfileDrag";
import SharedProfileAchievements from "./ProfileAchievements";
import SharedProfileActivity from "./ProfileActivity";
import ProfileWishlist from './ProfileWishlist';

export function ProfileGameCover({ game, className = "" }) {
  const [failed, setFailed] = useState(false);
  const known = catalogue.find((item) => item.id === game.id);
  return (
    <div className={`pc-board-cover ${className}`}>
      {!failed && (game.coverUrl || known?.image) ? (
        <img
          src={game.coverUrl || known.image}
          alt=""
          draggable={false}
          onError={() => setFailed(true)}
        />
      ) : (
        <span>{game.name}</span>
      )}
    </div>
  );
}

export function GameTags({ game, onSave, busy }) {
  const [editing, setEditing] = useState(false);
  const [activeGroup, setActiveGroup] = useState("experience");
  const [draft, setDraft] = useState(game.gameTags || {});
  const tags = gameTagEntries(editing ? draft : game.gameTags);
  const groups = [
    { id: "experience", title: "Опыт", hint: "Один тег", options: experienceTags },
    { id: "rating", title: "Впечатление", shortTitle: "Оценка", hint: "Можно несколько", options: ratingTags },
    { id: "search", title: "Компания", hint: "Можно несколько", options: searchTags },
  ];
  return (
    <>
      <div className="pc-game-tags">
        {tags.map((tag) => (
          <span className={`pc-game-tag pc-game-tag--${tag.group}`} key={`${tag.group}-${tag.id}`}>
            <span aria-hidden="true">{tag.symbol}</span>{tag.label}
            {onSave && <ProfileTooltip content="Удалить тег"><button type="button" disabled={busy} aria-label={`Убрать тег «${tag.label}»`} onClick={() => {
              if (editing) setDraft((current) => toggleGameTag(current, tag.group, tag.id));
              else onSave(toggleGameTag(game.gameTags || {}, tag.group, tag.id));
            }}><ProfileIcon name="close" size={12} /></button></ProfileTooltip>}
          </span>
        ))}
        {onSave && (
          <button
            type="button"
            disabled={busy}
            aria-expanded={editing}
            onClick={() => {
              setDraft(game.gameTags || {});
              setEditing(!editing);
            }}
          >
            <ProfileIcon name={editing ? "close" : "plus"} size={14} />Теги
          </button>
        )}
      </div>
      {editing && onSave && (
        <form
          className="pc-tag-editor"
          aria-label={`Теги для ${game.name}`}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              setEditing(false);
            }
          }}
          onSubmit={async (event) => {
            event.preventDefault();
            if (await onSave(draft)) setEditing(false);
          }}
        >
          <div className="pc-tag-editor__heading"><strong>Теги для игры</strong><span>Нажмите на тег, чтобы выбрать или убрать</span></div>
          <div className="pc-tag-categories" role="group" aria-label="Категории тегов">
            {groups.map((group) => {
              const count = group.id === "experience" ? Number(Boolean(draft.experience)) : Array.isArray(draft[group.id]) ? draft[group.id].length : Number(Boolean(draft[group.id]));
              return <button key={group.id} type="button" disabled={busy} aria-pressed={activeGroup === group.id} onClick={() => setActiveGroup(group.id)}>{group.shortTitle || group.title}{count > 0 && <span>{count}</span>}</button>;
            })}
          </div>
          {groups.filter((group) => group.id === activeGroup).map((group) => (
            <fieldset key={group.id} disabled={busy}>
              <legend>{group.title}<span>{group.hint}</span></legend>
              <div className="pc-tag-options">
                {Object.entries(group.options).map(([id, label]) => {
                  const selected = group.id === "experience" ? draft.experience === id : (Array.isArray(draft[group.id]) ? draft[group.id] : [draft[group.id]]).includes(id);
                  return <button type="button" key={id} aria-pressed={selected} onClick={() => setDraft((current) => toggleGameTag(current, group.id, id))}><span aria-hidden="true">{gameTagSymbol(id)}</span>{label}<ProfileIcon name="check" size={14} /></button>;
                })}
              </div>
            </fieldset>
          ))}
          <div className="pc-row">
            <button className="pc-button pc-button--primary" type="submit" disabled={busy}>
              {busy ? "Сохраняем…" : "Сохранить теги"}
            </button>
            <button
              className="pc-button pc-button--quiet"
              type="button"
              disabled={busy}
              onClick={() => setEditing(false)}
            >
              Отмена
            </button>
          </div>
        </form>
      )}
    </>
  );
}

export function ProfileGameWidget({
  definition: def,
  profile,
  isSelf,
  socket,
  onUpdate,
}) {
  const [adding, setAdding] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [comment, setComment] = useState(profile.favoriteGame?.comment || "");
  const interaction = useProfileBoardInteraction();
  const blocked = busy || Boolean(interaction.lock);
  useEffect(() => {
    setComment(profile.favoriteGame?.comment || "");
  }, [profile.favoriteGame?.id, profile.favoriteGame?.comment]);
  const list =
    def.list === "featured"
      ? profile.favoriteGame
        ? [profile.favoriteGame]
        : []
      : profile[def.key] || [];
  const save = async (next) => {
    if (!isSelf || busy) return false;
    const release = interaction.acquire(`games-${def.list}`);
    if (!release) return false;
    setBusy(true);
    setError("");
    try {
      const ordered = withProfileOrder(next);
      const result = await profileRequest(socket, "profile:games:update", {
        type: def.list,
        games: ordered,
      });
      if (result.success) {
        onUpdate({ [def.key]: def.list === "featured" ? ordered[0] || null : ordered });
        setAdding(false);
      } else setError(result.error || "Не удалось сохранить игры. Попробуйте ещё раз.");
      return Boolean(result.success);
    } catch {
      setError("Не удалось сохранить игры. Попробуйте ещё раз.");
      return false;
    } finally {
      setBusy(false);
      release();
    }
  };
  const controls = (game, handle = null) =>
    isSelf && (
      <div className="pc-board-game__tools">
        {handle}
        <ProfileTooltip content="Удалить игру"><button
          className="pc-icon"
          type="button"
          disabled={blocked}
          aria-label={`Убрать ${game.name}`}
          onClick={() => save(list.filter((item) => item.id !== game.id))}
        >
          <ProfileIcon name="trash" size={16} />
        </button></ProfileTooltip>
      </div>
    );
  return (
    <>
      <header className="pc-widget__heading">
        <div>
          <h3>{def.title}</h3>
          <p>
            {def.limit === 1
              ? "Одна игра, о которой хочется рассказать"
              : `До ${def.limit} игр${list.length ? ` · добавлено ${list.length}` : ""}`}
          </p>
        </div>
        {isSelf && list.length < def.limit && (
          <button
            className="pc-icon pc-widget__add"
            type="button"
            aria-label={`Добавить игру: ${def.title}`}
            aria-expanded={adding}
            disabled={blocked}
            onClick={() => setAdding(!adding)}
          >
            <ProfileIcon name={adding ? "close" : "plus"} size={20} />
          </button>
        )}
      </header>
      {isSelf && adding && (
        <div className="pc-game-picker" role="group" aria-label="Выберите игру" onKeyDown={(event) => {
          if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); setAdding(false); }
        }}>
          <p>Выберите игру</p>
          <div className="pc-game-picker__options">
            {catalogue.filter((game) => !list.some((item) => item.id === game.id)).map((game) => (
              <button type="button" key={game.id} disabled={blocked} aria-label={`Добавить ${game.title}`} onClick={() => save([...list, { id: game.id, name: game.title, coverUrl: game.image }])}>
                <ProfileGameCover game={{ id: game.id, name: game.title, coverUrl: game.image }} />
                <strong>{game.title}</strong><ProfileIcon name="plus" size={17} />
              </button>
            ))}
          </div>
          {!catalogue.some((game) => !list.some((item) => item.id === game.id)) && <span>Все игры из каталога уже добавлены.</span>}
        </div>
      )}
      {!list.length ? (
        <div className="pc-widget__empty">
          <ProfileIcon name="games" size={24} />
          <p>
            {isSelf
              ? "Выберите игры — они появятся на вашей доске."
              : "Игрок пока не добавил игры."}
          </p>
          {isSelf && !adding && (
            <button
              type="button"
              className="pc-text-button"
              disabled={blocked}
              onClick={() => setAdding(true)}
            >
              Добавить игру
            </button>
          )}
        </div>
      ) : def.list === "favorite" || def.list === "wishlist" ? (
        <ProfileSortableList
          items={list}
          isSelf={isSelf}
          busy={busy}
          interaction={interaction}
          layout="grid"
          className="pc-board-grid"
          itemClassName="pc-board-game"
          getLabel={(game) => game.name}
          onReorder={save}
          renderPreview={(game) => <><ProfileGameCover game={game} /><strong>{game.name}</strong></>}
        >
          {(game, index, handle) => (
            <>
              <ProfileTooltip content={game.name}><div className="pc-board-game__cover" tabIndex={0} role="img" aria-label={game.name}><ProfileGameCover game={game} /></div></ProfileTooltip>
              {handle}
              {controls(game)}
              <strong className="pc-board-game__name">{game.name}</strong>
            </>
          )}
        </ProfileSortableList>
      ) : (
        <ProfileSortableList
          items={list}
          isSelf={isSelf}
          busy={busy}
          interaction={interaction}
          className="pc-board-current"
          itemClassName="pc-board-current__item"
          getLabel={(game) => game.name}
          onReorder={save}
          renderPreview={(game) => <><ProfileGameCover game={game} /><strong>{game.name}</strong></>}
        >
          {(game, index, handle) => (
            <>
              <ProfileGameCover game={game} />
              <div className="pc-board-current__body">
                <div className="pc-board-current__title">
                  <strong>{game.name}</strong>
                  {controls(game, handle)}
                </div>
                <GameTags
                  game={game}
                  busy={blocked}
                  onSave={
                    isSelf
                      ? (tags) =>
                          save(
                            list.map((item) =>
                              item.id === game.id
                                ? { ...item, gameTags: tags }
                                : item,
                            ),
                          )
                      : null
                  }
                />
                {def.list === "featured" &&
                  (isSelf ? (
                    <form
                      className="pc-featured-comment"
                      onSubmit={(event) => {
                        event.preventDefault();
                        save([{ ...game, comment: comment.trim() }]);
                      }}
                    >
                      <label className="pc-field">
                        Почему эта игра?
                        <textarea
                          maxLength={175}
                          disabled={blocked}
                          rows={2}
                          value={comment}
                          onChange={(event) => setComment(event.target.value)}
                          placeholder="Пара слов о любимой игре"
                        />
                      </label>
                      {comment !== (game.comment || "") && (
                        <button
                          className="pc-button"
                          type="submit"
                          disabled={blocked}
                        >
                          Сохранить
                        </button>
                      )}
                    </form>
                  ) : (
                    game.comment && (
                      <p className="pc-featured-comment__text">
                        {game.comment}
                      </p>
                    )
                  ))}
              </div>
            </>
          )}
        </ProfileSortableList>
      )}
      {error && (
        <p className="pc-error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}

export function ProfileAchievements(props) {
  return <SharedProfileAchievements {...props} />;
}

export function ProfileStats({ profile }) {
  const totals = profile.stats?.totals || {};
  return (
    <dl className="pc-statline">
      <div>
        <dt>Партий</dt>
        <dd>{totals.gamesPlayed || 0}</dd>
      </div>
      <div>
        <dt>Побед</dt>
        <dd>{totals.gamesWon || 0}</dd>
      </div>
      <div>
        <dt>Достижений</dt>
        <dd>{profile.achievements?.total || 0}</dd>
      </div>
    </dl>
  );
}

export function ProfileActivity(props) {
  return <SharedProfileActivity {...props} />;
}

function ProfileBoardContent({ profile, isSelf, socket, onUpdate, onOpenAchievements }) {
  const [picker, setPicker] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [menu, setMenu] = useState(null);
  const menuRef = useRef(null);
  useEffect(() => {
    if (!menu) return;
    menuRef.current?.querySelector("button")?.focus({ preventScroll: true });
    const dismiss = (event) => {
      if (event.type === "keydown" && event.key !== "Escape") return;
      if (event.type === "pointerdown" && (menuRef.current?.contains(event.target) || menu.trigger.contains(event.target))) return;
      if (event.type === "keydown") { event.preventDefault(); event.stopPropagation(); menu.trigger.focus({ preventScroll: true }); }
      setMenu(null);
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", dismiss, true);
    return () => { document.removeEventListener("pointerdown", dismiss); document.removeEventListener("keydown", dismiss, true); };
  }, [menu]);
  const interaction = useProfileBoardInteraction();
  const blocked = busy || Boolean(interaction.lock);
  const widgets = profileWidgets(profile.widgets);
  const saveWidgets = async (next) => {
    if (!isSelf || busy) return false;
    const release = interaction.acquire("widgets");
    if (!release) return false;
    setBusy(true);
    setError("");
    try {
      const ordered = withProfileOrder(next);
      const result = await profileRequest(socket, "profile:widgets:update", {
        widgets: ordered,
      });
      if (result.success) onUpdate({ widgets: ordered });
      else setError(result.error || "Не удалось сохранить доску. Попробуйте ещё раз.");
      return Boolean(result.success);
    } catch {
      setError("Не удалось сохранить доску. Попробуйте ещё раз.");
      return false;
    } finally {
      setBusy(false);
      release();
    }
  };
  const visible = widgets.filter((widget) => widget.isVisible);
  return (
    <div className="pc-board">
      <div className="pc-board__toolbar">
        <h2>{isSelf ? "Ваши виджеты" : "Витрина игрока"}</h2>
        {isSelf && (
          <button
            className="pc-button"
            type="button"
            aria-expanded={picker}
            disabled={blocked}
            onClick={() => setPicker(!picker)}
          >
            <ProfileIcon name={picker ? "close" : "plus"} size={16} />
            {picker ? "Готово" : "Добавить виджет"}
          </button>
        )}
      </div>
      {isSelf && picker && (
        <fieldset className="pc-widget-picker">
          <legend>Что показать на доске</legend>
          {widgets.map((widget) => (
            <label key={widget.type}>
              <input
                type="checkbox"
                checked={widget.isVisible}
                disabled={blocked}
                onChange={(event) =>
                  saveWidgets(
                    widgets.map((item) =>
                      item.type === widget.type
                        ? { ...item, isVisible: event.target.checked }
                        : item,
                    ),
                  )
                }
              />
              {boardWidgets.find((item) => item.type === widget.type).title}
            </label>
          ))}
        </fieldset>
      )}
      {error && (
        <p className="pc-error" role="alert">
          {error}
        </p>
      )}
      {!visible.length && (
        <div className="pc-widget__empty">
          <ProfileIcon name="games" size={28} />
          <p>
            {isSelf
              ? "Добавьте первый виджет и соберите свою доску."
              : "На этой доске пока нет виджетов."}
          </p>
        </div>
      )}
      <ProfileSortableList
        kind="widgets"
        className="pc-board__widgets"
        items={visible}
        itemKey="type"
        isSelf={isSelf}
        busy={busy}
        interaction={interaction}
        itemTag="section"
        itemClassName={(widget) => `pc-widget pc-widget--${widget.type}`}
        getLabel={(widget) => `виджет «${boardWidgets.find((item) => item.type === widget.type).title}»`}
        onReorder={(_, activeId, overId) => saveWidgets(reorderVisibleWidgets(widgets, activeId, overId))}
        onHandleClick={(widget, event) => {
          const trigger = event.currentTarget;
          setMenu((current) => current?.type === widget.type ? null : { type: widget.type, trigger });
        }}
        expandedHandleId={menu?.type}
      >
      {(widget, index, handle) => {
        const definition = boardWidgets.find(
          (item) => item.type === widget.type,
        );
        return (
          <>
            {isSelf && handle && (
              <div className={`pc-widget__arrange${menu?.type === widget.type ? " pc-widget__arrange--open" : ""}`}>
                {handle}
                {menu?.type === widget.type && <div ref={menuRef} className="pc-widget-menu" role="menu" aria-label={`Управление виджетом «${definition.title}»`} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget) && event.relatedTarget !== menu.trigger) setMenu(null); }}>
                  <button type="button" role="menuitem" disabled={blocked} onClick={async () => {
                    if (await saveWidgets(widgets.map((item) => item.type === widget.type ? { ...item, isVisible: false } : item))) {
                      setMenu(null);
                      document.querySelector(".pc-board__toolbar button")?.focus({ preventScroll: true });
                    }
                  }}><ProfileIcon name="trash" size={18} />Удалить виджет</button>
                </div>}
              </div>
            )}
            {widget.type === 'wishlist' ? <ProfileWishlist profile={profile} isSelf={isSelf}/> : definition.list ? (
              <ProfileGameWidget
                definition={definition}
                profile={profile}
                isSelf={isSelf}
                socket={socket}
                onUpdate={onUpdate}
              />
            ) : (
              <>
                <header className="pc-widget__heading">
                  <h3>{definition.title}</h3>
                  {widget.type === "achievements" && onOpenAchievements && <button type="button" className="pc-text-button" onClick={onOpenAchievements}>Вся коллекция<ProfileIcon name="arrow" size={14} /></button>}
                </header>
                {widget.type === "achievements" ? (
                  <ProfileAchievements profile={profile} isSelf={isSelf} onUpdate={onUpdate} compact />
                ) : (
                  <ProfileStats profile={profile} />
                )}
              </>
            )}
          </>
        );
      }}
      </ProfileSortableList>
    </div>
  );
}

export default function ProfileBoard(props) {
  return <ProfileBoardInteraction><ProfileBoardContent {...props} /></ProfileBoardInteraction>;
}
