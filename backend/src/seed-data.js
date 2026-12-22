export const productSeeds = [
  ['Celine Trench', 'Outerwear', 325, 'Ivory', '#e8e1d0'],
  ['Noelle Wrap Dress', 'Dresses', 210, 'Cream', '#e5d7bf'],
  ['Sable Wool Coat', 'Outerwear', 390, 'Camel', '#aa8054'],
  ['Solenne Silk Dress', 'Dresses', 275, 'Ink', '#252422'],
  ['Mara Satin Shirt Dress', 'Dresses', 235, 'Espresso', '#604333'],
  ['Arden Tailored Jumpsuit', 'Tailoring', 295, 'Charcoal', '#383a36'],
  ['Alba Oversized Blazer', 'Tailoring', 245, 'Ivory', '#e6e1d2'],
  ['Vale Pintuck Trousers', 'Tailoring', 145, 'Burgundy', '#603038'],
  ['Rose Wool Peacoat', 'Outerwear', 310, 'Rose', '#b99995'],
  ['Neri Cape Top', 'Knitwear', 125, 'Navy', '#242a39'],
  ['Etta Midi Skirt', 'Skirts', 150, 'Sand', '#b9a98e'],
  ['Dimaro Cropped Bomber', 'Outerwear', 225, 'Black', '#292927'],
];
const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, '');
export function makeSeeds() {
  const collections = [
    { name: 'Fall ’26 Women', slug: 'fall-26-women', season: 'Fall', year: 2026, audience: 'Women', description: 'An exploration of quiet structure, fluid layers and enduring silhouettes.', coverImage: '/images/product-1.webp', status: 'published' },
    { name: 'Atelier Essentials', slug: 'atelier-essentials', season: 'All season', year: 2027, audience: 'Women', description: 'A considered edit of pieces to return to, season after season.', coverImage: '/images/product-3.webp', status: 'published' },
  ];
  const looks = [
    ['The Celine', 'A study in soft structure. An ivory trench brings a sculptural line to the everyday.'],
    ['The Noelle', 'A fluid cream wrap dress with an effortless, elongated silhouette.'],
    ['The Sable', 'Warm camel wool and a relaxed cut create a timeless winter layer.'],
    ['The Solenne', 'An inky silk silhouette, cut close through the body and flowing to the floor.'],
    ['The Mara', 'Espresso satin catches the light in a sharply tailored shirt dress.'],
    ['The Arden', 'A modern charcoal jumpsuit with a softly defined waist.'],
    ['Celine Revisited', 'A familiar ivory silhouette from the atelier archive.'],
    ['Sable Revisited', 'A warm wool layer from the atelier archive.'],
  ];
  const products = productSeeds.map(([name, category, basePrice, colorName, colorValue], index) => ({
    name, slug: slug(name), category, basePrice, designer: 'Blush Atelier', status: 'published',
    description: `${name} is a considered ${category.toLowerCase()} piece from the Blush Atelier edit. Designed for a relaxed, refined silhouette.`,
    images: index < 6 ? [0, 1, 2].map(n => `/images/product-${index + 1}${n ? `-${n}` : ''}.webp`) : [`/images/product-${index + 1}.webp`],
  }));
  const lookRecords = looks.map(([name, description], index) => {
    const photo = index < 6 ? index + 1 : index === 6 ? 1 : 3;
    return { name, slug: slug(name), description, collectionIndex: index < 6 ? 0 : 1, displayOrder: index < 6 ? index : index - 6, image: `/images/look-${photo}.webp`, productIndexes: [photo - 1, photo + 5], colorName: productSeeds[photo - 1][3], colorValue: productSeeds[photo - 1][4] };
  });
  const variants = products.map((p, i) => ['S', 'M', 'L'].map((size, n) => ({
    sku: `BL-${String(i + 1).padStart(2, '0')}-${size}`, size, colorName: productSeeds[i][3], colorValue: productSeeds[i][4],
    price: p.basePrice, stockQuantity: n === 0 ? 4 : 12, images: p.images, angleImages: p.images.slice(1),
  })));
  for (const size of ['S', 'M', 'L']) variants[11].push({
    sku: `BL-12-${size}-IV`, size, colorName: 'Ivory', colorValue: '#e8e1d0',
    price: 225, stockQuantity: 8, images: ['/images/product-13.webp'], angleImages: [],
  });
  return { collections, products, looks: lookRecords, variants };
}
