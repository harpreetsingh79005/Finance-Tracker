import { Jimp } from 'jimp';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

try {
  const input = path.join(__dirname, '..', 'public', 'assets', 'harpreet.jpg');
  const outDir = path.join(__dirname, '..', 'public', 'assets');
  const image = await Jimp.read(input);

  await image.clone().resize(800, Jimp.AUTO).quality(85).writeAsync(path.join(outDir, 'harpreet-800.jpg'));
  await image.clone().resize(400, Jimp.AUTO).quality(85).writeAsync(path.join(outDir, 'harpreet-400.jpg'));
  await image.clone().resize(400, Jimp.AUTO).quality(85).writeAsync(path.join(outDir, 'harpreet-400.webp'));
  await image.clone().resize(800, Jimp.AUTO).quality(85).writeAsync(path.join(outDir, 'harpreet-800.webp'));

  console.log('Optimized images created in', outDir);
} catch (err) {
  console.error('Image processing failed:', err);
  process.exit(1);
}
