export function homepageStructuredData(description: string): Record<string, unknown>
export function directoryStructuredData(stores: Array<{ name: string; url: string }>, description: string, url?: string): Record<string, unknown>
export function storefrontStructuredData(input: { storeName: string; storeUrl: string; settings?: Record<string, unknown>; product?: Record<string, unknown> | null }): Record<string, unknown>
