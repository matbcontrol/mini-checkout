import type { Pool } from 'pg';

type SeedProduct = [slug: string, name: string, description: string, priceCents: number, stock: number];

const PRODUCTS: SeedProduct[] = [
  ['quarter-turns', 'Quarter Turns', '45 x 60 cm, matte paper, 200 g. Quarter circles on a five by seven grid.', 3800, 14],
  ['long-shadow', 'Long Shadow', '30 x 40 cm, matte paper, 200 g. A circle and its shadow at 45 degrees.', 2200, 25],
  ['stairwell', 'Stairwell', '60 x 80 cm, cotton paper, 310 g. One flight of stairs in isometric view.', 6400, 3],
  ['swell', 'Swell', '45 x 60 cm, matte paper, 200 g. Bands of water, calm at the top.', 3600, 18],
  ['twelve-moons', 'Twelve Moons', '45 x 60 cm, cotton paper, 310 g. One lunar month in twelve steps.', 4200, 1],
  ['overprint', 'Overprint', '60 x 80 cm, uncoated paper, 250 g. Two inks and the third color they make.', 5400, 9],
  ['corner-arcs', 'Corner Arcs', '30 x 40 cm, matte paper, 200 g. Rings around the lower left corner.', 1800, 40],
  ['tangram', 'Tangram', '30 x 40 cm, uncoated paper, 250 g. Seven pieces cut from one square.', 2400, 0],
  ['slant-rain', 'Slant Rain', '45 x 60 cm, matte paper, 200 g. Dashes that turn from drizzle to downpour.', 3400, 16],
  ['split-circle', 'Split Circle', '30 x 40 cm, uncoated paper, 250 g. Two halves of a circle, moved apart.', 2600, 22],
  ['contour', 'Contour', '45 x 60 cm, uncoated paper, 250 g. Height lines of an invented hill.', 4000, 8],
  ['interchange', 'Interchange', '60 x 80 cm, cotton paper, 310 g. Four metro lines of a city that does not exist.', 5800, 12],
];

/** Adds missing products. Existing rows stay as they are, so a restart does not refill the stock. */
export async function seed(pool: Pool): Promise<void> {
  for (const [slug, name, description, priceCents, stock] of PRODUCTS) {
    await pool.query(
      `INSERT INTO products (slug, name, description, price_cents, stock, image)
       VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (slug) DO NOTHING`,
      [slug, name, description, priceCents, stock, `/prints/${slug}.svg`],
    );
  }
}
