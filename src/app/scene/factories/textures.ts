import { CanvasTexture, RepeatWrapping, SRGBColorSpace, Texture } from 'three';
import { HALF_LENGTH as L, HALF_WIDTH as W, HEAD_X, FOOT_X } from '../../engine/constants';
import { BED_MARGIN } from './table-geometry';

export const BALL_COLORS = ['#f4efe2', '#f3b61f', '#1f56c9', '#d8262f', '#5a2d91', '#ef6a1a', '#12784a', '#7c2430', '#15161b'];
export const ballColor = (id: number) => BALL_COLORS[id > 8 ? id - 8 : id];

const DISPLAY = '"Sofia Sans Extra Condensed", "Arial Narrow", sans-serif';

function canvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const element = document.createElement('canvas');
  element.width = width;
  element.height = height;
  return [element, element.getContext('2d')!];
}

function finish(element: HTMLCanvasElement, color = true): CanvasTexture {
  const texture = new CanvasTexture(element);
  if (color) texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Wraps a full ball. The number sits on the +x and -x sides, which are a quarter and three quarters around. */
export function ballTexture(id: number): Texture {
  const [element, c] = canvas(1024, 512);
  const bone = BALL_COLORS[0];
  c.fillStyle = id === 0 || id > 8 ? bone : ballColor(id);
  c.fillRect(0, 0, 1024, 512);
  if (id === 0) {
    c.fillStyle = '#d8262f';
    for (const x of [0, 256, 512, 768, 1024]) dot(c, x, 256, 15);
    c.fillRect(0, 0, 1024, 15);
    c.fillRect(0, 497, 1024, 15);
    return finish(element);
  }
  if (id > 8) {
    c.fillStyle = ballColor(id);
    c.fillRect(0, 128, 1024, 256);
  }
  for (const x of [0, 512, 1024]) {
    c.fillStyle = bone;
    dot(c, x, 256, 74);
    c.fillStyle = '#15161b';
    c.font = `800 ${id > 9 ? 104 : 118}px ${DISPLAY}`;
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    const box = c.measureText(String(id));
    c.fillText(String(id), x, 256 + (box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2);
    if (id === 6 || id === 9) c.fillRect(x - 22, 304, 44, 7);
  }
  return finish(element);
}

function dot(c: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
}

/** Cloth print: a mid grey base that the cloth colour multiplies, with lighter chalk marks. */
export function clothTexture(): Texture {
  const [element, c] = canvas(2048, 1024);
  const spanX = L + BED_MARGIN;
  const spanZ = W + BED_MARGIN;
  const px = (x: number) => ((x + spanX) / (spanX * 2)) * 2048;
  const pz = (z: number) => ((z + spanZ) / (spanZ * 2)) * 1024;
  c.fillStyle = '#c4c4c4';
  c.fillRect(0, 0, 2048, 1024);
  const image = c.getImageData(0, 0, 2048, 1024);
  for (let i = 0; i < image.data.length; i += 4) {
    const grain = (Math.random() - 0.5) * 16;
    image.data[i] += grain;
    image.data[i + 1] += grain;
    image.data[i + 2] += grain;
  }
  c.putImageData(image, 0, 0);
  c.strokeStyle = 'rgba(255,255,255,.5)';
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(px(HEAD_X), pz(-W));
  c.lineTo(px(HEAD_X), pz(W));
  c.stroke();
  c.fillStyle = 'rgba(255,255,255,.75)';
  dot(c, px(HEAD_X), pz(0), 7);
  dot(c, px(FOOT_X), pz(0), 7);
  c.fillStyle = 'rgba(255,255,255,.2)';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = `800 190px ${DISPLAY}`;
  c.fillText('POOL8BALL', px(0), pz(0) + 12);
  return finish(element);
}

/** Straight wood grain in greys, tinted by the material colour. */
export function woodTexture(): Texture {
  const [element, c] = canvas(512, 512);
  c.fillStyle = '#d6d6d6';
  c.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 260; i++) {
    const y = Math.random() * 512;
    c.strokeStyle = `rgba(${Math.random() > 0.5 ? '255,255,255' : '40,40,40'},${0.05 + Math.random() * 0.16})`;
    c.lineWidth = 0.6 + Math.random() * 2.4;
    c.beginPath();
    c.moveTo(0, y);
    c.bezierCurveTo(170, y + Math.random() * 14 - 7, 340, y + Math.random() * 14 - 7, 512, y);
    c.stroke();
  }
  const texture = finish(element);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.set(1.6, 3.2);
  return texture;
}

/** Soft round falloff, used for contact shadows, lamp halos and the floor. */
export function falloffTexture(power = 1): Texture {
  const [element, c] = canvas(256, 256);
  const image = c.createImageData(256, 256);
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const r = Math.min(1, Math.hypot(x - 127.5, y - 127.5) / 127.5);
      const v = Math.pow(1 - r * r, 2 * power) * 255;
      image.data.set([v, v, v, v], (y * 256 + x) * 4);
    }
  }
  c.putImageData(image, 0, 0);
  return finish(element, false);
}
