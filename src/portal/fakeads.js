// Test ads (?fakeads=1 on localhost): one second, clearly marked, always watched to the end.
export async function fakeAd(kind, placement) {
  const el = document.createElement('div');
  el.id = 'fake-ad';
  el.textContent = `TEST AD (${kind}: ${placement})`;
  el.style.cssText = 'position:fixed;inset:0;z-index:99999;display:grid;place-items:center;background:#111;color:#fff;font:700 22px sans-serif;text-align:center';
  document.body.append(el);
  await new Promise((r) => setTimeout(r, 1000));
  el.remove();
  return kind === 'rewarded' ? 'rewarded' : 'closed';
}
