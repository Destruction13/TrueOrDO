import { useId } from "react";
import { workshopAssets } from "../studio/workshopCatalog";
import { LobbyMetalFilters } from "./LobbyMetalFilters";
import "./AliasLobbySignals.css";

const cursor = workshopAssets["signal-loading-cursor"];
const ledTrack = workshopAssets["frame-led-track"];
const warning = workshopAssets["signal-warning"];

// All coordinates are in the original 285 × 70 cursor. The mask selects its actual
// striped aperture, including the stepped shoulder above the first two stripes.
const stripeWindow = "M167.5 26h31l7.6-7.6h66.5l7 7v15l-2.8 2.8H163l4.5-7Z";

// Each insert exposes another finish through the same SVG as the chassis.
// Its holes and outer edge therefore stay open at every drawing size.
function MaterialInlay({ id, material, outline }) {
  const clip = `${id}-inlay-${material}`;
  return <g clipPath={`url(#${clip})`}>
    <defs><clipPath id={clip}><path d={outline}/></clipPath></defs>
    <use href={`#${id}-source`} filter={`url(#${id}-ronin-${material})`}/>
  </g>;
}

function SignalPlate({ id, fraction }) {
  const filledWidth = fraction * 121;
  return <svg className="alias-lobby-signal__plate" aria-hidden="true" viewBox="0 0 285 70" preserveAspectRatio="none">
    <LobbyMetalFilters id={id} only={["face", "lacquer", "edgeSteel"]} />
    <defs>
      <clipPath id={id + "-aperture"}><path d={stripeWindow} /></clipPath>
      <mask id={id + "-bands"} maskUnits="userSpaceOnUse" x="160" y="17" width="122" height="28"
        style={{ maskType: "alpha" }}>
        <use href={"#" + id + "-source"} />
      </mask>
    </defs>
    <g filter={`url(#${id}-ronin-face)`}>
      <image id={id + "-source"} href={cursor.src} width="285" height="70" />
      {/* Fill only the punched LOADING lettering on the face, before the shared recolour. */}
      <rect x="13.4" y="22" width="83.8" height="15.8" fill="#f0f1ef" />
    </g>
    {/* Raised top latch, followed by the folded left foot and the return at the nose. */}
    <MaterialInlay id={id} material="edgeSteel"
      outline="M0 0h111v15H0Z M114 19l10-10h29l13 14h-46Z"/>
    <MaterialInlay id={id} material="lacquer"
      outline="M0 52h42l14 15-3 3H0Z M243 13h42v54h-91l-15-13h40l10-10h38l10-10V26l-9-9h-29Z"/>
    <g clipPath={`url(#${id}-aperture)`}>
      <path d={stripeWindow} fill="var(--pc-d10-surface-inset)" />
      <g mask={`url(#${id}-bands)`}>
        <path d={stripeWindow} fill="var(--pc-d10-line-dim)" />
        <path d={`M152.5 44l22-27h${filledWidth}l-22 27Z`} fill="var(--pc-d10-accent-highlight)" />
      </g>
    </g>
  </svg>;
}

export function LobbySignal({ value, total, preparing = false, action, actionLabel, disabled, pressed, idleLabel = "Готовность команды" }) {
  const id = useId();
  const label = action ? actionLabel : idleLabel;
  // The plate pairs a short state with a live count. The complete instructions
  // remain available to assistive technology and on hover.
  let displayLabel = value ? "Ждём" : "Сбор";
  if (preparing) displayLabel = "Готовы";
  if (action) displayLabel = pressed ? "Отменить" : actionLabel;
  const description = preparing
    ? `К ходу готовы ${value} из ${total} участников команды онлайн.`
    : `Для хода нужны двое в одной команде. Онлайн ${value} из ${total}.`;
  const Element = action ? "button" : "div";
  const semantics = action
    ? { type: "button", onClick: action, disabled, "aria-label": actionLabel, "aria-pressed": pressed, "aria-describedby": id + "-description" }
    : { role: "status" };

  return <Element className="alias-lobby-signal" {...semantics}
    data-mode={preparing ? "ready" : "team"} data-value={value} data-total={total} title={description}>
    <span className="alias-lobby-signal__assembly" aria-hidden="true">
      <SignalPlate id={id} fraction={total > 0 ? Math.min(1, value / total) : 0} />
      <span className="alias-lobby-signal__reading">
        <span className="alias-lobby-signal__label" data-long={displayLabel.length > 7}>{displayLabel}</span>
        <strong className="alias-lobby-signal__count">{value}/{total}</strong>
      </span>
    </span>
    <span className="alias-lobby-signal__sr" id={id + "-description"}>{!action && `${label}. `}{description}</span>
  </Element>;
}

// Six square sockets and one end terminal are already engraved into led-track.svg.
// The indicator sits within each hollow, leaving the machined outline visible.
const sockets = Array.from({ length: 6 }, (_, index) => ({ x: 11.7 + index * 14.6, y: 24, w: 5.1, h: 4.4 }))
  .concat({ x: 100.5, y: 31.8, w: 4.6, h: 3 });

function playerStatus(player) {
  return `${player.name} · ${player.connectionStatus === "online" ? "онлайн" : "переподключается"}`;
}

export function LobbyPlayerTrack({ players = [] }) {
  const id = useId();
  const members = players.filter(player => !player.isSpectator && player.connectionStatus !== "left");
  const online = members.filter(player => player.connectionStatus === "online").length;
  const onlineText = online === members.length ? `${online} онлайн` : `${online} из ${members.length} онлайн`;

  return <div className="alias-player-track" role="group" aria-label="Игроки в комнате"
    data-online={online} data-players={members.length}>
    <div className="alias-player-track__caption" aria-live="polite" aria-atomic="true">
      <span>В комнате</span> <strong>{onlineText}</strong>
    </div>
    <svg className="alias-player-track__rail" viewBox="0 0 273 40" aria-hidden="true">
      <LobbyMetalFilters id={id} only={["armor", "lacquer", "edgeSteel"]}/>
      <g filter={`url(#${id}-ronin-armor)`}>
        <image id={`${id}-source`} href={ledTrack.src} width="273" height="40"/>
      </g>
      {/* The upper bevel and the recessed sockets follow the engraved lines of the rail. */}
      <MaterialInlay id={id} material="edgeSteel"
        outline="M0 3h260l1.5 1.5H0Z M0 14h196l10 10v16H0Z"/>
      <MaterialInlay id={id} material="lacquer"
        outline="M203 11h21l-5 5h39l9-6v9.2h-57Z M208 19h64v4h-64Z"/>
      {members.slice(0, sockets.length).map((player, index) => {
        const { x, y, w, h } = sockets[index];
        return <g key={player.id} className="alias-player-track__slot" data-online={player.connectionStatus === "online"}>
          <title>{playerStatus(player)}</title>
          <rect x={x} y={y} width={w} height={h} />
          <rect x={x - 3} y={y - 4} width={w + 6} height={h + 8} fill="transparent" stroke="none" />
        </g>;
      })}
    </svg>
    {members.length > sockets.length && <div className="alias-player-track__additional" aria-hidden="true">
      {members.slice(sockets.length).map(player => <span key={player.id} className="alias-player-track__slot"
        data-online={player.connectionStatus === "online"} title={playerStatus(player)} />)}
    </div>}
  </div>;
}

export function LobbyWarningArt({ className }) {
  const id = useId();
  return <svg viewBox="0 0 13 13" width="24" height="24" aria-hidden="true" className={className}>
    <LobbyMetalFilters id={id} only={["edgeSteel", "lacquer"]}/>
    <g filter={`url(#${id}-ronin-edgeSteel)`}>
      <image id={`${id}-source`} href={warning.src} width="13" height="13"/>
    </g>
    <MaterialInlay id={id} material="lacquer" outline="M0 10.5h13V13H0Z"/>
  </svg>;
}
