export const productFromRow = (row) => ({
  id: String(row.id), categoryId: row.category_id == null ? undefined : String(row.category_id), name: String(row.name), image: String(row.image_url), gallery: row.gallery,
  alt: String(row.alt ?? row.name), description: row.description,
  price: row.price == null ? undefined : Number(row.price), salePrice: row.sale_price == null ? undefined : Number(row.sale_price),
  objectPosition: row.object_position, slug: row.slug,
  imageTransforms: row.image_transforms,
  imageVariants: row.image_variants,
  seoTitle: row.seo_title, searchVisible: Boolean(row.search_visible),
  stock: row.stock == null ? undefined : Number(row.stock), oneOfAKind: Boolean(row.one_of_a_kind),
  options: row.options,
})
