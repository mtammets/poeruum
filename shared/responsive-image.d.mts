import type { ProductImageAsset } from '../src/products'
export function responsiveImageProps(image: string, assets?: Record<string, ProductImageAsset>, preferred?: 'thumb' | 'medium' | 'large'): { src: string; srcSet?: string }
