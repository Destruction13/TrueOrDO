import { useId } from "react";
import "./AliasDifficultyPicker.css";

const levels = [
  { value: "easy", title: "Лёгкий", description: "Знакомые предметы и повседневные слова." },
  { value: "normal", title: "Средний", description: "Больше понятий и неожиданных ассоциаций." },
  { value: "hard", title: "Сложный", description: "Редкие слова и специальные термины." },
];

export const difficultyNames = Object.fromEntries(levels.map(({ value, title }) => [value, title]));

export const difficultyDescriptions = Object.fromEntries(levels.map(({ value, description }) => [value, description]));

// Reserve enough source pixels for a landscape illustration cropped into a tall card.
const artSizes = {
  card: "(max-width: 620px) 160px, clamp(275px, calc(64.5vw - 177px), 460px)",
  hero: "(max-width: 560px) max(390px, 90vw), (max-width: 950px) 92vw, clamp(520px, calc(88vw - 320px), 880px)",
};

function recoverArt({ currentTarget: image }) {
  if (image.srcset && image.currentSrc.endsWith("-1536.webp")) {
    image.removeAttribute("srcset");
  } else {
    image.hidden = true;
  }
}

export function difficultyArt(value, placement) {
  const level = Object.hasOwn(difficultyNames, value) ? value : "normal";
  const base = `/alias-art/${level}`;
  return {
    src: `${base}.webp`,
    srcSet: `${base}.webp 800w, ${base}-1536.webp 1536w`,
    sizes: artSizes[placement],
    width: 1536,
    height: 1024,
    onError: recoverArt,
    onLoad: ({ currentTarget: image }) => { image.hidden = false; },
  };
}

export default function AliasDifficultyPicker({ value, onChange, disabled = false, selectedRef }) {
  const group = useId();
  return (
    <fieldset className="d10-difficulty" disabled={disabled}>
      <legend>Сложность слов</legend>
      <div className="d10-difficulty__cards">
        {levels.map((level) => (
          <label key={level.value} className="d10-difficulty__option" data-level={level.value}>
            <input type="radio" name={group} value={level.value}
              ref={level.value === value ? selectedRef : undefined}
              checked={value === level.value} onChange={() => onChange(level.value)} />
            <span className="d10-difficulty__poster">
              <span className="d10-difficulty__image">
                <img {...difficultyArt(level.value, "card")} alt="" />
              </span>
              <span className="d10-difficulty__text">
                <strong>{level.title}</strong>
                <span>{level.description}</span>
              </span>
              <span aria-hidden="true" className="d10-difficulty__mark" />
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
