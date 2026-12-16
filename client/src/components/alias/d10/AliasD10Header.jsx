import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import AccountMenu from "../../profile/AccountMenu";
import MiniProfile from "../../profile/MiniProfile";
import AliasIcon from "../AliasIcon";
import AliasV11Settings from "../v11/AliasV11Settings";
import "../v11/AliasV11Header.css";

function Torii() {
  return <svg className="v11-header__mark" viewBox="0 0 48 36" aria-hidden="true">
    <path fill="currentColor" d="M1.3 4.2C6 9.2 15.3 10.8 24 10.8c9.6 0 17.6-1.9 22.7-7.5-.9 8-9.1 12-22.6 12.1C11.4 15.4 3.8 12.3 1.3 4.2Zm3.4 13.1c10.4 2.7 27.8 3.3 38.5-.7l-.8 3.8c-10.3 3.8-27.9 3.5-36.5-.2Z"/>
    <path fill="currentColor" d="m15 13.5 3.3.5-.7 17.6-2.1-.4Zm15.4.6 3.2-.6-.9 17.1-2 .8Z"/>
  </svg>;
}

function HeaderRail() {
  return <svg className="v11-header__rail" viewBox="0 0 1482 34" preserveAspectRatio="none" aria-hidden="true">
    <path d="M40 26h733l13-9h51l15-14h66l25 18h536" fill="none" stroke="#bcb8b1" strokeWidth="1" vectorEffect="non-scaling-stroke"/>
    <path d="m1 31 8-8h3l-8 8Zm10 0 8-8h3l-8 8Zm10 0 8-8h3l-8 8Zm10 0 8-8h3l-8 8Z" fill="none" stroke="#9b2034" strokeWidth=".8" />
    <path d="m798 13 8-9h6l-8 9Zm11 0 8-9h6l-8 9Zm11 0 8-9h6l-8 9Zm11 0 8-9h6l-8 9Z" fill="#b51230"/>
    <path d="M1450 21h29" stroke="#eee9e4" strokeWidth="2" />
  </svg>;
}

function TabOutline({ code }) {
  return <svg className="v11-header__outline" viewBox={code ? "0 0 232 46" : "0 0 198 46"}
    preserveAspectRatio="none" aria-hidden="true">
    <path vectorEffect="non-scaling-stroke" fill="rgba(6,6,8,.65)" stroke="currentColor"
      d={code ? "M.8 45.2 35.5.8h182.8L231 13v17.4l-14.6 14.8Z" : "M.8 45.2 37.7.8H197v6.1l-32.5 38.3Z"}/>
  </svg>;
}

function NavigationIcon({ icon }) {
  if (icon === "rules") return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.45" aria-hidden="true">
    <rect x="2.6" y="2.2" width="18.7" height="19.3" rx="1.8" />
    <path d="M6.5 7.8h11m-11 4.1h11m-11 4.1h7.5" />
  </svg>;
  if (icon === "settings") return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinejoin="round" aria-hidden="true">
    <path d="m9.9 2 .4 2.5a7.3 7.3 0 0 1 3.4 0l.7-2.4 2.7 1 .2 2.6 1.7 1.2 2.2-.5 1.2 2.5-1.7 1.9v2.4l1.8 1.8-1.2 2.7-2.5-.6-1.5 1.4-.1 2.5-2.9.9-.9-2.2h-2.5l-1.3 2-2.6-1 .1-2.6-1.8-1.3-2.4.7-1.1-2.6 1.8-1.9v-2.3L2 8.9l1.3-2.6 2.5.6 1.6-1.3V3.2Z"/><circle cx="12" cy="12" r="3.4"/>
  </svg>;
  return <AliasIcon name={icon} size={24} />;
}

export default function AliasD10Header({
  roundSurface = false, code, onCopy, copyStatus, onLeave, user, onLogin, onRules,
  roomSettings, canEditSettings, onSaveSettings, onDifficulty, roomControls, onCopyRoomLink, copyLinkStatus,
  ...preferences
}) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [profilePosition, setProfilePosition] = useState(null);
  const settingsTrigger = useRef(null);

  function openProfile() {
    const rect = settingsTrigger.current.getBoundingClientRect();
    setSettingsOpen(false);
    setProfilePosition({ x: rect.right, y: rect.bottom + 8, placement: "below" });
  }

  const navigation = (
    <nav className={roundSurface ? "round-nav" : "v11-header__nav"} aria-label="Меню Alias">
          <button className="v11-header__rules" type="button" onClick={onRules} data-alias-rules-trigger={code ? "" : undefined}><NavigationIcon icon="rules" />Правила</button>
          <button className="v11-header__settings" type="button" ref={settingsTrigger} aria-label="Настройки" title="Настройки"
            aria-haspopup="dialog" aria-expanded={settingsOpen || Boolean(profilePosition)}
            onClick={() => setSettingsOpen(true)}><NavigationIcon icon="settings" /><span>Настройки</span></button>
          {onLeave
            ? <button type="button" onClick={onLeave} aria-label="Выйти из комнаты"><NavigationIcon icon="exit" />Выйти</button>
            : user ? <AccountMenu className="v11-header__account" />
            : <button className="v11-header__login" type="button" onClick={onLogin} aria-label="Войти в аккаунт"><NavigationIcon icon="exit" />Войти</button>}
        </nav>
  );

  return <>
    {roundSurface ? <header className="round-head">
      <Link to="/" className="brand" aria-label="PartyChaos — главная"><Torii />PartyChaos</Link>
      <strong className="alias" id="al-room-title">ALIAS</strong>
      <button type="button" className="code" aria-label={`Скопировать код комнаты ${code}`} onClick={onCopy}>{code} <AliasIcon name="copy" size={18} /></button>
      {navigation}
      <span className="round-feedback" role="status">{copyStatus}</span>
    </header> : <header className="d10-header v11-header">
      <div className="v11-header__row">
        <Link to="/" className="v11-header__brand" aria-label="PartyChaos — главная"><Torii />PartyChaos</Link>
        <div className="v11-header__identity">
          <div className="v11-header__tab">
            <TabOutline />
            {code ? <h1 id="al-room-title">ALIAS</h1> : <span>ALIAS</span>}
          </div>
          {code && <div className="v11-header__code-tab">
            <TabOutline code />
            <strong className="d10-header__code"><span className="al-sr-only">Код комнаты </span>{code}</strong>
            <button type="button" className="v11-header__copy" aria-label="Копировать код комнаты" title="Копировать код комнаты" onClick={onCopy}>
              <AliasIcon name="copy" size={25} />
            </button>
            <span className="d10-header__feedback v11-header__feedback" role="status">{copyStatus}</span>
          </div>}
        </div>
        {navigation}
      </div>
      <HeaderRail />
    </header>}
    <AliasV11Settings open={settingsOpen} onClose={() => setSettingsOpen(false)} settings={roomSettings}
      canEdit={canEditSettings} onSave={onSaveSettings} onDifficulty={onDifficulty} roomControls={roomControls}
      user={user} onLogin={onLogin} onProfile={openProfile} preferences={preferences}
      onCopyRoomLink={onCopyRoomLink} copyLinkStatus={copyLinkStatus} />
    {user && profilePosition && <MiniProfile targetUserId={user.id} currentUserId={user.id}
      position={profilePosition} opener={settingsTrigger.current} onClose={() => setProfilePosition(null)} />}
  </>;
}
