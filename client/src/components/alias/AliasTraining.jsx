import { useLayoutEffect, useRef, useState } from "react";
import AliasIcon from "./AliasIcon";
import "./AliasTraining.css";

const lessons = ["Подсказка", "Счёт хода", "Конец круга"];
const practiceWords = ["Маяк", "Корабль", "Берег"];

function Card({ label, children, caption }) {
  return <figure className="al-training__poster">
    <div className="al-training__illustration">
      <img className="v11-training__shell" src="/alias-v11/word.webp" alt="" aria-hidden="true" />
      <div className="al-training__poster-type">
        <span><AliasIcon name="cards" size={16} />{label}</span>
        <strong>{children}</strong>
      </div>

    </div>
    <figcaption>{caption}</figcaption>
  </figure>;
}

function Feedback({ success, text }) {
  return <div className="al-training__feedback" role="status" aria-live="polite" aria-atomic="true" data-success={success}>
    {text && <><AliasIcon name={success ? "check" : "back"} size={18} /><span>{text}</span></>}
  </div>;
}

function Choice({ children, chosen, onClick }) {
  return <button type="button" className="al-training__choice" aria-pressed={chosen} onClick={onClick}>
    <span className="al-training__choice-mark" aria-hidden="true" />{children}
  </button>;
}

function ClueLesson({ answer, onAnswer }) {
  return <>
    <Card label="Карточка объясняющего" caption="Карточку видит только объясняющий. Напарники называют варианты вслух.">Маяк</Card>
    <div className="al-training__exercise">
      <h2>Как объяснить слово?</h2>
      <p>Выберите подсказку, которую можно дать напарнику.</p>
      <div className="al-training__choices" role="group" aria-label="Выберите подсказку">
        <Choice chosen={answer === "related"} onClick={() => onAnswer("related")}>«Это большой маячок»</Choice>
        <Choice chosen={answer === "description"} onClick={() => onAnswer("description")}>«Его свет помогает кораблям найти берег»</Choice>
      </div>
      <Feedback success={answer === "description"} text={answer === "description"
        ? "Верно. Вы описали назначение маяка. Так можно объяснять любое слово."
        : answer === "related" ? "У «маяка» и «маячка» общий корень. Попробуйте описать, для чего нужен этот предмет." : ""} />
      <details className="al-training__hint">
        <summary><AliasIcon name="help" size={16} />Что ещё под запретом?</summary>
        <p>Само слово, его части, однокоренные слова, буквы, слоги и перевод. Подойдут свойства, синонимы и примеры из жизни.</p>
      </details>
    </div>
  </>;
}

function ScoreLesson({ settings, marks, onMark, onRetry }) {
  const penalty = settings?.skipPenalty ?? 0;
  const total = marks.reduce((sum, mark) => sum + (mark ? 1 : penalty), 0);
  const delta = marks.at(-1) ? "+1" : penalty === -1 ? "−1" : "0";
  const done = marks.length === practiceWords.length;
  return <>
    <Card label={done ? "Итог тренировки" : `Карточка ${marks.length + 1} из ${practiceWords.length}`}
      caption={`Для хода нужны двое онлайн в одной команде. Когда все готовы, объясняющий запускает таймер${settings ? ` на ${settings.turnSeconds} с` : ""}.`}>
      {done ? "Ход сыгран" : practiceWords[marks.length]}
    </Card>
    <div className="al-training__exercise">
      <h2>Отметьте ответ</h2>
      <p>Если напарник назвал слово, засчитайте его. Трудное слово можно пропустить.</p>
      <div className="al-training__scoreboard">
        <span>Учебный счёт</span><strong>{total < 0 ? `−${-total}` : total}</strong>
      </div>
      <p className="al-training__scoring">{settings
        ? `Угадано +1. Пропуск ${penalty === -1 ? "−1" : "0"}.`
        : "Угадано +1. Здесь пропуск даёт 0. Ведущий может включить штраф −1."}</p>
      {done ? <button type="button" className="al-training__retry" onClick={onRetry}><AliasIcon name="reset" size={16} />Повторить ход</button>
        : <div className="al-training__marks">
          <button type="button" onClick={() => onMark(false)}>Пропустить</button>
          <button type="button" onClick={() => onMark(true)}>Угадано<AliasIcon name="check" size={18}/></button>
        </div>}
      <Feedback success={marks.at(-1) === true} text={marks.length
        ? `«${practiceWords[marks.length - 1]}» ${marks.at(-1) ? "угадано" : "пропущено"}. Изменение счёта ${delta}.` : ""} />
    </div>
  </>;
}

function FinishLesson({ settings, answer, onAnswer }) {
  const target = settings?.targetScore ?? 30;
  return <>
    <Card label={settings ? "Цель этой партии" : "Цель учебной партии"} caption="После сигнала команды проверяют слова и исправляют случайные нажатия. В следующем ходу объясняет другой игрок.">
      {target} <small>очк.</small>
    </Card>
    <div className="al-training__exercise">
      <h2>Кому достанется ход?</h2>
      <p>«Маяк» первым набрал {target}. Команде «Порт» ещё предстоит ход в этом круге.</p>
      <div className="al-training__choices" role="group" aria-label="Выберите исход круга">
        <Choice chosen={answer === "finish"} onClick={() => onAnswer("finish")}>Сразу объявить победителя</Choice>
        <Choice chosen={answer === "round"} onClick={() => onAnswer("round")}>Дать «Порту» доиграть круг</Choice>
      </div>
      <Feedback success={answer === "round"} text={answer === "round" ? "Верно. Сравните очки в конце круга. При равном счёте лидеры делят победу."
        : answer === "finish" ? "Рано подводить итог. У «Порта» должно быть столько же ходов. Попробуйте другой ответ." : ""} />
    </div>
  </>;
}

export default function AliasTraining({ settings, onClose, returnLabel, turnStatus }) {
  const [step, setStep] = useState(0);
  const [clue, setClue] = useState(null);
  const [marks, setMarks] = useState([]);
  const [finish, setFinish] = useState(null);
  const title = useRef(null);
  const lesson = useRef(null);
  const focusNextLesson = useRef(false);
  useLayoutEffect(() => {
    title.current.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "instant" });
  }, []);
  useLayoutEffect(() => {
    if (focusNextLesson.current) {
      lesson.current.focus();
      focusNextLesson.current = false;
    }
  }, [step]);
  function advance() {
    if (step === lessons.length - 1) { onClose(); return; }
    focusNextLesson.current = true;
    setStep(step + 1);
  }
  return <main className="al-training" aria-labelledby="al-training-title" onKeyDown={event => {
    if (event.key === "Escape") { event.preventDefault(); onClose(); }
  }}>
    <header className="al-training__mast">
      <button type="button" className="al-training__back" onClick={onClose}><AliasIcon name="back" size={18}/>{returnLabel}</button>
      {turnStatus && <span className="al-training__clock" role="timer" aria-live="off"><AliasIcon name="clock" size={15}/>{turnStatus}</span>}
      <h1 id="al-training-title" ref={title} tabIndex={-1}>Правила Alias</h1>
      <span className="al-training__progress">Шаг <b>{String(step + 1).padStart(2, "0")}</b> / 03</span>
    </header>
    <nav className="al-training__steps" aria-label="Шаги обучения">
      {lessons.map((label, index) => <button key={label} type="button" aria-current={step === index ? "step" : undefined} onClick={() => setStep(index)}>
        <span aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>{label}
      </button>)}
    </nav>
    <section className="al-training__lesson" ref={lesson} tabIndex={-1} aria-label={lessons[step]}>
      {step === 0 && <ClueLesson answer={clue} onAnswer={setClue} />}
      {step === 1 && <ScoreLesson settings={settings} marks={marks} onMark={mark =>
        setMarks(previous => previous.length < practiceWords.length ? [...previous, mark] : previous)
      } onRetry={() => setMarks([])} />}
      {step === 2 && <FinishLesson settings={settings} answer={finish} onAnswer={setFinish} />}
    </section>
    <footer className="al-training__footer">
      <button className="al-training__next" type="button" onClick={advance}>
        {step === 0 ? "К подсчёту очков" : step === 1 ? "К концу круга" : returnLabel}
        <AliasIcon name={step === 2 ? "check" : "arrow"} size={18} />
      </button>
    </footer>
  </main>;
}
