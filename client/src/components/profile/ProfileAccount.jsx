import { useEffect, useRef, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { accountSecurity, securityAction } from "../../api/auth";
import { ProfileIcon } from "./ProfilePrimitives";
import { useSocial } from "../social/SocialIntegration";

export default function ProfileAccount({ profile }) {
  const auth = useAuth();
  const social = useSocial();
  const [security, setSecurity] = useState(null),
    [section, setSection] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [password, setPassword] = useState(""),
    [code, setCode] = useState(""),
    [newPassword, setNewPassword] = useState(""),
    [confirmation, setConfirmation] = useState(""),
    [email, setEmail] = useState(""),
    [setup, setSetup] = useState(null),
    [codes, setCodes] = useState(null);
  const [discord, setDiscord] = useState(profile?.discordUsername || "");
  useEffect(
    () => setDiscord(profile?.discordUsername || ""),
    [profile?.discordUsername],
  );
  const pending = useRef(false);
  const load = () =>
    accountSecurity()
      .then(setSecurity)
      .catch((error) => setError(error.message));
  useEffect(() => {
    load();
  }, []);
  const open = (value) => {
    setSection((current) => (current === value ? null : value));
    setError("");
    setNotice("");
    setPassword("");
    setCode("");
    setSetup(null);
    setNewPassword("");
    setConfirmation("");
  };
  const run = async (action, extra = {}) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await securityAction(action, {
        password,
        code: code.trim(),
        ...extra,
      });
      if (result.qr) setSetup(result);
      else {
        if (result.recoveryCodes?.length) setCodes(result.recoveryCodes);
        setSetup(null);
        setSection(null);
        setPassword("");
        setCode("");
        setNotice(
          action === "email"
            ? `Подтвердите новый адрес: письмо отправлено на ${result.pendingEmail}`
            : "Настройки безопасности сохранены",
        );
        await load();
        if (action === "email/confirm" && result.email) {
          auth.setUser((current) => ({
            ...current,
            email: result.email,
            emailVerified: true,
          }));
          const url = new URL(window.location.href);
          url.searchParams.delete("emailToken");
          window.history.replaceState(
            window.history.state,
            "",
            url.pathname + url.search,
          );
        }
        auth.socket?.disconnect().connect();
        social.socket?.disconnect().connect();
      }
    } catch (error) {
      setError(error.message);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  const emailToken = new URLSearchParams(window.location.search).get(
    "emailToken",
  );
  const credentials = (
    <>
      {security?.hasPassword && (
        <label className="pc-field">
          Текущий пароль
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            required
            maxLength={128}
          />
        </label>
      )}
      {security?.totpEnabled && (
        <label className="pc-field">
          Код аутентификатора или резервный код
          <input
            value={code}
            onChange={(event) => setCode(event.target.value)}
            autoComplete="one-time-code"
            required
            maxLength={32}
          />
        </label>
      )}
    </>
  );
  return (
    <div className="pc-account-grid">
      <div className="pc-settings-heading">
        <h2>Аккаунт и безопасность</h2>
        <p>Управляйте входом и способами связи.</p>
      </div>
      {error && (
        <p className="pc-error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="pc-success" role="status">
          {notice}
        </p>
      )}
      {!security && !error && (
        <div
          className="pc-collection-skeleton"
          role="status"
          aria-label="Загружаем настройки безопасности"
        />
      )}
      {emailToken && (
        <section className="pc-setting-tile">
          <h3>Подтвердить новый email</h3>
          <p>После подтверждения остальные сеансы будут завершены.</p>
          <button
            className="pc-button pc-button--primary"
            disabled={busy}
            onClick={() => run("email/confirm", { token: emailToken })}
          >
            Подтвердить адрес
          </button>
        </section>
      )}
      {codes && (
        <section className="pc-recovery-panel">
          <h3>Сохраните резервные коды</h3>
          <p>
            Каждый код работает один раз. Эти коды показываются только сейчас.
          </p>
          <div className="pc-recovery-codes">
            {codes.map((value) => (
              <code key={value}>{value}</code>
            ))}
          </div>
          <button
            type="button"
            className="pc-button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(codes.join("\n"));
                setNotice("Резервные коды скопированы");
              } catch {
                setNotice("Выделите коды и скопируйте вручную");
              }
            }}
          >
            Скопировать коды
          </button>
          <button
            type="button"
            className="pc-button pc-button--primary"
            onClick={() => setCodes(null)}
          >
            Я сохранил коды
          </button>
        </section>
      )}
      <section className="pc-setting-tile">
        <div className="pc-setting-tile__title">
          <ProfileIcon name="mail" />
          <h3>Электронная почта</h3>
          <span
            className={`pc-access-badge ${auth.user.emailVerified ? "is-available" : ""}`}
          >
            {auth.user.emailVerified ? "Подтверждена" : "Не подтверждена"}
          </span>
        </div>
        <strong className="pc-account-email">
          {security?.email || auth.user.email}
        </strong>
        <p>Для входа, восстановления и уведомлений о безопасности.</p>
        {security?.pendingEmail && (
          <p>Ожидает подтверждения: {security.pendingEmail}</p>
        )}
        <button
          type="button"
          className="pc-button"
          disabled={!security?.emailDelivery || busy}
          onClick={() => open("email")}
        >
          Изменить email
        </button>
        {!security?.emailDelivery && (
          <small>Смена email появится после подключения отправки писем.</small>
        )}
        {!auth.user.emailVerified && security?.emailDelivery && (
          <button
            type="button"
            className="pc-text-button"
            onClick={async () => {
              try {
                await auth.resendVerification();
                setNotice("Письмо отправлено");
              } catch (error) {
                setError(error.message);
              }
            }}
          >
            Подтвердить почту
          </button>
        )}
        {section === "email" && (
          <form
            className="pc-setting-form"
            onSubmit={(event) => {
              event.preventDefault();
              run("email", { email });
            }}
          >
            <label className="pc-field">
              Новый email
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                autoComplete="email"
              />
            </label>
            {credentials}
            <button className="pc-button pc-button--primary" disabled={busy}>
              Отправить подтверждение
            </button>
          </form>
        )}
      </section>
      <section className="pc-setting-tile">
        <div className="pc-setting-tile__title">
          <ProfileIcon name="lock" />
          <h3>Пароль</h3>
        </div>
        <p>
          {security?.hasPassword
            ? "Надёжный пароль защищает вход в аккаунт."
            : "Вы входите через связанный сервис. Можно добавить пароль."}
        </p>
        <button
          type="button"
          className="pc-button"
          disabled={!security || busy}
          onClick={() => open("password")}
        >
          {security?.hasPassword ? "Изменить пароль" : "Добавить пароль"}
        </button>
        {security?.emailDelivery && (
          <button
            type="button"
            className="pc-text-button"
            onClick={async () => {
              try {
                await auth.forgotPassword(auth.user.email);
                setNotice("Письмо для восстановления отправлено");
              } catch (error) {
                setError(error.message);
              }
            }}
          >
            Забыли пароль?
          </button>
        )}
        {section === "password" && (
          <form
            className="pc-setting-form"
            onSubmit={(event) => {
              event.preventDefault();
              if (newPassword !== confirmation) {
                setError("Пароли не совпадают");
                return;
              }
              run("password", { newPassword });
            }}
          >
            {credentials}
            <label className="pc-field">
              Новый пароль
              <input
                type="password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                autoComplete="new-password"
                minLength={8}
                maxLength={128}
                required
              />
            </label>
            <label className="pc-field">
              Повторите новый пароль
              <input
                type="password"
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                autoComplete="new-password"
                required
              />
            </label>
            <p className="pc-hint">
              От 8 символов. Остальные сеансы будут завершены.
            </p>
            <button className="pc-button pc-button--primary" disabled={busy}>
              Сохранить пароль
            </button>
          </form>
        )}
      </section>
      <section className="pc-setting-tile pc-setting-tile--security">
        <div className="pc-setting-tile__title">
          <ProfileIcon name="shield" />
          <h3>Двухфакторная защита</h3>
          <span
            className={`pc-access-badge ${security?.totpEnabled ? "is-available" : ""}`}
          >
            {security?.totpEnabled ? "Включена" : "Не включена"}
          </span>
        </div>
        <p>
          Одноразовый код из Google Authenticator, 2FAS, Aegis или другого
          приложения с TOTP.
        </p>
        {security?.totpEnabled && (
          <small>
            Резервных кодов осталось: {security.recoveryCodesRemaining}
          </small>
        )}
        <div className="pc-row">
          <button
            type="button"
            className="pc-button"
            disabled={!security || busy}
            onClick={() => open(security.totpEnabled ? "disable" : "totp")}
          >
            {security?.totpEnabled ? "Отключить защиту" : "Настроить защиту"}
          </button>
          {security?.totpEnabled && (
            <button
              type="button"
              className="pc-button"
              disabled={busy}
              onClick={() => open("recovery")}
            >
              Новые резервные коды
            </button>
          )}
        </div>
        {["totp", "disable", "recovery"].includes(section) && (
          <form
            className="pc-setting-form"
            onSubmit={(event) => {
              event.preventDefault();
              run(
                section === "totp"
                  ? setup
                    ? "totp/enable"
                    : "totp/setup"
                  : `totp/${section}`,
              );
            }}
          >
            {credentials}
            {setup && (
              <div className="pc-totp-setup">
                <img
                  src={setup.qr}
                  alt="QR-код для приложения-аутентификатора"
                  width="224"
                  height="224"
                />
                <div>
                  <p>Отсканируйте QR-код или введите ключ вручную.</p>
                  <code>{setup.secret}</code>
                  <label className="pc-field">
                    Код из приложения
                    <input
                      value={code}
                      onChange={(event) => setCode(event.target.value)}
                      autoComplete="one-time-code"
                      inputMode="numeric"
                      pattern="[0-9]{6}"
                      maxLength={6}
                      required
                    />
                  </label>
                </div>
              </div>
            )}
            <button className="pc-button pc-button--primary" disabled={busy}>
              {busy
                ? "Проверяем…"
                : section === "totp"
                  ? setup
                    ? "Включить защиту"
                    : "Продолжить настройку"
                  : section === "disable"
                    ? "Подтвердить отключение"
                    : "Обновить резервные коды"}
            </button>
          </form>
        )}
      </section>
      <section className="pc-setting-tile">
        <div className="pc-setting-tile__title">
          <ProfileIcon name="discord" />
          <h3>Discord</h3>
          <span className="pc-access-badge">
            {security?.discordLinked ? "Связан со входом" : "Контакт профиля"}
          </span>
        </div>
        <p>
          Имя для связи отображается в профиле. ID связанного аккаунта
          подтверждается через Discord.
        </p>
        <form
          className="pc-setting-form"
          onSubmit={async (event) => {
            event.preventDefault();
            setError("");
            try {
              await auth.updateProfile({
                discordUsername: discord.trim().replace(/^@/, ""),
              });
              setNotice("Контакт Discord сохранён");
            } catch (error) {
              setError(error.message);
            }
          }}
        >
          <label className="pc-field">
            Имя пользователя Discord
            <input
              value={discord}
              onChange={(event) => setDiscord(event.target.value)}
              placeholder="username"
              maxLength={32}
              autoComplete="off"
            />
          </label>
          {profile?.discordId && (
            <div className="pc-integration-id">
              <span>Discord ID</span>
              <code>{profile.discordId}</code>
            </div>
          )}
          <button className="pc-button" type="submit">
            Сохранить контакт
          </button>
        </form>
      </section>
      <section className="pc-setting-tile">
        <div className="pc-setting-tile__title">
          <ProfileIcon name="user" />
          <h3>Способы входа</h3>
        </div>
        <p>Сервисы, через которые можно войти в PartyChaos.</p>
        {["google", "discord"].map((provider) => (
          <div className="pc-login-provider" key={provider}>
            <strong>{provider === "google" ? "Google" : "Discord"}</strong>
            <span>
              {security?.[`${provider}Linked`] ? "Подключён" : "Не подключён"}
            </span>
          </div>
        ))}
        <small>
          Связь с новым сервисом подтверждается при входе через него с той же
          подтверждённой почтой.
        </small>
      </section>
    </div>
  );
}
