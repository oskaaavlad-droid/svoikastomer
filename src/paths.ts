export const basePath = import.meta.env.BASE_URL
export const routeName = () => location.pathname.slice(basePath.length).replace(/\/$/, '')

// Keep built-in URLs portable in saved documents, regardless of the editor's hosting path.
export const sampleImage = (url: string) => /^\/(casa|stone|timber)\.jpg$/.test(url)
export const imagePath = (url: string) => (sampleImage(url) ? basePath + url.slice(1) : url)
