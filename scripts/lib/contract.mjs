/** Pure input validation and file-free link checks. Inputs are never mutated. */
import { createHash } from 'node:crypto';
import { isObject, inspectCache, isCount, isoDate, compareSemver, versionSource, skillhubSource } from './stats.mjs';
import { isHttps, isLocal, pages, LANGS, ROUTES, routes } from './links.mjs';

export const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
export const version = (bytes) => sha(bytes).slice(0, 8);
export const encode = (text) => Buffer.isBuffer(text) ? text : Buffer.from(text);
export const nonempty = (value) => typeof value === 'string' && value.trim() !== '';
export const sameKeys = (a, b) => isObject(a) && isObject(b) && Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((key) => Object.hasOwn(b, key));
const isUrl = (value) => isHttps(value) && URL.canParse(value) && new URL(value).href === value;
export const VERSION = /^v?\d+\.\d+\.\d+(?:-[\da-z-]+(?:\.[\da-z-]+)*)?(?:\+[\da-z-]+(?:\.[\da-z-]+)*)?$/i;
const APPROVED_TERMS = new Set([
  'SAGA', 'HITL', 'LIFO', 'LANGGRAPH', 'INTERRUPT()', 'AS_OF', 'KV-CACHE', 'ARTIFACT_REF',
  'MARKDOWN', 'BM25', 'RRF', 'MCP', 'DOCKER', 'COMPOSE', 'V2', 'ENGINE',
  'OPENAI_API_KEY', 'OPENAI_BASE_URL', 'LLM_MODEL', 'EMBEDDING_MODEL', 'ENV', 'ENV.EXAMPLE',
]);
const hasEnglishTech = (value) => [...String(value ?? '').matchAll(/[A-Za-z][A-Za-z0-9._()/-]*/g)]
  .some(([token]) => !APPROVED_TERMS.has(token.toUpperCase()));

export const FOLIO_SOURCES = Object.freeze({
  'css/tokens.css': 'src/css/vendor/tokens.css', 'css/base.css': 'src/css/vendor/base.css',
  'css/card-grid.css': 'src/css/vendor/card-grid.css', 'css/paper.css': 'src/css/vendor/paper.css',
  'js/theme-boot.js': 'src/js/vendor/theme-boot.js', 'js/theme.js': 'src/js/vendor/theme.js',
  'js/to-top.js': 'src/js/vendor/to-top.js', 'js/lightbox.js': 'src/js/vendor/lightbox.js',
  'js/language.js': 'src/js/vendor/language.js',
});
export const QUICK_START = 'git clone https://github.com/Ztqing/Aegisflow.git && cd Aegisflow\ncp .env.example .env\ndocker compose up --build -d';

/** Validate the shipping data and raw asset bytes in one pass. */
export function validate(inputs) {
  const errors = [], warnings = [];
  const fail = (path, message) => errors.push(`${path}: ${message}`);
  const fields = (obj, needed, at, optional = []) => {
    if (!isObject(obj)) { fail(at, 'mapping required'); return false; }
    for (const key of Object.keys(obj)) if (!needed.includes(key) && !optional.includes(key)) fail(`${at}.${key}`, 'unknown field');
    for (const key of needed) if (!Object.hasOwn(obj, key)) fail(`${at}.${key}`, 'missing field');
    return true;
  };
  const str = (value, at, digits = false) => { if (!(digits ? typeof value === 'string' && /^\d+$/.test(value) : nonempty(value))) fail(at, 'text required'); };
  const translated = (value, at) => { if (fields(value, LANGS, at)) for (const lang of LANGS) str(value[lang], `${at}.${lang}`); };
  const list = (value, at, len) => {
    if (!Array.isArray(value) || value.length !== len || value.length < 1) { fail(at, `expected ${len} entries`); return []; }
    return value;
  };
  const { data, assets = {}, statsCache, folio, vendor } = inputs;
  const { site, projects, aegisflow: a } = isObject(data) ? data : {};
  if (isObject(data) && Object.hasOwn(data, 'skills')) fail('skills', 'cards must use the single projects manifest');
  if (fields(projects, ['projects'], 'projects')) {
    const order = ['aegisflow', 'dsh-skill-panel', 'dsh-notify', 'folio-design', 'dev-docs-standards'];
    if (!Array.isArray(projects.projects)) fail('projects.projects', 'expected 5 entries');
    if (projects.projects?.length !== order.length || projects.projects.some((entry) => entry?.id !== order[projects.projects.indexOf(entry)])) fail('projects.projects', `expected ${order.join(', ')} in order`);
  }
  if (fields(site, ['site_url', 'org_name', 'brand_letter', 'links', 'ui'], 'site')) {
    if (!isHttps(site.site_url) || !URL.canParse(site.site_url) || site.site_url.endsWith('/')) fail('site.site_url', 'HTTPS origin without trailing slash');
    str(site.org_name, 'site.org_name');
    if (site.brand_letter !== site.org_name?.[0]) fail('site.brand_letter', 'must agree with organization');
    if (fields(site.links, ['npm', 'skills', 'aegisflow', 'homepage'], 'site.links')) {
      for (const key of ['npm', 'skills', 'aegisflow']) if (!isHttps(site.links[key])) fail(`site.links.${key}`, 'HTTPS required');
      if (fields(site.links.homepage, LANGS, 'site.links.homepage')) for (const lang of LANGS) if (!isUrl(site.links.homepage[lang])) fail(`site.links.homepage.${lang}`, 'HTTPS required');
    }
    if (fields(site.ui, LANGS, 'site.ui')) {
      if (fields(site.ui.en, Object.keys(site.ui.zh ?? {}), 'site.ui.en') && fields(site.ui.zh, Object.keys(site.ui.en ?? {}), 'site.ui.zh')) {
        for (const lang of LANGS) for (const [key, value] of Object.entries(site.ui[lang])) str(value, `site.ui.${lang}.${key}`, key === 'notfound_code');
        if (site.ui.en.preview_title !== 'Console preview') fail('site.ui.en.preview_title', 'expected console preview title');
        if (site.ui.zh.preview_title !== '控制台预览') fail('site.ui.zh.preview_title', 'expected console preview title');
        if (site.ui.en.figure_number !== 'Figure') fail('site.ui.en.figure_number', 'expected Figure');
        if (site.ui.zh.figure_number !== '图') fail('site.ui.zh.figure_number', 'expected 图');
        if (site.ui.en.language_title !== 'Switch to Chinese') fail('site.ui.en.language_title', 'expected English language switch title');
        if (site.ui.zh.language_title !== '切换到英文') fail('site.ui.zh.language_title', 'expected Chinese language switch title');
        if (site.ui.en.action_source !== 'Source') fail('site.ui.en.action_source', 'expected Source');
        if (site.ui.zh.action_source !== '源码') fail('site.ui.zh.action_source', 'expected 源码');
        for (const [key, expected] of Object.entries({
          'en.document_home': 'Ztqing4Agents · Open-Source Projects for Agents',
          'zh.document_home': 'Ztqing4Agents · 面向 Agent 的开源项目',
          'en.document_feature': 'AegisFlow · Reliable Multi-Agent Runtime',
          'zh.document_feature': 'AegisFlow · 高可靠通用多智能体运行时',
        })) {
          const [lang, field] = key.split('.');
          if (site.ui[lang][field] !== expected) fail(`site.ui.${key}`, `expected ${expected}`);
        }
        if (site.ui.zh.description_home !== '聚焦 AI Agent 运行时基础设施与可复用技能规范，开放源码、文档与工程实践。') fail('site.ui.zh.description_home', 'expected organization home description');
        for (const [lang, field, expected] of [
          ['en', 'page_intro_title', 'Projects'],
          ['en', 'page_intro_subtitle', 'Open-source runtime infrastructure and reusable tools for AI agents.'],
          ['zh', 'page_intro_title', '开源项目'],
          ['zh', 'page_intro_subtitle', '面向 AI Agent 协作的运行时基础设施与可复用工具。'],
          ['zh', 'document_not_found', '页面未找到'],
        ]) if (site.ui[lang][field] !== expected) fail(`site.ui.${lang}.${field}`, `expected ${expected}`);
        const removedUi = ['projects_title', 'skills_title', 'skills_more', 'copy_label'];
        for (const lang of LANGS) for (const key of removedUi) if (Object.hasOwn(site.ui[lang], key)) fail(`site.ui.${lang}.${key}`, 'removed UI key');
        for (const lang of LANGS) for (const key of ['quick_copy_label', 'copy_success', 'copy_error']) str(site.ui[lang][key], `site.ui.${lang}.${key}`);
        for (const lang of LANGS) if (/JavaScript SDK/.test(site.ui[lang].console_summary_body ?? '')) fail(`site.ui.${lang}.console_summary_body`, 'TypeScript SDK required');
      }
    }
  }
  if (fields(folio, ['repo', 'tag', 'basePath', 'files'], 'folio')) {
    if (folio.repo !== 'Ztqing4Agents/Skills' || folio.tag !== 'folio-design/v1.2.10' || folio.basePath !== 'skills/folio-design/assets') fail('folio', 'unexpected pinned release');
    if (!sameKeys(folio.files, FOLIO_SOURCES)) fail('folio.files', 'exact nine-source mapping required');
    for (const [source, target] of Object.entries(FOLIO_SOURCES)) {
      if (folio.files?.[source] !== target) fail(`folio.files.${source}`, `expected ${target}`);
      if (!vendor?.[source]?.bytes?.length) fail(`vendor.${source}`, 'missing or blank source blob');
    }
    if (!sameKeys(vendor, FOLIO_SOURCES)) fail('vendor', 'exactly nine vendor blobs required');
  }
  const actions = (item, allowed, targets, at) => {
    const as = list(item?.actions, `${at}.actions`, Math.max(2, item?.actions?.length ?? 0));
    if (as.length < 2 || as.length > 3) fail(`${at}.actions`, '2–3 actions required');
    if (!allowed.includes(as[0]?.kind)) fail(`${at}.actions`, 'required primary action');
    for (const [i, action] of as.entries()) {
      if (!fields(action, ['kind', 'href'], `${at}.actions[${i}]`)) continue;
      if (!allowed.includes(action.kind)) fail(`${at}.actions[${i}].kind`, 'not allowed');
      if (action.kind === 'project' ? !Object.hasOwn(ROUTES, action.href) : action.href !== targets[action.kind]) fail(`${at}.actions[${i}].href`, 'does not match the project entry point');
    }
  };
  const card = (item, allowed, targets, at, types = [], optionalFields = [], requiredFields = []) => {
    if (!fields(item, ['id', 'name', 'kind', 'icon', 'summary', 'tags', 'actions', ...requiredFields], at, optionalFields)) return;
    if (typeof item.icon !== 'string') return;
    if (item.id !== at) fail(`${at}.id`, 'unexpected section membership');
    if (!isLocal(item.icon) || item.icon !== `/images/icons/${item.id}.svg` || !assets[item.icon.slice(1)]?.bytes?.length) fail(`${at}.icon`, 'local matching icon asset required');
    str(item.name, `${at}.name`); str(item.kind, `${at}.kind`);
    if (!types.includes(item.kind)) fail(`${at}.kind`, 'wrong card type');
    translated(item.summary, `${at}.summary`);
    if (fields(item.tags, LANGS, `${at}.tags`)) for (const lang of LANGS) {
      if (!Array.isArray(item.tags[lang]) || item.tags[lang].length < 3 || item.tags[lang].length > 4 || !item.tags[lang].every(nonempty)) fail(`${at}.tags.${lang}`, '3–4 total tags including kind required');
      if (item.tags[lang]?.includes(item.kind)) fail(`${at}.tags.${lang}`, 'kind is a separate, counted pill');
    }
    if (Array.isArray(item.actions)) actions(item, allowed, targets, at);
  };
  const versions = ['github_release', 'npm_package', 'github_tag_prefix'];
  function versionDeclaration(item, at) {
    const types = versionSource(item);
    if (!types) { fail(`${at}.version_source`, 'exactly one valid npm_package, github_release or github_tag_prefix required'); return; }
    const { type } = types;
    const raw = item[type];
    const valid = type === 'npm_package' ? /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/.test(raw ?? '')
      : type === 'github_release' ? /^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\/[A-Za-z0-9._-]+$/.test(raw ?? '')
        : isObject(raw) && /^[A-Za-z0-9._-]+\/v$/.test(raw.prefix ?? '') && /^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/.test(raw.repo ?? '');
    if (!valid) fail(`${at}.${type}`, 'expected repository, npm package or tag prefix without a version');
    if (type === 'github_tag_prefix' && Object.keys(item[type] ?? {}).length !== 2) fail(`${at}.${type}`, 'exactly repo and prefix required');
  }
  const entries = fields(projects, ['projects'], 'projects') && Array.isArray(projects.projects) ? projects.projects : [];
  const [runtime, skillPanel, notify, folioDesign, devDocs] = entries;
  if (entries.length === 5) {
    card(runtime, ['project', 'code', 'releases'], { project: runtime.id, code: 'https://github.com/Ztqing/Aegisflow', releases: 'https://github.com/Ztqing/Aegisflow/releases' }, 'aegisflow', ['Runtime'], versions);
    for (const [id, item] of [['dsh-skill-panel', skillPanel], ['dsh-notify', notify]]) {
      card(item, ['code', 'npm', 'releases'], { code: `https://github.com/Ztqing4Agents/${id}`, npm: `https://www.npmjs.com/package/@ztqing4agents/${id}`, releases: `https://github.com/Ztqing4Agents/${id}/releases` }, id, ['Plugin'], versions);
      if (isObject(item) && Object.hasOwn(item, 'install_copy')) fail(`${id}.install_copy`, 'install copy is obsolete');
      if (isObject(item) && item.npm_package !== `@ztqing4agents/${id}`) fail(`${id}.npm_package`, 'expected package name');
    }
    for (const [id, item, type] of [['aegisflow', runtime, 'github_release'], ['dsh-skill-panel', skillPanel, 'npm_package'], ['dsh-notify', notify, 'npm_package'], ['folio-design', folioDesign, 'github_tag_prefix'], ['dev-docs-standards', devDocs, 'github_tag_prefix']]) {
      if (!isObject(item)) continue;
      versionDeclaration(item, id);
      for (const kind of versions) if (kind !== type && Object.hasOwn(item, kind)) fail(`${id}.${kind}`, 'multiple version sources');
    }
    if (isObject(runtime) && runtime.github_release !== 'Ztqing/Aegisflow') fail('aegisflow.github_release', 'expected repository');
    for (const [item, slug] of [[folioDesign, 'folio-design'], [devDocs, 'dev-docs-standards']]) {
      card(item, ['skillhub', 'source', 'changelog'], { skillhub: `https://skillhub.cn/skills/indiv-ztqing/${slug}`, source: `https://github.com/Ztqing4Agents/Skills/tree/main/skills/${slug}`, changelog: `https://github.com/Ztqing4Agents/Skills/blob/main/changelogs/${slug}.md` }, slug, ['Skill'], [...versions, 'skillhub']);
      if (!isObject(item)) continue;
      if (item.github_tag_prefix?.repo !== 'Ztqing4Agents/Skills' || item.github_tag_prefix?.prefix !== `${slug}/v`) fail(`${slug}.github_tag_prefix`, 'expected matching tag prefix');
      if (item.skillhub !== `indiv-ztqing/${slug}`) fail(`${slug}.skillhub`, `expected indiv-ztqing/${slug}`);
    }
    for (const [id, item, links] of [
      ['aegisflow', runtime, ['project', 'code', 'releases']],
      ['dsh-skill-panel', skillPanel, ['code', 'npm', 'releases']],
      ['dsh-notify', notify, ['code', 'npm', 'releases']],
      ['folio-design', folioDesign, ['skillhub', 'source', 'changelog']],
      ['dev-docs-standards', devDocs, ['skillhub', 'source', 'changelog']],
    ]) {
      if (isObject(item) && item.summary && LANGS.some((lang) => typeof item.summary[lang] === 'string' && /<\/?strong\b/i.test(item.summary[lang]))) fail(`${id}.summary`, 'plain text summary required');
      if (!isObject(item)) continue;
      const source = versionSource(item);
      const target = source?.type === 'npm_package' ? 'npm' : skillhubSource(item) ? 'skillhub' : source?.type === 'github_release' ? 'releases' : 'source';
      const action = source && links.includes(target) && Array.isArray(item.actions) && item.actions.some((candidate) => candidate?.kind === target);
      if (!action) fail(`${id}.version_source`, 'source requires its matching card action');
    }
  }
  const picture = (ref, at, types) => {
    if (!fields(ref, ['kind', ...(ref?.kind === 'demo' ? ['gif', 'poster'] : ref?.kind === 'lightbox' ? ['light', 'dark'] : ['src'])], at)) return;
    if (!types.includes(ref.kind)) { fail(`${at}.kind`, 'unsupported media type'); return; }
    for (const key of Object.keys(ref).filter((k) => k !== 'kind')) {
      const url = ref[key], bytes = typeof url === 'string' ? assets[url.slice(1)]?.bytes : null;
      if (!isLocal(url) || !url.startsWith('/aegisflow/') || !bytes?.length) fail(`${at}.${key}`, 'local media file missing');
      if (ref.kind === 'demo' && key === 'gif' && bytes?.toString('ascii', 0, 6) !== 'GIF87a' && bytes?.toString('ascii', 0, 6) !== 'GIF89a') fail(`${at}.${key}`, 'GIF signature missing');
    }
  };
  const caption = (summary, at, numbered = true) => {
    if (!fields(summary, LANGS, at)) return;
    for (const lang of LANGS) {
      const value = summary[lang];
      if (!fields(value, ['label', 'body'], `${at}.${lang}`)) continue;
      str(value.label, `${at}.${lang}.label`); str(value.body, `${at}.${lang}.body`);
      const sentences = typeof value.body === 'string' ? value.body.trim().split(lang === 'zh' ? /。|(?<=\!)|(?<=\?) / : /(?<!\d)\.(?!\d)(?:\s+|$)/).filter(Boolean) : [];
      if (sentences.length !== 2) fail(`${at}.${lang}.body`, 'two sentences required');
      if (/来源核对|校验依赖|source dependency/i.test(value.body ?? '')) fail(`${at}.${lang}.body`, 'remove provenance wording');
      if (numbered) {
        const prefix = `${site.ui?.[lang]?.figure_number ?? ''} `;
        const matches = typeof value.label === 'string' && value.label.startsWith(prefix) && /^\d+\.$/.test(value.label.slice(prefix.length));
        if (!matches) fail(`${at}.${lang}.label`, `expected ${prefix}N. label`);
      }
    }
  };
  if (fields(a, ['id', 'hero', 'preview', 'metrics', 'mechanisms', 'quickStart'], 'aegisflow')) {
    if (a.id !== 'aegisflow') fail('aegisflow.id', 'unexpected feature');
    if (fields(a.hero, ['eyebrow', 'title', 'claim'], 'aegisflow.hero')) { str(a.hero.eyebrow, 'aegisflow.hero.eyebrow'); str(a.hero.title, 'aegisflow.hero.title'); translated(a.hero.claim, 'aegisflow.hero.claim'); }
    if (fields(a.preview, ['title', 'tabs', 'console', 'demo'], 'aegisflow.preview')) {
      str(a.preview.title, 'aegisflow.preview.title');
      if (fields(a.preview.tabs, ['preview', 'demo'], 'aegisflow.preview.tabs')) { str(a.preview.tabs.preview, 'aegisflow.preview.tabs.preview'); str(a.preview.tabs.demo, 'aegisflow.preview.tabs.demo'); }
      for (const kind of ['console', 'demo']) {
        const media = a.preview[kind], at = `aegisflow.preview.${kind}`;
        if (!fields(media, ['ref', 'alt', 'summary'], at)) continue;
        picture(media.ref, `${at}.ref`, [kind === 'demo' ? 'demo' : 'lightbox']); translated(media.alt, `${at}.alt`); caption(media.summary, `${at}.summary`);
      }
    }
    if (fields(a.metrics, ['title', 'baseline', 'items', 'caption'], 'aegisflow.metrics')) {
      str(a.metrics.title, 'aegisflow.metrics.title');
      if (fields(a.metrics.baseline, LANGS, 'aegisflow.metrics.baseline')) {
        if (a.metrics.baseline.en !== '60 cases · deepseek-v4.1-flash-1214 · Qwen3-Embedding-8B · 2026-12-17') fail('aegisflow.metrics.baseline.en', 'fixed English baseline mismatch');
        if (a.metrics.baseline.zh !== '60 例 · deepseek-v4.1-flash-1214 · Qwen3-Embedding-8B · 2026-12-17') fail('aegisflow.metrics.baseline.zh', 'fixed Chinese baseline mismatch');
      }
      for (const [i, m] of list(a.metrics.items, 'aegisflow.metrics.items', 5).entries()) if (fields(m, ['id', 'label', 'value', 'detail'], `metrics[${i}]`)) { translated(m.label, `metrics[${i}].label`); str(m.value, `metrics[${i}].value`); translated(m.detail, `metrics[${i}].detail`); }
      if (a.metrics.items?.map((m) => m.value).join('|') !== '100%|100%|100%|83.3%|99.7%') fail('aegisflow.metrics.items', 'evaluation values or order mismatch');
      caption(a.metrics.caption, 'aegisflow.metrics.caption', false);
    }
    if (fields(a.mechanisms, ['title', 'items', 'figure'], 'aegisflow.mechanisms')) {
      str(a.mechanisms.title, 'aegisflow.mechanisms.title');
      const mechanismIds = ['guards_saga', 'hitl', 'bitemporal', 'compression', 'rag_mcp'];
      for (const [i, m] of list(a.mechanisms.items, 'aegisflow.mechanisms.items', 5).entries()) if (fields(m, ['id', 'title', 'body'], `mechanisms[${i}]`)) {
        str(m.id, `mechanisms[${i}].id`);
        if (m.id !== mechanismIds[i]) fail(`mechanisms[${i}].id`, `expected ${mechanismIds[i]}`);
        translated(m.title, `mechanisms[${i}].title`);
        translated(m.body, `mechanisms[${i}].body`);
        if (hasEnglishTech(`${m.title.zh ?? ''} ${m.body.zh ?? ''}`)) fail(`mechanisms[${i}].zh`, 'Chinese mechanism copy must not contain English');
      }
      if (fields(a.mechanisms.figure, ['title', 'ref', 'alt', 'summary'], 'aegisflow.mechanisms.figure')) { str(a.mechanisms.figure.title, 'aegisflow.mechanisms.figure.title'); picture(a.mechanisms.figure.ref, 'aegisflow.mechanisms.figure.ref', ['lightbox']); translated(a.mechanisms.figure.alt, 'aegisflow.mechanisms.figure.alt'); caption(a.mechanisms.figure.summary, 'aegisflow.mechanisms.figure.summary'); }
    }
    if (fields(a.quickStart, ['title', 'commands', 'notes', 'docs', 'copy'], 'aegisflow.quickStart')) {
      const q = a.quickStart; str(q.title, 'aegisflow.quickStart.title');
      if (q.commands !== QUICK_START || q.copy !== q.commands) fail('aegisflow.quickStart.commands', 'three verified lines and exact copy required');
      if (/-----BEGIN [A-Z ]+PRIVATE KEY-----|\bsk-[\w-]{20,}\b|\b(?:ghp|gho|ghs)_[A-Za-z0-9]{20,}\b/i.test(q.commands ?? '')) fail('aegisflow.quickStart.commands', 'suspected credential');
      if (fields(q.notes, LANGS, 'aegisflow.quickStart.notes')) for (const lang of LANGS) {
        if (!Array.isArray(q.notes[lang]) || q.notes[lang].length < 2 || !q.notes[lang].every(nonempty)) fail(`aegisflow.quickStart.notes.${lang}`, 'at least two notes required');
        if (lang === 'zh' && q.notes[lang].some(hasEnglishTech)) fail('aegisflow.quickStart.notes.zh', 'Chinese notes must not contain English');
      }
      const refs = ['AGENTS.md', 'docs/contracts/SPEC.md', 'docs/contracts/DATA_MODEL.md', 'docs/contracts/API_SSE.md'];
      const docs = list(q.docs, 'aegisflow.quickStart.docs', 4);
      if (docs.length === 4) refs.forEach((r, i) => { if (!fields(docs[i], ['label', 'href'], `quickStart.docs[${i}]`)) return; if (docs[i].href !== `https://github.com/Ztqing/Aegisflow/blob/main/${r}` || docs[i].label !== r.split('/').pop()) fail(`quickStart.docs[${i}]`, 'official document entry point expected'); });
    }
  }
  if (!isObject(assets)) fail('assets', 'byte tree required');
  for (const [key, asset] of Object.entries(assets)) {
    if (!asset?.bytes?.length) { fail(`assets.${key}`, 'blank file'); continue; }
    const bytes = asset.bytes;
    if (key.endsWith('.svg')) {
      const svg = bytes.toString('utf8');
      if (/<script\b|<foreignObject\b|\son\w+=|(?:href|url\()\s*["']?(?:https?:|file:)/i.test(svg)) fail(`assets.${key}`, 'unsafe SVG');
      if (key.startsWith('aegisflow/') && !/<svg\b[^>]*\bviewBox="0 0 1160 578"/.test(svg)) fail(`assets.${key}`, 'invalid architecture SVG');
      if (key.startsWith('images/icons/') && !/<svg\b[^>]*\bxmlns="http:\/\/www\.w3\.org\/2000\/svg"/.test(svg)) fail(`assets.${key}`, 'invalid brand icon SVG');
    }
    if (key.endsWith('.jpg') && bytes.subarray(0, 3).toString('hex') !== 'ffd8ff') fail(`assets.${key}`, 'JPEG signature missing');
    if (key.endsWith('.webp') && (bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WEBP')) fail(`assets.${key}`, 'WebP signature missing');
    if (key === 'assets/js/theme-boot.js') fail(`assets.${key}`, 'inline managed theme boot; do not emit a client script copy');
  }
  // A damaged package/field hides only itself. Whole-envelope corruption is a
  // warning, never a build blocker: offline rendering falls back with no meta.
  const cacheCheck = inspectCache(statsCache);
  for (const warning of cacheCheck.errors) if (!warning.endsWith('invalid scalar')) warnings.push(`stats: ${warning}; unrelated valid fields remain eligible`);
  for (const item of entries) {
    const source = versionSource(item), scalar = statsCache?.schema === 1 && isObject(statsCache.packages) && source?.key
      ? statsCache.packages[source.key]?.version : null;
    if (source?.type === 'github_tag_prefix' && isObject(scalar) && typeof scalar.value === 'string' && VERSION.test(scalar.value)) {
      try { if (compareSemver(scalar.value, `v${scalar.value.replace(/^v/, '')}`) !== 0) fail(`${item.id}.version`, 'strict numeric semver required for prefixed tags'); }
      catch { fail(`${item.id}.version`, 'strict numeric semver required for prefixed tags'); }
    }
  }
  return { errors, warnings };
}

/** Version local references using finalized bytes. Only named resource slots are rewritten. */
export function versionDocument(html, assets) {
  return html.replace(/\s(src|href|poster|data-src|data-demo-src|data-demo-poster)="([^"]+)"/g, (all, attr, url) => {
    const query = url.search(/[?#]/), key = url.slice(1, query < 0 ? undefined : query);
    const resource = url.startsWith('/assets/');
    const copyHome = html.includes('<div class="projects-grid">') && key === 'assets/js/copy.js';
    const available = ({ ...assets, ...(copyHome ? { 'assets/js/copy.js': { bytes: encode('/* feature pages only */') } } : {}) })[key];
    const versionable = resource || url.startsWith('/images/icons/') || copyHome;
    if (!versionable || !available?.bytes) return all;
    const suffix = query < 0 ? '' : url.slice(query).replace(/^\?v=[a-f0-9]+&?/, '?').replace(/^\?/, '&');
    return ` ${attr}="/${key}?v=${version(encode(available.bytes))}${suffix === '&' ? '' : suffix}"`;
  });
}

/** Refuse unresolved links, wrong fingerprints, broken anchors or incomplete pages. */
export function finalOutputs(outputs, assets = {}, options = {}) {
  const bootSource = options.vendor?.['js/theme-boot.js']?.bytes ?? assets['assets/js/theme-boot.js']?.bytes;
  const errors = [];
  const tree = { ...assets, ...outputs };
  for (const [file, bytes] of Object.entries(outputs)) {
    if (!file.endsWith('.html')) continue;
    const data = encode(bytes?.bytes ?? bytes).toString('utf8');
    if (file === 'assets/js/theme-boot.js') errors.push(`${file}: inline managed theme boot; no emitted client asset allowed`);
    if (file.endsWith('.html')) {
      for (const [tag] of data.matchAll(/<[^/>\s]+(?:\s[^<>]*?)?>/gs)) {
        for (const [, attr, value] of tag.matchAll(/\s(src|href|poster|data-src|content|srcset|data-demo-src|data-demo-poster)="([^"]*)"/g)) {
          if (attr === 'content') continue;
      if (/undefined|NaN|\{\{(?:asset|page|lang|runtime):/.test(value)) { errors.push(`${file}: malformed reference ${value}`); continue; }
          if (attr === 'srcset') { errors.push(`${file}: invalid inline ${attr}`); continue; }
          if (!value.startsWith('/')) continue;
          const url = value, pathname = url.split(/[?#]/)[0];
          if (!/^\/(?:[a-z0-9_-]+\/)*(?:[a-z0-9_.-]+)?$/i.test(pathname)) continue;
          const decoded = pathname === '/' ? 'index.html' : pathname.endsWith('/') ? `${pathname.slice(1)}index.html` : pathname.slice(1), isAsset = decoded.startsWith('assets/'), bytes = tree[decoded]?.bytes ?? tree[decoded];
          if (!Buffer.isBuffer(bytes) && typeof bytes !== 'string') { errors.push(`${file}: missing reference ${url}`); continue; }
          const blob = Buffer.isBuffer(bytes) ? bytes : encode(bytes);
          if (!blob.length || (isAsset && /^\s*(?:@font-face|<!--|#)/.test(bytes))) { errors.push(`${file}: missing reference ${url}`); continue; }
          if (isAsset && url !== `/${decoded}?v=${version(blob)}`) errors.push(`${file}: fingerprint mismatch ${url}`);
        }
      }
      // Internal anchors are checked in template-specific tests; JS snippets are not DOM ids.
    }
    if (file.endsWith('.html')) {
      const hrefs = [...data.matchAll(/<link\s+rel="canonical"\s+href="([^"]+)"/g)].map((match) => match[1]);
      const p = pages().find((page) => page.file === file);
      if (file === '404.html' && hrefs.length) errors.push(`${file}: 404 must not be canonical`);
      if (p && (hrefs.length !== 1 || hrefs[0].split(/[?#]/)[0] !== `https://ztqing4agents.github.io${p.url}`)) errors.push(`${file}: canonical must be unique and match its route`);
      if (p) {
        const alternates = [...data.matchAll(/<link\s+rel="alternate"\s+hreflang="([^"]+)"\s+href="([^"]+)"/g)];
        const expected = [['en', `https://ztqing4agents.github.io${p.key === 'home' ? '/' : '/aegisflow/'}`], ['zh-CN', `https://ztqing4agents.github.io${p.key === 'home' ? '/zh/' : '/zh/aegisflow/'}`], ['x-default', `https://ztqing4agents.github.io${p.key === 'home' ? '/' : '/aegisflow/'}`]];
        const actual = alternates.map((match) => [match[1], match[2]]);
        if (actual.length !== 3 || new Set(actual.map(([locale]) => locale)).size !== 3 || expected.some(([locale, url]) => !actual.some(([l, href]) => l === locale && href === url))) errors.push(`${file}: exactly one en, zh-CN and x-default URL per locale group required`);
      }
      const images = [...data.matchAll(/<meta\s+property="og:image"\s+content="([^"]*)">/g)].map((match) => match[1]);
      const absoluteImage = `https://ztqing4agents.github.io/images/og-preview.jpg?v=${version(encode(assets['images/og-preview.jpg']?.bytes))}`;
      if (images.length !== 1 || images[0] !== absoluteImage) errors.push(`${file}: OG image must be the unique absolute URL with a matching hash`);
      if (/<script[^>]+\bsrc="[^"]*theme-boot[^"]*"/i.test(data)) errors.push(`${file}: theme-boot must be inline, never a script asset`);
      if (outputs['assets/js/theme-boot.js'] || /\/assets\/js\/theme-boot\.js/.test(data)) errors.push(`${file}: unexpected theme-boot client reference`);
      const externalScript = /<script\b[^>]*\bsrc="(?:https?:\/\/|\/\/)[^"]+"/i;
      if (externalScript.test(data)) errors.push(`${file}: external script must be site-local`);
      for (const [fullTag, open] of data.matchAll(/(<script\b[^>]*>)(<\/script>)?/gi)) {
        if (/<\s*script\b/i.test(open.slice('<script'.length))) errors.push(`${file}: nested script tag in attributes`);
        const attributes = [...open.matchAll(/\s+([a-z-]+)(?:="([^"]*)")?/gi)].map((match) => match[0].trim());
        const opening = open.replace(/^<script\b/, '').replace(/\/?>$/, '');
        if (attributes.join(' ') !== opening.trim() || attributes.some((attr) => !/^(?:type|src|data-[a-z-]+)="[^"<>]*"$|^(?:defer|async)$|^data-[a-z-]+$/.test(attr))) errors.push(`${file}: malformed script tag ${open}`);
        if (/\bsrc=/.test(open) && !/^<script\s+src="\/assets\/[a-z0-9._/-]+(?:\?v=[a-f0-9]{8})?"(?:\s+defer)?><\/script>$/.test(fullTag)) errors.push(`${file}: invalid script source or closing tag ${fullTag}`);
      }
      const scriptSources = [...data.matchAll(/<script\s+src="([^"]+)"[^>]*>/g)].map((m) => m[1]);
      if (!scriptSources.some((src) => src.startsWith('/assets/js/theme.js?'))) errors.push(`${file}: theme.js must load from local assets`);
      if (file === 'aegisflow/index.html' || file === 'zh/aegisflow/index.html') {
        if (scriptSources.filter((src) => src.startsWith('/assets/js/copy.js?')).length !== 1) errors.push(`${file}: copy.js must load once on the feature page`);
      }
      if (file === 'index.html' || file === 'zh/index.html') {
        if (scriptSources.some((src) => /^\/assets\/js\/copy\.js(?:\?|$)/.test(src))) errors.push(`${file}: copy.js must not load on home`);
      }
      if (file !== '404.html') {
        const boot = options?.vendor?.['js/theme-boot.js']?.bytes ?? bootSource; // Source verification is supplied by build().
        if (!boot || !data.includes(`<script>${encode(boot).toString('utf8')}</script>`)) errors.push(`${file}: inline theme-boot differs from pinned source`);
      }
      if (file !== '404.html' && !options?.vendor?.['js/theme-boot.js']?.bytes && !bootSource) errors.push(`${file}: inline vendor source missing`);
    }
    if (file.endsWith('.js') && /\{\{asset:/.test(data)) errors.push(`${file}: asset token in JavaScript`);
  }
  for (const { file } of pages()) if (!outputs[file]?.length) errors.push(`${file}: missing page`);
  for (const key of ['sitemap.xml', 'robots.txt', 'llms.txt', '404.html', 'stats.json']) if (!outputs[key]) errors.push(`${key}: missing output`);
  const duplicates = new Set(); const seen = new Set();
  for (const file of ['index.html', 'zh/index.html', 'aegisflow/index.html', 'zh/aegisflow/index.html', '404.html']) {
    const marks = outputs[file]?.toString('utf8').match(/\sid="([^"]+)"/g);
    if (!marks) continue;
    for (const mark of marks) { if (seen.has(`${file}${mark}`)) duplicates.add(`${file}${mark}`); seen.add(`${file}${mark}`); }
  }
  for (const duplicate of duplicates) errors.push(`${duplicate}: duplicated id`);
  return { ok: errors.length === 0, errors };
}
