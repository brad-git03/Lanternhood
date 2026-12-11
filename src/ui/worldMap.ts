import atlasArt from '../../assets/ui/world-map/world-1.png?url';
import { DUNGEON_NAME } from '../sim/dungeon';
import { HOME_NAME } from '../sim/home';
import { MAP_NAMES } from '../sim/overworld';
import type { Location } from './overworld';

const kindLabels = { home: 'Home', town: 'Town', wilds: 'Outdoor area', dungeon: 'Dungeon' };
type Destination = {
  kind: keyof typeof kindLabels;
  x: number;
  y: number;
  outline: string;
  description: string;
};

// Labels use percentages. Outlines trace the original 1536 × 1024 artwork.
const worldOne = {
  name: 'World 1',
  art: atlasArt,
  destinations: {
    home: {
      kind: 'home', x: 38.5, y: 57.1,
      outline: 'M473 538 L500 526 L543 519 L560 510 L575 490 L583 499 L603 499 L610 507 L630 514 L640 505 L648 520 L666 526 L678 535 L688 537 L714 550 L708 559 L687 553 L688 569 L652 578 L614 576 L577 564 L536 565 L536 577 L497 571 L472 558 Z',
      description: 'Your homestead and builder grounds.',
    },
    town: {
      kind: 'town', x: 50.4, y: 45.3,
      outline: 'M617 348 L627 341 L633 318 L646 333 L660 331 L674 318 L681 326 L691 326 L701 342 L713 337 L730 337 L741 348 L750 332 L764 343 L776 344 L784 335 L805 344 L814 321 L828 329 L834 342 L839 310 L852 281 L867 308 L868 350 L884 340 L889 324 L905 337 L916 329 L928 355 L941 354 L941 382 L929 401 L912 410 L873 422 L816 429 L792 430 L796 462 L827 463 L859 470 L870 480 L864 510 L846 519 L800 518 L778 514 L741 520 L708 518 L686 507 L682 476 L707 466 L752 461 L756 426 L715 425 L675 418 L648 413 L624 402 L615 385 Z',
      description: 'A walled river town with farms, work lots, and a stone bridge.',
    },
    forest: {
      kind: 'wilds', x: 18.5, y: 31.8,
      outline: 'M17 211 L23 184 L10 164 L40 148 L67 143 L83 118 L107 106 L147 113 L166 99 L200 98 L235 114 L278 114 L302 130 L325 153 L353 151 L379 169 L418 165 L447 185 L465 215 L472 249 L488 271 L482 295 L474 312 L482 337 L473 370 L447 394 L415 409 L381 415 L352 411 L321 425 L287 417 L275 401 L244 398 L213 381 L193 382 L177 364 L144 353 L114 350 L89 330 L53 322 L42 294 L27 283 L32 259 L17 247 Z',
      description: 'Deep evergreen woods and winding forest trails.',
    },
    fields: {
      kind: 'wilds', x: 63.5, y: 55.1,
      outline: 'M757 550 L783 534 L831 529 L869 512 L909 507 L952 488 L993 470 L1039 484 L1078 482 L1129 493 L1156 505 L1191 511 L1213 538 L1199 571 L1167 598 L1131 605 L1092 616 L1060 610 L1031 621 L985 628 L950 622 L920 619 L876 632 L848 629 L819 601 L787 610 L754 598 L745 574 Z',
      description: 'Open meadows, scattered woods, and roaming monsters.',
    },
    steppe: {
      kind: 'wilds', x: 35, y: 84.4,
      outline: 'M344 741 L382 745 L411 734 L426 718 L413 699 L431 673 L471 660 L505 665 L533 681 L585 685 L619 697 L651 692 L687 704 L704 728 L705 754 L722 778 L743 794 L749 827 L690 854 L668 872 L625 875 L598 900 L552 907 L502 895 L461 907 L414 903 L394 886 L359 878 L339 852 L323 828 L325 787 Z',
      description: 'Sun-baked savanna, sandstone ruins, and roaming monsters.',
    },
    steppetown: {
      kind: 'town', x: 16.4, y: 71.8,
      outline: 'M89 646 L105 646 L108 625 L119 614 L130 624 L141 622 L154 609 L165 612 L180 607 L189 573 L200 571 L200 606 L213 604 L223 612 L238 590 L246 599 L256 612 L271 595 L269 583 L279 581 L288 589 L304 590 L319 608 L313 624 L339 623 L354 628 L360 645 L350 655 L371 651 L383 659 L387 674 L370 674 L363 702 L353 714 L318 715 L302 721 L267 714 L227 724 L196 720 L171 728 L136 720 L119 708 L104 699 L96 682 Z',
      description: 'A walled desert town with a market, oases, and farms.',
    },
    mirewood: {
      kind: 'wilds', x: 83, y: 40.7,
      outline: 'M1015 343 L1022 303 L1047 280 L1083 272 L1110 253 L1147 255 L1176 244 L1220 224 L1260 226 L1290 211 L1311 229 L1348 232 L1372 253 L1414 258 L1448 273 L1466 289 L1492 296 L1507 330 L1494 351 L1515 372 L1528 401 L1504 421 L1504 450 L1463 464 L1434 471 L1388 481 L1350 491 L1315 510 L1280 499 L1251 479 L1224 477 L1187 468 L1153 449 L1117 446 L1081 429 L1050 407 L1031 381 Z',
      description: 'A swamp forest with wooden boardwalks through the bog.',
    },
    frostveil: {
      kind: 'wilds', x: 76.6, y: 18,
      outline: 'M964 87 L988 71 L1028 77 L1055 57 L1093 54 L1118 46 L1153 51 L1183 36 L1217 49 L1244 46 L1261 64 L1317 65 L1345 79 L1395 85 L1434 105 L1464 134 L1472 164 L1445 178 L1410 188 L1379 215 L1349 218 L1326 214 L1291 202 L1266 220 L1232 218 L1203 227 L1178 235 L1136 237 L1107 219 L1074 229 L1053 211 L1016 214 L991 193 L973 170 L960 153 L971 132 Z',
      description: 'Frozen tundra, snow-laden pines, and ice lakes.',
    },
    frostveiltown: {
      kind: 'town', x: 52, y: 17.2,
      outline: 'M649 76 L657 69 L670 72 L684 65 L705 60 L719 45 L736 55 L746 54 L753 36 L761 44 L777 39 L786 50 L806 48 L815 31 L825 5 L835 27 L844 48 L865 51 L886 48 L891 64 L910 62 L923 74 L936 75 L941 95 L936 110 L923 114 L917 144 L892 152 L863 154 L834 151 L811 155 L785 152 L755 154 L727 151 L703 153 L679 147 L663 135 L648 110 Z',
      description: 'A walled winter town with a market plaza and snowy lanes.',
    },
    crypt: {
      kind: 'dungeon', x: 60, y: 76.2,
      outline: 'M744 686 L760 677 L777 674 L785 639 L799 649 L805 627 L820 603 L834 639 L839 649 L846 635 L863 643 L873 655 L882 644 L901 633 L920 631 L936 643 L947 652 L960 656 L967 670 L984 660 L997 666 L1003 647 L1012 644 L1021 673 L1039 681 L1052 680 L1056 703 L1071 710 L1072 745 L1060 766 L1030 775 L1004 795 L967 793 L947 809 L921 803 L888 805 L860 795 L829 786 L810 771 L785 765 L763 749 L748 722 Z',
      description: 'A ten-level dungeon with crystal mining after a clear.',
    },
  } satisfies Record<Exclude<Location, 'bossraid' | 'guildwar' | 'dummytest' | 'battlearena'>, Destination>,
};
type AtlasLocation = keyof typeof worldOne.destinations;
const destinations = (Object.keys(worldOne.destinations) as AtlasLocation[]).map((id) => ({
  id,
  name: id === 'home' ? HOME_NAME : id === 'crypt' ? DUNGEON_NAME : MAP_NAMES[id],
  ...worldOne.destinations[id],
}));
const zoomLevels = [1, 1.5, 2, 3];

export function mountWorldMap(
  root: HTMLElement,
  opener: HTMLButtonElement,
  getLocation: () => Location,
  onTravel: (id: Location) => void,
) {
  const dialog = document.createElement('dialog');
  dialog.id = 'travel-modal';
  dialog.className = 'world-map-dialog';
  dialog.setAttribute('aria-labelledby', 'travel-title');
  dialog.innerHTML = `
    <header class="world-map-header">
      <h2 id="travel-title">World Map <span>· ${worldOne.name}</span></h2>
      <div class="world-map-header-actions">
        <div class="world-map-switch" role="group" aria-label="World map view">
          <button type="button" data-view="map" aria-controls="world-atlas-view" aria-pressed="true" autofocus>Map</button>
          <button type="button" data-view="list" aria-controls="world-destination-list" aria-pressed="false">Destinations</button>
        </div>
        <button type="button" id="travel-dummy-test">Dummy Test</button>
        <button type="button" id="travel-close">Close</button>
      </div>
    </header>
    <div class="world-map-body">
      <div class="world-map-content">
        <div id="world-atlas-view">
          <div class="world-map-viewport" role="group" aria-label="World 1 atlas" tabindex="0">
            <div class="world-map-art">
              <img src="${worldOne.art}" width="1536" height="1024" draggable="false" loading="lazy" alt="">
              <svg class="world-map-regions" viewBox="0 0 1536 1024" xmlns="http://www.w3.org/2000/svg">
                <defs>
                  <image id="world-map-highlight-art" width="1536" height="1024" />
                  ${destinations.map(({ id, outline }) => `
                    <clipPath id="world-map-clip-${id}"><path d="${outline}" /></clipPath>`).join('')}
                </defs>
                ${destinations.map(({ id, name, kind, outline }) => `
                  <g class="world-map-site">
                    <g class="world-map-cutout" clip-path="url(#world-map-clip-${id})" aria-hidden="true">
                      <use href="#world-map-highlight-art" />
                    </g>
                    <path class="world-map-region" d="${outline}" data-destination="${id}"
                      role="button" tabindex="0" aria-label="${name}, ${kindLabels[kind]}" />
                  </g>`).join('')}
              </svg>
              ${destinations.map(({ id, name, kind, x, y }) => `
                <span class="world-map-label" data-label-for="${id}" data-kind="${kind}"
                  style="--label-x:${x}%;--label-y:${y}%" aria-hidden="true">
                  <span class="world-map-label-name">${name}</span>
                  <span class="world-map-label-here">You are here</span>
                </span>`).join('')}
            </div>
          </div>
          <div class="world-map-tools" role="group" aria-label="Atlas zoom">
            <button type="button" data-zoom="out" aria-label="Zoom out">−</button>
            <button type="button" data-zoom="in" aria-label="Zoom in">+</button>
            <button type="button" data-zoom="fit">Fit map</button>
            <output class="world-map-scale" aria-label="Atlas zoom level">100%</output>
          </div>
        </div>
        <div id="world-destination-list" class="world-map-list" role="group" aria-label="Destinations" hidden>
          ${destinations.map(({ id, name, kind }) => `
            <button type="button" class="world-map-row" data-destination="${id}" data-kind="${kind}">
              <span class="world-map-pin-symbol" aria-hidden="true"></span>
              <span><strong>${name}</strong><small>${kindLabels[kind]}</small></span>
            </button>`).join('')}
        </div>
      </div>
      <aside class="world-map-detail" aria-label="Selected destination">
        <div class="world-map-detail-text" aria-live="polite">
          <span class="world-map-kind"></span>
          <h3></h3>
          <p></p>
        </div>
        <button type="button" class="world-map-travel"></button>
      </aside>
    </div>`;
  root.append(dialog);
  opener.setAttribute('aria-controls', dialog.id);

  const find = <T extends HTMLElement>(selector: string) => dialog.querySelector<T>(selector)!;
  const mapView = find('#world-atlas-view');
  const listView = find('#world-destination-list');
  const viewport = find('.world-map-viewport');
  const art = find('.world-map-art');
  const highlightArt = dialog.querySelector<SVGImageElement>('#world-map-highlight-art')!;
  const mapToggle = find<HTMLButtonElement>('[data-view="map"]');
  const listToggle = find<HTMLButtonElement>('[data-view="list"]');
  const zoomIn = find<HTMLButtonElement>('[data-zoom="in"]');
  const zoomOut = find<HTMLButtonElement>('[data-zoom="out"]');
  const fit = find<HTMLButtonElement>('[data-zoom="fit"]');
  const scale = find<HTMLOutputElement>('.world-map-scale');
  const travel = find<HTMLButtonElement>('.world-map-travel');
  const detail = find('.world-map-detail-text');
  const kind = find('.world-map-kind');
  const title = find('.world-map-detail h3');
  const description = find('.world-map-detail p');
  const regions = [...dialog.querySelectorAll<SVGPathElement>('.world-map-region')];
  const buttons = [...dialog.querySelectorAll<HTMLButtonElement>('.world-map-row'), ...regions];
  const labels = [...dialog.querySelectorAll<HTMLElement>('[data-label-for]')];

  const defaultSelection = (): AtlasLocation => {
    const current = getLocation();
    return current === 'bossraid' || current === 'guildwar' || current === 'dummytest' || current === 'battlearena' ? 'home' : current;
  };
  let selected = defaultSelection();
  let shownLocation: Location | undefined;
  let zoomIndex = 0;
  let drag: { id: number; x: number; y: number; left: number; top: number } | undefined;

  function renderSelection(): void {
    const destination = destinations.find(({ id }) => id === selected)!;
    const current = getLocation();
    shownLocation = current;
    for (const button of buttons) {
      const id = button.dataset.destination;
      button.setAttribute('aria-pressed', String(id === selected));
      button.setAttribute('aria-current', id === current ? 'location' : 'false');
    }
    for (const label of labels) {
      label.toggleAttribute('data-selected', label.dataset.labelFor === selected);
      label.toggleAttribute('data-current', label.dataset.labelFor === current);
    }
    detail.dataset.kind = destination.kind;
    kind.textContent = destination.id === current ? `${kindLabels[destination.kind]} · You are here` : kindLabels[destination.kind];
    title.textContent = destination.name;
    description.textContent = destination.description;
    travel.disabled = destination.id === current;
    travel.textContent = travel.disabled ? 'Currently here' : `Travel to ${destination.name}`;
  }

  function showView(view: 'map' | 'list'): void {
    const showMap = view === 'map';
    mapToggle.setAttribute('aria-pressed', String(showMap));
    listToggle.setAttribute('aria-pressed', String(!showMap));
    mapView.hidden = !showMap;
    listView.hidden = showMap;
  }

  function setZoom(index: number): void {
    const centerX = (viewport.scrollLeft + viewport.clientWidth / 2) / Math.max(1, art.offsetWidth);
    const centerY = (viewport.scrollTop + viewport.clientHeight / 2) / Math.max(1, art.offsetHeight);
    zoomIndex = index;
    const zoom = zoomLevels[index];
    art.style.width = `${zoom * 100}%`;
    viewport.classList.toggle('is-zoomed', index > 0);
    viewport.scrollLeft = index ? centerX * art.offsetWidth - viewport.clientWidth / 2 : 0;
    viewport.scrollTop = index ? centerY * art.offsetHeight - viewport.clientHeight / 2 : 0;
    zoomOut.setAttribute('aria-disabled', String(index === 0));
    zoomIn.setAttribute('aria-disabled', String(index === zoomLevels.length - 1));
    fit.setAttribute('aria-disabled', String(index === 0));
    scale.value = `${zoom * 100}%`;
  }

  viewport.addEventListener('pointerdown', (event) => {
    if (!zoomIndex || event.pointerType !== 'mouse' || event.button !== 0) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, left: viewport.scrollLeft, top: viewport.scrollTop };
  });
  viewport.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!viewport.hasPointerCapture(event.pointerId)) {
      if (Math.hypot(dx, dy) < 5) return;
      viewport.setPointerCapture(event.pointerId);
      viewport.classList.add('is-dragging');
    }
    viewport.scrollLeft = drag.left - dx;
    viewport.scrollTop = drag.top - dy;
  });
  function endDrag(): void {
    drag = undefined;
    viewport.classList.remove('is-dragging');
  }
  viewport.addEventListener('pointerleave', () => {
    if (drag && !viewport.hasPointerCapture(drag.id)) endDrag();
  });
  viewport.addEventListener('pointerup', endDrag);
  viewport.addEventListener('pointercancel', endDrag);
  viewport.addEventListener('lostpointercapture', endDrag);

  mapToggle.addEventListener('click', () => showView('map'));
  listToggle.addEventListener('click', () => showView('list'));
  zoomIn.addEventListener('click', () => {
    if (zoomIndex < zoomLevels.length - 1) setZoom(zoomIndex + 1);
  });
  zoomOut.addEventListener('click', () => {
    if (zoomIndex > 0) setZoom(zoomIndex - 1);
  });
  fit.addEventListener('click', () => setZoom(0));
  function selectLocation(id: AtlasLocation): void {
    selected = id;
    renderSelection();
  }

  for (const button of buttons) {
    button.addEventListener('click', () => selectLocation(button.dataset.destination as AtlasLocation));
  }
  for (const region of regions) {
    region.addEventListener('keydown', (event) => {
      if (event.key === ' ') event.preventDefault();
      if (event.key === 'Enter' && !event.repeat) selectLocation(region.dataset.destination as AtlasLocation);
    });
    region.addEventListener('keyup', (event) => {
      if (event.key === ' ') selectLocation(region.dataset.destination as AtlasLocation);
    });
  }

  function open() {
    if (dialog.open) return;
    selected = defaultSelection();
    showView('map');
    renderSelection();
    highlightArt.setAttribute('href', worldOne.art);
    dialog.showModal();
    setZoom(0);
  }
  opener.addEventListener('click', open);
  find('#travel-close').addEventListener('click', () => dialog.close());
  find('#travel-dummy-test').addEventListener('click', () => {
    dialog.close();
    if (getLocation() !== 'dummytest') onTravel('dummytest');
  });
  travel.addEventListener('click', () => {
    if (selected === getLocation()) return;
    // Close synchronously so the loading screen can take focus.
    dialog.close();
    onTravel(selected);
  });

  return {
    open,
    dialogId: dialog.id,
    refresh() {
      if (dialog.open && shownLocation !== getLocation()) renderSelection();
    },
  };
}
