import Phaser from 'phaser';
import stoneFence from '../assets/maps/emberstead/pieces-detail/stone-fence.png';
import stoneFenceTurn from '../assets/maps/emberstead/pieces-detail/stone-fence-turn.png';
import terrain from '../assets/maps/lanternhold/tileset-detail.png';
import stall from '../assets/maps/lanternhold/props-detail/stall.png';
import well from '../assets/maps/lanternhold/props-detail/well.png';
import wardenWalk from '../assets/characters/lantern-warden/four-directions/lantern-warden-walk-4dir.png';
import workshopDraft from '../assets/buildings/workshop/workshop-reference-v1.png';
import workshopKit from '../assets/buildings/workshop/workshop-animation.json';
import { preloadBuildingArt, registerBuildingAnimations } from '../src/game/buildingArt';
import { TownView } from '../src/game/TownView';
import { WARDEN_ANIM } from '../src/sim/class/warden';
import { project } from '../src/sim/iso';
import { generateMap } from '../src/sim/overworld';
import { buildTown } from '../src/sim/town';

const projection = { originX: 66, originY: -65, halfW: 32, halfH: 16 };
const terrainRows = { road: 0, grass: 1, earth: 2 };
const width = 864;
const height = 480;

class WorkshopPreview extends Phaser.Scene {
  preload() {
    preloadBuildingArt(this.load);
    this.load.spritesheet('terrain', terrain, { frameWidth: 64, frameHeight: 32 });
    this.load.spritesheet('warden', wardenWalk, { frameWidth: 48, frameHeight: 48 });
    this.load.image('draft', workshopDraft);
    this.load.image('home-stone-fence', stoneFence);
    this.load.image('home-stone-fence-turn', stoneFenceTurn);
    this.load.image('map-prop-stall', stall);
    this.load.image('map-prop-well', well);
  }

  create() {
    registerBuildingAnimations(this);
    const town = buildTown();
    const workshop = town.features.find((feature) => feature.kind === 'workshop')!;
    const { gx, gy } = workshop.at;
    const center = project(projection, { gx: gx + workshop.w / 2, gy: gy + workshop.h / 2 });
    const view = new TownView(this);
    const ground = this.add.container().setDepth(-100);
    const draw = (draft: boolean) => {
      ground.removeAll(true);
      // The door faces +gx. Run the apron along that wall and south to the plaza.
      for (let y = gy; y <= gy + workshop.h; y++) {
        town.ground[y][gx + workshop.w] = draft ? 'road' : 'grass';
      }
      for (const tile of generateMap('town', 0, town).tiles) {
        if (tile.ground !== 'road' && tile.ground !== 'grass' && tile.ground !== 'earth') continue;
        const { x, y } = project(projection, { gx: tile.gx + 0.5, gy: tile.gy + 0.5 });
        if (x < -32 || x > width + 32 || y < -16 || y > height + 16) continue;
        ground.add(this.add.image(x, y, 'terrain', terrainRows[tile.ground] * 4 + tile.variant));
      }
      const visibleKinds = ['cottage', 'hall', 'workshop', 'training', 'well', 'stall', 'stone-fence', 'watchtower'];
      view.draw({
        ...town,
        lots: [],
        features: town.features.filter((feature) =>
          visibleKinds.includes(feature.kind) && (!draft || feature !== workshop)),
      }, projection);
    };

    const { frameSize, groundAnchor, pixelsPerWorldPixel } = workshopKit;
    const workshopDepth = center.y + (workshop.w + workshop.h) * projection.halfH / 2;
    const candidate = this.add.image(center.x, center.y, 'draft')
      .setOrigin(groundAnchor.x / frameSize.width, groundAnchor.y / frameSize.height)
      .setScale(1 / pixelsPerWorldPixel)
      .setDepth(workshopDepth);
    const corners = [
      { gx, gy }, { gx: gx + workshop.w, gy }, { gx: gx + workshop.w, gy: gy + workshop.h },
      { gx, gy: gy + workshop.h },
    ].map((point) => project(projection, point));
    const guide = this.add.graphics().setDepth(1000).setVisible(false);
    guide.lineStyle(2, 0xffd074).strokePoints(corners, true);
    guide.fillStyle(0xffd074).fillCircle(center.x, center.y, 3);

    const warden = this.add.sprite(0, 0, 'warden')
      .setOrigin(WARDEN_ANIM.groundAnchor.x / 48, WARDEN_ANIM.groundAnchor.y / 48);
    let elapsed = 0;
    this.events.on(Phaser.Scenes.Events.UPDATE, (_time: number, delta: number) => {
      elapsed += delta;
      const phase = (elapsed % 4400) / 2200;
      const outgoing = phase < 1;
      const lane = { gx: gx + workshop.w + 0.52, gy: gy + 0.45 + 3.2 * (outgoing ? phase : 2 - phase) };
      const { x, y } = project(projection, lane);
      const row = WARDEN_ANIM.rowOrder.indexOf(outgoing ? 'sw' : 'ne');
      // Compare the troop's feet with the visible foundation edge at its screen X.
      const foundationY = workshopDepth - Math.abs(x - center.x) * projection.halfH / projection.halfW;
      const depth = y >= foundationY ? Math.max(y, workshopDepth + 0.1) : y;
      warden.setPosition(Math.round(x), Math.round(y)).setDepth(depth)
        .setFrame(row * 4 + Math.floor(elapsed / 100) % 4);
    });

    const draft = document.querySelector<HTMLButtonElement>('#draft')!;
    const current = document.querySelector<HTMLButtonElement>('#current')!;
    const footprint = document.querySelector<HTMLButtonElement>('#footprint')!;
    const select = (showDraft: boolean) => {
      draw(showDraft);
      candidate.setVisible(showDraft);
      draft.setAttribute('aria-pressed', String(showDraft));
      current.setAttribute('aria-pressed', String(!showDraft));
    };
    draft.onclick = () => select(true);
    current.onclick = () => select(false);
    footprint.onclick = () => {
      guide.setVisible(!guide.visible);
      footprint.setAttribute('aria-pressed', String(guide.visible));
    };
    select(true);
    document.body.dataset.ready = 'true';
  }
}

new Phaser.Game({
  type: Phaser.CANVAS,
  parent: 'scene',
  width,
  height,
  backgroundColor: '#0a1110',
  pixelArt: true,
  roundPixels: true,
  scene: WorkshopPreview,
});
