/** Pure route and asset lookup. No canonicalization or network dependencies. */
export const LANGS = Object.freeze(['en', 'zh']);
export const ROUTES = Object.freeze({ home: Object.freeze({ en: '/', zh: '/zh/' }), aegisflow: Object.freeze({ en: '/aegisflow/', zh: '/zh/aegisflow/' }) });
export const LOCALES = Object.freeze({ en: 'en', zh: 'zh-CN' });
export const pages = () => Object.entries(ROUTES).flatMap(([key, paths]) => LANGS.map((lang) => ({ key, lang, url: paths[lang], file: `${paths[lang].slice(1)}index.html` })));
export const routes = () => Object.fromEntries(pages().map(({ key, lang, url }) => [`${key}.${lang}`, url]));
export const isHttps = (s) => typeof s === 'string' && /^https:\/\/[^\s]+$/.test(s);
export const isLocal = (s) => typeof s === 'string' && /^\/(?!\/)[A-Za-z0-9._/-]*$/.test(s) && !s.split('/').includes('..');
export const asset = (key) => `{{asset:${key}}}`;
export const internal = (key) => `{{page:${key}}}`;
export const runtime = (key) => `{{runtime:${key}}}`;

/** Resolve in two clear domains. Page ids are `home.en` etc.; external links stay literal. */
export function urlsFor({ routes: map, assets, runtime: extra = {}, basePath = '', absolute = false }) {
  return (key, lang = 'en', kind = 'link') => {
    if (key === undefined) return '';
    if (kind === 'page') {
      if (!Object.hasOwn(map, key)) throw new Error(`Unknown route: ${key}`);
      return absolute ? `${basePath}${map[key]}` : map[key];
    }
    if (kind === 'route') {
      if (!Object.hasOwn(map, key)) throw new Error(`Unknown route: ${key}`);
      return map[key];
    }
    if (kind === 'asset') {
      const id = key.replace(/^\//, '');
      if (!/^[A-Za-z0-9._/-]+$/.test(id) || id.split('/').includes('..')) throw new Error(`Invalid asset: ${key}`);
      if (Object.hasOwn(assets, id)) return assets[id];
      throw new Error(`Unknown asset: ${key}`);
    }
    if (kind === 'runtime') {
      if (!Object.hasOwn(extra, key)) throw new Error(`Unknown runtime field: ${key}`);
      return extra[key];
    }
    return key;
  };
}

/** Rewrite only the opaque markers emitted by templates. */
export function expand(text, urls, lang) {
  return text.replace(/\{\{(asset|page|runtime):([A-Za-z0-9._/-]+)\}\}/g, (_, kind, key) => urls(key, lang, kind));
}
