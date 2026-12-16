// Reference geometry in pixels of the unscaled 1672 × 941 night-canal illustration.
export const canalGeometry = `
  float canalWaterMask(vec2 uv) {
    vec2 pixel = uv * vec2(1672.0, 941.0);
    // Follow the left retaining wall. Leave an inward margin for displaced texture samples.
    float leftEdge = mix(455.0, 356.0, clamp((pixel.y - 766.0) / 175.0, 0.0, 1.0));
    // Clear the bridge in the middle, the torii feet and the raised right quay.
    float farEdge = mix(766.0, 780.0, smoothstep(1370.0, 1672.0, pixel.x));
    return smoothstep(leftEdge, leftEdge + 14.0, pixel.x) *
      smoothstep(farEdge, farEdge + 14.0, pixel.y);
  }

  float canalSakuraMask(vec2 uv) {
    vec2 pixel = uv * vec2(1672.0, 941.0);
    float canopyTop = mix(542.0, 507.0, smoothstep(1485.0, 1531.0, pixel.x));
    canopyTop -= 54.0 * smoothstep(1535.0, 1640.0, pixel.x);
    float canopyBottom = 588.0 + 50.0 * smoothstep(1489.0, 1526.0, pixel.x);
    canopyBottom -= 29.0 * smoothstep(1637.0, 1672.0, pixel.x);
    return smoothstep(1485.0, 1505.0, pixel.x) *
      smoothstep(canopyTop, canopyTop + 12.0, pixel.y) *
      (1.0 - smoothstep(canopyBottom - 17.0, canopyBottom, pixel.y));
  }
`;
