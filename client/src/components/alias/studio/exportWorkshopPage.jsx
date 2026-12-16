import { RoninDrawing } from "../d10/RoninHardware";
import { roninPartSpec, workshopViewPart } from "../d10/roninLayout";
import { pageSizes } from "./workshopPageSizes";

export async function downloadWorkshopPage(parts) {
  const { renderToStaticMarkup } = await import("react-dom/server");
  const artwork = new Map(parts.map(p => [p.type, roninPartSpec(p).src]).filter(([,src]) => src));
  const embedded = Object.fromEntries(await Promise.all([...artwork].map(async ([type, src]) => {
    const response = await fetch(src);
    if (!response.ok) throw new Error("Не удалось загрузить векторную деталь");
    const svg = await response.text();
    if (!svg.includes("<svg")) throw new Error("Файл детали недоступен");
    return [type, "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg)];
  })));
  const markup = renderToStaticMarkup(<main>
    {Object.entries(pageSizes).map(([device, frame]) =>
      <svg className={device} key={device} viewBox={`0 0 ${frame.w} ${frame.h}`}
        xmlns="http://www.w3.org/2000/svg" aria-label="Макет страницы">
        <RoninDrawing parts={parts.map(p => workshopViewPart(p,frame))} frame={frame} embedded={embedded} links/>
      </svg>)}
  </main>);
  const style = "html,body{margin:0;min-height:100%;background:#0b1016;color:#f0e9df}main{max-width:1200px;margin:auto}main>svg{display:block;width:100%;height:auto}.mobile{display:none}a:focus-visible{outline:2px solid #fff}@media(max-width:600px){.desktop{display:none}.mobile{display:block}main{max-width:390px}}";
  const contents = `<!doctype html>\n<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Моя страница</title><style>${style}</style></head><body>${markup}</body></html>\n`;
  const url = URL.createObjectURL(new Blob([contents], {type:"text/html;charset=utf-8"}));
  const link = document.createElement("a");
  link.href = url;
  link.download = "my-page.html";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
