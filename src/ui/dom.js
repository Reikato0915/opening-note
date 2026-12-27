// 画面の部品を作る小さな道具。文字は必ず文字として入れ、HTMLとして解釈させない。
const SVG = 'http://www.w3.org/2000/svg';

function fill(el, props, children) {
  for (const [name, value] of Object.entries(props ?? {})) {
    if (value === undefined || value === null || value === false) continue;
    if (name.startsWith('on')) el.addEventListener(name.slice(2), value);
    else if (name === 'value' || name === 'checked') el[name] = value;
    else el.setAttribute(name, value === true ? '' : value);
  }
  el.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

export const h = (tag, props, ...children) => fill(document.createElement(tag), props, children);
export const s = (tag, props, ...children) => fill(document.createElementNS(SVG, tag), props, children);

/** 「1,234万円」の数字だけを大きく見せる */
export function amount(text, className = 'num') {
  const [, number, unit] = /^(-?[\d,.]+)(.*)$/.exec(text) ?? [null, text, ''];
  return h('span', { class: className }, number, h('small', null, unit));
}
