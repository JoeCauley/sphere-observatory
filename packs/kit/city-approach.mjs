// The City pitches up and turns as the distance to its streets falls by ratio.
// The flight to its border uses the same view until it lines up with the door.
export const cityStreetHeightM = 60;
export function cityApproachView(heightM, topM = 1500000) {
  const remaining = Math.max(0, Math.min(1, Math.log(Math.max(cityStreetHeightM, heightM) / cityStreetHeightM) /
    Math.log(Math.max(cityStreetHeightM + 1, topM) / cityStreetHeightM)));
  return {yaw: -1.6 * remaining, pitch: -.32 - 1.18 * remaining};
}
