import GameInviteCard from "./GameInviteCard";
import "./ChatMessage.css";

export function MessageReceipt({ read }) {
  return <span className={`chat-message__receipt ${read ? "is-read" : ""}`} role="img" aria-label={read ? "Прочитано" : "Отправлено"} title={read ? "Прочитано" : "Отправлено"}><svg width={read ? 20 : 16} height="14" viewBox={read ? "0 0 26 16" : "0 0 20 16"} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m2 8 4 4L17 2"/>{read && <path d="m11 10 2 2L24 2"/>}</svg></span>;
}

export default function ChatMessage({ message, isOwn, id, socket, showStatus = false, replyTo }) {
  const isGameInvite = message?.type === "game_invite";
  let metadata = message?.metadata;
  if (typeof metadata === "string") {
    try { metadata = JSON.parse(metadata); } catch { metadata = null; }
  }
  const date = new Date(message.createdAt);
  const time = date.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
  return (
    <div id={id} className={`chat-message ${isOwn ? "chat-message--own" : "chat-message--incoming"}`} data-seq={message.seq}>
      <div className="chat-message__bubble">
        {message.forwardedFrom && !message.deletedAt && <div className="chat-message__forwarded">Переслано от {message.forwardedFrom}</div>}
        {!message.deletedAt && (replyTo || message.replyTo) && <div className="chat-message__quote"><strong>{(replyTo || message.replyTo).nickname}</strong><span>{(replyTo || message.replyTo).content}</span></div>}
        {message.deletedAt || message.type === "deleted" ? <div className="chat-message__deleted">Сообщение удалено</div> : isGameInvite && metadata ? <>{metadata.caption && <div className="chat-message__content chat-message__caption">{metadata.caption}</div>}<GameInviteCard metadata={metadata} isOwn={isOwn} socket={socket} /></> : <div className="chat-message__content">{message.content}</div>}
        <div className="chat-message__meta">
          {message.editedAt && !message.deletedAt && <span className="chat-message__edited" title="Сообщение изменено">изменено</span>}
          <time className="chat-message__time" dateTime={Number.isNaN(date.valueOf()) ? undefined : date.toISOString()}>{time}</time>
          {isOwn && showStatus && !message.deletedAt && <MessageReceipt read={Boolean(message.readAt)}/>}
        </div>
      </div>
    </div>
  );
}
