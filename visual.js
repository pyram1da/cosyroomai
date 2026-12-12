'use strict';

const strokes = {
  walk:'M16 4a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM6 13l1-4 5-2 4 5h4m-8-5-2 7 5 3 1 5m-6-8-2 5-4 2',
  undo:'M9 5 3 11l6 6M4 11h10q6 0 6 6v2',
  redo:'m15 5 6 6-6 6m5-6H10q-6 0-6 6v2',
  compare:'M3 5h7v14H3zM14 5h7v14h-7z',
  minus:'M5 12h14',
  home:'M3 11l9-8 9 8v9h-6v-6H9v6H3Z',
  share:'M12 16V3m-5 5 5-5 5 5M5 12H3v9h18v-9h-2',
  folder:'M3 7V5a1 1 0 0 1 1-1h5l3 3h8a1 1 0 0 1 1 1v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Zm0 3h18',
  pen:'m4 16 12-12a2.8 2.8 0 0 1 4 4L8 20l-5 1zM14 6l4 4',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM9 9a3 3 0 1 1 5 2.2c-1 .9-2 1-2 2.8m0 3h.01',
  check:'m4 12 5 5L20 6',
  close:'m6 6 12 12M6 18 18 6',
  add:'M5 12h14M12 5v14',
  up:'M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4M7 9l5-5 5 5m-5-5v12',
  expand:'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',
  image:'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM3 17l5-5 4 4 4-5 5 6M10 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0Z',
  bed:'M2 19V9m20 10v-6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v3h20M4 11V6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v5M7 11V9h3v2m4 0V9h3v2',
  sofa:'M4 11V7a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v4M5 18v2m14-2v2M2 16v-4a2 2 0 1 1 4 0v2h12v-2a2 2 0 1 1 4 0v4a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2Z',
  next:'M4 12h16m-6-6 6 6-6 6',back:'M20 12H4m6-6-6 6 6 6',
  chevron:'M9 5l7 7-7 7',
  ruler:'M3 17 17 3l4 4L7 21zM7 13l2 2m1-5 2 2m1-5 2 2',
  lock:'M6 10h12a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1ZM8 10V7a4 4 0 0 1 8 0v3m-4 4v3',
  pin:'M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 0 1 14 0Zm-4 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  door:'M2 21h20M5 21V4h14v17M5 4l10-2v20L5 21m7-8v-2',
  turn:'M3 10a9 9 0 1 1 2 8M3 4v6h6',
  save:'M6 3h12v18l-6-4-6 4z',
  swap:'M3 8h17l-4-4M21 16H4l4 4',
  cross:'M12 2v20M2 12h20m-13-7 3-3 3 3M5 9l-3 3 3 3m14-6 3 3-3 3m-10 4 3 3 3-3',
  link:'M10 5H4v15h15v-6M9 15 21 3m-8 0h8v8',
  down:'M4 15v5h16v-5M7 10l5 5 5-5m-5 5V3',
  print:'M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v7H6Z',
  bin:'M3 6h18m-15 0 1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7',
  sparkle:'M10 3Q11 12 19 13Q11 14 10 22Q9 14 1 13Q9 12 10 3ZM19 2v6m-3-3h6'
};
function icon(key) {
  return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${strokes[key]}"/></svg>`;
}

// Small catalogue illustrations share the swatches and shapes used on the plan.
function productPicture(item) {
  const shape = {
    sofa:'<rect x="13" y="15" rx="6" width="54" height="24"/><path d="M40 16v16"/><rect x="11" y="31" width="58" height="13" rx="4"/><rect x="8" y="25" width="9" height="19" rx="4"/><rect x="63" y="25" width="9" height="19" rx="4"/>',
    chair:'<rect x="23" y="10" width="34" height="31" rx="10"/><rect x="21" y="31" width="38" height="13" rx="4"/><rect x="18" y="25" width="9" height="19" rx="4"/><rect x="53" y="25" width="9" height="19" rx="4"/>',
    bed:'<rect x="18" y="10" width="44" height="26" rx="4"/><path d="M18 22h44l7 16H11Z" fill="#f3efe9"/><rect x="21" y="18" width="17" height="8" fill="white" rx="3"/><rect x="42" y="18" width="17" height="8" fill="white" rx="3"/><path d="M15 29h50l4 9H11Z"/><rect x="11" y="37" width="58" height="7" rx="2"/>',
    desk:'<rect x="13" y="18" width="54" height="5" rx="1"/><path d="M18 23v25h3V23Zm41 0v25h3V23Z"/><rect x="44" y="23" width="15" height="8"/><path d="M49 27h5"/>',
    shelf:'<rect x="23" y="6" width="34" height="43"/><path fill="#faf6ee" d="M26 9h28v10H26zm0 13h28v10H26zm0 13h28v11H26Z"/><path d="M29 12v7m3-8v8m2-8 4 8m5 7v6m3-7v7m3-7v7"/>',
    lamp:'<path d="M40 19v27m-9 2q9-4 18 0Z"/><path d="M32 6h16l6 17H26Z"/>'
  }[item.kind];
  return `<svg class="product-img" viewBox="0 0 80 56" aria-hidden="true"><ellipse cx="40" cy="49" rx="32" ry="3" fill="#312511" opacity=".09"/><g stroke="#493b30" stroke-width="1.15" stroke-linejoin="round" fill="${item.color}">${['sofa','bed','chair'].includes(item.kind)?'<path d="M26 42v6m28-6v6" stroke-width="3"/>':''}${shape}</g></svg>`;
}

function footprint(item) {
  const details = {
    bed:'<path d="M0 26h100M0 36h100"/><rect x="7" y="5" width="41" height="17" rx="5"/><rect x="52" y="5" width="41" height="17" rx="5"/>',
    sofa:'<rect x="9" y="22" width="82" height="73" rx="5"/><path d="M50 22v73M0 22h100"/>',
    shelf:'<path d="M5 15h90v70H5ZM25 15v70m25-70v70m25-70v70"/>',
    desk:'<path d="M0 84h100M72 84V0"/><rect x="15" y="20" width="35" height="40" rx="3"/>',
    lamp:'<circle cx="50" cy="50" r="44"/><circle cx="50" cy="50" r="11"/>',
    chair:'<rect x="14" y="20" width="72" height="75" rx="12"/><path d="M0 25h100"/>'
  }[item.kind];
  return `<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><g fill="#fff" fill-opacity=".26" stroke="#382a20" stroke-opacity=".48" stroke-width="1.5" transform="${item.rotated?'rotate(90 50 50)':''}">${details}</g></svg>`;
}
