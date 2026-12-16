import signals from "./catalogSignal.json";
import frames from "./catalogFrame.json";
import { pageSizes } from "./workshopPageSizes";

export const WORKSHOP_CATALOG = [...signals, ...frames];
export const workshopAssets = Object.fromEntries(WORKSHOP_CATALOG.map(asset => {
  const fit = Math.min(1, 280 / Math.max(asset.width, asset.height));
  return [asset.id, { ...asset, width: asset.width * fit, height: asset.height * fit }];
}));

// The contact sheet is itself an editable project, with one real layer per asset.
export function workshopAtlasParts() {
  const order = ["Панели", "Рамки", "Кольца", "Знаки", "Стрелки", "Индикаторы", "Линии"];
  const entries = order.flatMap(category => WORKSHOP_CATALOG.filter(asset => asset.category === category));
  function cell(asset, index, frame, columns, margin, inset) {
    const rows = Math.ceil(entries.length / columns);
    const cellW = (frame.w - 2*margin)/columns, cellH = (frame.h - 2*margin)/rows;
    const fit = Math.min((cellW - inset)/asset.width, (cellH - inset)/asset.height);
    const width = asset.width * fit, height = asset.height * fit;
    return { x: Math.round(margin + (index % columns)*cellW + (cellW-width)/2),
      y: Math.round(margin + Math.floor(index/columns)*cellH + (cellH-height)/2), width, height };
  }
  return entries.map((asset, i) => ({ id: asset.id, type: asset.id, anchor:"top-left", scale:1, rotation:0, flip:false,
    ...cell(asset,i,pageSizes.desktop,10,14,13), mobile:cell(asset,i,pageSizes.mobile,6,5,6) }));
}
