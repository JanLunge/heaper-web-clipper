import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { PNG } from "pngjs";

function paddedSquare(source: PNG): PNG {
  const size = Math.max(source.width, source.height);
  const square = new PNG({ width: size, height: size });
  const offsetX = Math.floor((size - source.width) / 2);
  const offsetY = Math.floor((size - source.height) / 2);

  for (let y = 0; y < source.height; y += 1) {
    for (let x = 0; x < source.width; x += 1) {
      const sourceOffset = (y * source.width + x) * 4;
      const targetOffset = ((y + offsetY) * size + x + offsetX) * 4;
      square.data.set(source.data.subarray(sourceOffset, sourceOffset + 4), targetOffset);
    }
  }

  return square;
}

function resizeWithAreaSampling(source: PNG, size: number): PNG {
  const result = new PNG({ width: size, height: size });
  const scale = source.width / size;
  const pixelArea = scale * scale;

  for (let targetY = 0; targetY < size; targetY += 1) {
    const sourceYStart = targetY * scale;
    const sourceYEnd = (targetY + 1) * scale;

    for (let targetX = 0; targetX < size; targetX += 1) {
      const sourceXStart = targetX * scale;
      const sourceXEnd = (targetX + 1) * scale;
      let alphaSum = 0;
      let redSum = 0;
      let greenSum = 0;
      let blueSum = 0;

      for (let sourceY = Math.floor(sourceYStart); sourceY < Math.ceil(sourceYEnd); sourceY += 1) {
        const height = Math.min(sourceYEnd, sourceY + 1) - Math.max(sourceYStart, sourceY);
        for (let sourceX = Math.floor(sourceXStart); sourceX < Math.ceil(sourceXEnd); sourceX += 1) {
          const width = Math.min(sourceXEnd, sourceX + 1) - Math.max(sourceXStart, sourceX);
          const weight = width * height;
          const sourceOffset = (sourceY * source.width + sourceX) * 4;
          const alphaWeight = source.data[sourceOffset + 3] / 255 * weight;
          alphaSum += alphaWeight;
          redSum += source.data[sourceOffset] * alphaWeight;
          greenSum += source.data[sourceOffset + 1] * alphaWeight;
          blueSum += source.data[sourceOffset + 2] * alphaWeight;
        }
      }

      const targetOffset = (targetY * size + targetX) * 4;
      if (alphaSum > 0) {
        result.data[targetOffset] = Math.round(redSum / alphaSum);
        result.data[targetOffset + 1] = Math.round(greenSum / alphaSum);
        result.data[targetOffset + 2] = Math.round(blueSum / alphaSum);
      }
      result.data[targetOffset + 3] = Math.round(alphaSum / pixelArea * 255);
    }
  }

  return result;
}

const sourcePath = resolve(import.meta.dirname, "..", "artwork", "heaper-app-logo.png");
const source = paddedSquare(PNG.sync.read(readFileSync(sourcePath)));
const output = resolve(import.meta.dirname, "..", "public", "icons");
mkdirSync(output, { recursive: true });
for (const size of [16, 32, 48, 128]) {
  const icon = resizeWithAreaSampling(source, size);
  writeFileSync(resolve(output, `icon-${size}.png`), PNG.sync.write(icon));
}
