// Fish under the water are the first thing a player reads, so they are drawn bigger and darker than
// life: small fish a little, big ones a lot. This only changes how they look; bites, reach and the
// fight use the fish's real length.
const BIG = 1.6;   // metres: from here on a fish should look like trouble

export function boldShadows(shadows) {
  const set = shadows.set;
  const pose2 = {}, look2 = {};
  shadows.set = (i, pose, swim, look) => {
    const big = Math.min(1, Math.max(0, (pose.length - 0.5) / (BIG - 0.5)));
    Object.assign(pose2, pose);
    pose2.length = pose.length * (1.32 + 0.38 * big);
    // Drawn just under the surface: right where the lure would find it, and never cut by the sea floor.
    if (pose.y < -0.1) pose2.y = -0.1 + (pose.y + 0.1) * 0.12;
    pose2.width = (pose.width || 1) * (1.06 + 0.1 * big);
    Object.assign(look2, look);
    look2.opacity = Math.min(0.94, look.opacity * (1.35 + 0.35 * big));
    look2.blur = Math.max(0, (look.blur || 0) * (0.62 - 0.2 * big));
    set(i, pose2, swim, look2);
  };
  return shadows;
}
