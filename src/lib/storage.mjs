// Local project saving (browser localStorage; injectable store for tests).
export function saveProject(project,store=globalThis.localStorage){store.setItem(`yorkinfra-qs:${project.id}`,JSON.stringify({...project,savedAt:new Date().toISOString()}));return true}
export function loadProject(id,store=globalThis.localStorage){const raw=store.getItem(`yorkinfra-qs:${id}`);return raw?JSON.parse(raw):null}
export function listProjects(store=globalThis.localStorage){return Object.keys(store).filter(k=>k.startsWith('yorkinfra-qs:')).map(k=>k.slice(13))}
