// Co-op is off in every build (docs/MAKEOVER.md): sites allow no outside servers. Settings for a later version: config.js,
// loaded only when a build is made with NET=1. Friends on a site would use Bridge multiplayer instead.
export async function startNet() {
  if (__NET__) console.info('[net] co-op build:', (await import('./config.js')).PROTOCOL);
}
