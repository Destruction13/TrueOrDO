// Each streak shares a landing time and coordinate with its impact. The scene
// geometry comes from the canal plate, so the shader can stay stateless.
export const canalRain = `
  float canalRainHash(vec2 point) {
    vec3 cell = fract(vec3(point.xyx) * vec3(0.1031, 0.1099, 0.0973));
    cell += dot(cell, cell.yzx + 33.33);
    return fract((cell.x + cell.y) * cell.z);
  }

  float arcadePavement(vec2 point) {
    float inner = 0.846 - point.x * 0.16;
    float outer = 0.954 - point.x * 0.63;
    return smoothstep(0.007, 0.018, point.x) *
      (1.0 - smoothstep(0.217, 0.242, point.x)) *
      smoothstep(inner, inner + 0.009, point.y) *
      (1.0 - smoothstep(outer - 0.012, outer, point.y));
  }

  float canalRainStreak(vec2 uv, float lane, float wind, float head, float tail, float width) {
    float horizontalDistance = abs(uv.x - uv.y * wind - lane);
    float across = 1.0 - smoothstep(width * 0.25, width, horizontalDistance);
    return across *
      smoothstep(head - tail, head - 0.003, uv.y) *
      (1.0 - smoothstep(head - 0.001, head + 0.0017, uv.y));
  }

  float canalRainRing(vec2 uv, vec2 impact, float age, float energy) {
    const float lifetime = 0.43;
    float phase = age / lifetime;
    if (phase < 0.0 || phase >= 1.0) return 0.0;

    // From this shallow viewing angle the circle projects to a low ellipse.
    vec2 delta = uv - impact;
    delta.y *= mix(5.4, 3.1, smoothstep(0.82, 0.99, impact.y));
    float distanceToHit = length(delta);
    float radius = mix(0.0012, 0.0118 * energy, phase);
    float rim = 1.0 - smoothstep(0.00048, 0.00175, abs(distanceToHit - radius));
    float secondRim = 1.0 - smoothstep(0.00034, 0.00135, abs(distanceToHit - radius * 0.64));
    float onset = smoothstep(0.0, 0.12, phase);
    float decay = 1.0 - smoothstep(0.28, 1.0, phase);
    float splash = (1.0 - smoothstep(0.0, 0.0023, distanceToHit)) *
      (1.0 - smoothstep(0.0, 0.24, phase));
    return (rim + secondRim * smoothstep(0.23, 0.43, phase) * 0.33) * onset * decay +
      splash * 0.57;
  }

  float canalRainPavementSplash(vec2 uv, vec2 impact, float age) {
    const float lifetime = 0.19;
    float phase = age / lifetime;
    if (phase < 0.0 || phase >= 1.0) return 0.0;

    vec2 delta = (uv - impact) * vec2(1.0, 1.8);
    vec2 rebound = vec2(phase * 0.0042, -phase * (1.0 - phase) * 0.018);
    float spark = 1.0 - smoothstep(0.0003, 0.0019, length(vec2(abs(delta.x), delta.y) - rebound));
    float pinprick = 1.0 - smoothstep(0.0004, 0.0023, length(delta));
    return (spark * 0.68 + pinprick * (1.0 - phase) * 0.72) * (1.0 - phase);
  }

  vec2 canalRainNearLane(vec2 uv, float time, float index, float pavement) {
    const float density = 71.0;
    const float wind = 0.14;
    float clock = time + canalRainHash(vec2(index, 17.0)) * 11.0;
    float duration = mix(1.04, 1.66, canalRainHash(vec2(index, 38.0)));
    float cycle = floor(clock / duration);
    float age = clock - cycle * duration;
    vec2 seed = vec2(index, cycle) + pavement * 79.0;

    float lane = (index + mix(0.29, 0.71, canalRainHash(seed + 5.0))) / density;
    float depth = canalRainHash(seed + 23.0);
    float impactY = mix(0.824, 0.994, depth);
    if (pavement > 0.0) impactY = mix(0.819, 0.948, depth);
    vec2 impact = vec2(lane + impactY * wind, impactY);
    float flight = max(0.35, duration - (pavement > 0.0 ? 0.22 : 0.45));
    float hitAge = age - flight;
    float energy = mix(0.66, 1.21, canalRainHash(seed + 37.0));
    float landing = pavement > 0.0 ? arcadePavement(impact) : canalWaterMask(impact);

    float moving = 0.0;
    float splash = 0.0;
    if (landing > 0.01) {
      if (hitAge < 0.0) {
        float height = mix(0.66, 1.02, canalRainHash(seed + 51.0));
        float head = impactY - height * (1.0 - age / flight);
        moving = canalRainStreak(uv, lane, wind, head, 0.027 * energy, 0.001 * energy);
      } else if (abs(uv.x - impact.x) < 0.018 && abs(uv.y - impact.y) < 0.009) {
        if (pavement > 0.0) {
          splash = canalRainPavementSplash(uv, impact, hitAge) * arcadePavement(uv);
        } else {
          splash = canalRainRing(uv, impact, hitAge, energy) * canalWaterMask(uv);
        }
      }
    }
    return vec2(moving, splash) * landing * energy;
  }

  float canalRainFarStreak(vec2 uv, float time) {
    const float wind = 0.18;
    const float density = 137.0;
    float index = floor((uv.x - uv.y * wind) * density);
    float duration = mix(1.02, 1.43, canalRainHash(vec2(index, 41.0)));
    float clock = time + canalRainHash(vec2(index, 11.0)) * 9.0;
    float cycle = floor(clock / duration);
    float age = clock - cycle * duration;
    vec2 seed = vec2(index, cycle);
    float lane = (index + mix(0.33, 0.67, canalRainHash(seed + 28.0))) / density;
    float depth = canalRainHash(seed + 47.0);
    float x = lane + 0.80 * wind;
    float impactY = mix(0.769, 0.832, depth);

    // Distant streaks terminate above the visible floor of either bank.
    if (x < 0.26) {
      impactY = min(impactY, 0.926 - x * 0.45);
    } else if (x > 0.79) {
      impactY = min(impactY, 0.76 + (x - 0.79) * 0.12);
    }
    float flight = duration - 0.14;
    if (age >= flight) return 0.0;
    float head = impactY - (0.83 + depth * 0.17) * (1.0 - age / flight);
    return canalRainStreak(uv, lane, wind, head, 0.015 + depth * 0.008, 0.00087) *
      mix(0.35, 0.95, depth);
  }

  vec3 renderCanalRain(vec2 uv, float time) {
    float index = floor((uv.x - uv.y * 0.14) * 71.0);
    vec2 canal = canalRainNearLane(uv, time, index, 0.0);
    vec2 paving = vec2(0.0);
    if (uv.x < 0.245) paving = canalRainNearLane(uv, time, index, 1.0);

    // Expanded rings cross lane boundaries. Read neighboring lanes only close
    // to the surfaces, never in the upper part of the painting.
    if (uv.y > 0.81) {
      for (int offset = -1; offset <= 1; offset += 2) {
        float neighbor = index + float(offset);
        canal.y += canalRainNearLane(uv, time, neighbor, 0.0).y;
        if (uv.x < 0.245) paving.y += canalRainNearLane(uv, time, neighbor, 1.0).y;
      }
    }

    float distant = canalRainFarStreak(uv, time);
    return vec3(0.28, 0.22, 0.38) * (canal.x + paving.x) +
      vec3(0.18, 0.14, 0.25) * distant +
      vec3(0.35, 0.23, 0.48) * canal.y +
      vec3(0.40, 0.23, 0.40) * paving.y;
  }
`;
