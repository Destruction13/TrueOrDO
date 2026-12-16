import { useEffect, useRef } from "react";
import { GAME_IDS, useSettings } from "../../context/SettingsContext";
import { canalGeometry } from "./aliasCanalGeometry";
import { canalRain } from "./aliasCanalRain";
import "./AliasRoomAtmosphere.css";

const desktopMotion = "(min-width: 960px) and (pointer: fine) and (hover: hover) and (prefers-reduced-motion: no-preference) and (forced-colors: none)";
const nightImage = "/illustrations/alias/japan/night-canal.webp";
const nightAnchor = 0.64;
const frameDuration = 1000 / 24;
const sampleFrames = 16;
const maxSlowFrames = 4;
const stormCycle = 31.7;
const firstStrike = 4.9;
const secondStrike = 17.2;
const thunderDelay = 0.85;

function lightningAge(elapsed) {
  const phase = elapsed % stormCycle;
  if (phase >= secondStrike) return phase - secondStrike;
  if (phase >= firstStrike) return phase - firstStrike;
  return phase + stormCycle - secondStrike;
}

const vertexShader = `
  attribute vec2 a_position;
  varying vec2 v_point;
  void main() {
    v_point = vec2(a_position.x + 1.0, 1.0 - a_position.y) * 0.5;
    gl_Position = vec4(a_position, 0.0, 1.0);
  }
`;

const daylight = `
  float sway = sin(u_time * 0.42) * 0.018;
  float diagonal = v_point.x - v_point.y * 0.40 + sway;
  float source = 1.0 - smoothstep(0.08, 0.74, v_point.x);
  float silk = band(diagonal, 0.12, 0.075) + band(diagonal, 0.32, 0.052) * 0.6;
  float reflection = glow(vec2(0.24, 1.06), vec2(2.85, 3.2));
  reflection *= band(diagonal + sin(v_point.x * 12.0 - u_time * 0.55) * 0.015, -0.13, 0.11);
  float amber = silk * source * 0.055;
  float prism = (band(diagonal, 0.21, 0.03) * source + reflection) * 0.024;
  vec3 color = vec3(1.0, 0.94, 0.74) * amber + vec3(1.0, 0.91, 0.84) * prism;
  gl_FragColor = vec4(color, amber + prism);
`;


const nightFunctions = `
  ${canalGeometry}
  ${canalRain}

  float fixedLight(vec2 point, vec2 center, vec2 stretch) {
    vec2 delta = (point - center) * stretch;
    return exp(-dot(delta, delta));
  }

  float segmentDistance(vec2 point, vec2 start, vec2 end) {
    vec2 line = end - start;
    vec2 fromStart = point - start;
    return length(fromStart - line * clamp(dot(fromStart, line) / dot(line, line), 0.0, 1.0));
  }

  float lampDropout(float time, float start, float end, float slope) {
    return smoothstep(start, start + slope, time) * (1.0 - smoothstep(end, end + slope, time));
  }

  float tubePowerAt(float time) {
    float group = floor((time + 0.15) / 4.7);
    float phase = mod(time + 0.15, 4.7) + sin(group * 2.399) * 0.33;
    float firstFault = max(lampDropout(phase, 0.43, 0.79, 0.09), lampDropout(phase, 0.95, 1.08, 0.05));
    firstFault = max(firstFault, lampDropout(phase, 1.25, 1.52, 0.17) * 0.77);
    float secondFault = max(lampDropout(phase, 3.01, 3.22, 0.14), lampDropout(phase, 3.47, 3.63, 0.06) * 0.73);
    return 0.86 + 0.10 * sin(time * 1.76) - 0.84 * max(firstFault, secondFault);
  }
`;

const nightCanal = `
  vec2 uv = (v_point - u_anchor) * u_crop + u_anchor;
  vec3 painted = texture2D(u_scene, uv).rgb;
  vec3 material = painted;
  float materialAlpha = 0.0;

  float water = canalWaterMask(uv);
  if (water > 0.0) {
    float depth = smoothstep(0.814, 0.98, uv.y);
    float ripple = sin(uv.y * 201.0 + uv.x * 25.0 - u_waterTime * 2.45);
    float wake = sin(uv.y * 126.0 - uv.x * 17.0 - u_waterTime * 1.17);
    float crossWave = sin(uv.y * 322.0 + uv.x * 62.0 + u_waterTime * 3.4);
    vec2 displacement = vec2(
      (ripple * 0.0034 + wake * 0.0023 + crossWave * 0.0013) * (0.37 + 0.63 * depth),
      (ripple * 0.0015 + wake * 0.0007) * (0.34 + 0.66 * depth)
    );
    vec2 source = uv + displacement * water;
    float sourceWater = canalWaterMask(source);
    if (sourceWater > 0.0) {
      material = texture2D(u_scene, source).rgb * (1.0 + ripple * 0.065 + crossWave * 0.036);
      materialAlpha = water * sourceWater;
    }
  }

  float sakura = canalSakuraMask(uv);
  if (sakura > 0.0) {
    float blossomWeight = smoothstep(0.035, 0.20, painted.r - painted.g) *
      smoothstep(0.022, 0.14, painted.b - painted.g);
    float sway = sin(u_sakuraTime * 1.18 + (1.0 - uv.x) * 18.0);
    float flutter = sin(u_sakuraTime * 2.5 + uv.y * 24.0);
    float tip = 0.24 + 0.76 * (1.0 - smoothstep(0.90, 0.997, uv.x));
    vec2 bend = vec2(sway * 0.0033 + flutter * 0.0010, sway * 0.0032 - flutter * 0.0019);
    vec2 source = uv + bend * tip * sakura;
    float sourceSakura = canalSakuraMask(source);
    if (sourceSakura > 0.0) {
      vec3 shifted = texture2D(u_scene, source).rgb;
      float shiftedBlossom = smoothstep(0.035, 0.20, shifted.r - shifted.g) *
        smoothstep(0.022, 0.14, shifted.b - shifted.g);
      material = shifted;
      materialAlpha = sakura * sourceSakura * max(blossomWeight, shiftedBlossom);
    }
  }

  float purpleEmission = smoothstep(0.29, 0.8, max(painted.r, painted.b)) *
    smoothstep(0.025, 0.26, painted.b - painted.g);
  float tube = fixedLight(uv, vec2(0.039, 0.501), vec2(36.0, 26.0));
  float screen = fixedLight(uv, vec2(0.056, 0.666), vec2(46.0, 23.0));
  float tubePower = clamp(tubePowerAt(u_lampTime), 0.0, 1.0);
  float tubeColor = tube * purpleEmission;
  if (tubeColor > 0.008) {
    material = painted * mix(0.20, 1.16, tubePower);
    materialAlpha = min(1.0, tubeColor * 1.8);
  }
  float screenPower = 0.37 + 0.15 * sin(u_lampTime * 2.0 + 2.0);
  vec3 arcade = vec3(0.31, 0.075, 0.46) * purpleEmission * (tube * tubePower + screen * screenPower);
  arcade += vec3(0.032, 0.010, 0.053) * tube * tubePower;

  float cloudPulse = smoothstep(0.0, 0.09, u_lightningAge) *
    (1.0 - smoothstep(0.12, 0.78, u_lightningAge));
  float ridge = 0.40 - max(uv.x - 0.73, 0.0) * 0.8;
  float sky = 1.0 - smoothstep(ridge - 0.035, ridge, uv.y);
  float clouds = fixedLight(uv, vec2(0.805, 0.265), vec2(7.0, 5.4)) *
    (0.54 + 0.46 * fixedLight(uv, vec2(0.755, 0.36), vec2(10.0, 6.5)));
  vec3 storm = vec3(0.22, 0.16, 0.34) * clouds * sky * cloudPulse;
  if (u_lightningAge < 0.4) {
    float bolt = segmentDistance(uv, vec2(0.842, 0.187), vec2(0.821, 0.232));
    bolt = min(bolt, segmentDistance(uv, vec2(0.821, 0.232), vec2(0.826, 0.235)));
    bolt = min(bolt, segmentDistance(uv, vec2(0.826, 0.235), vec2(0.795, 0.293)));
    bolt = min(bolt, segmentDistance(uv, vec2(0.795, 0.293), vec2(0.801, 0.295)));
    bolt = min(bolt, segmentDistance(uv, vec2(0.801, 0.295), vec2(0.779, 0.359)));
    float branch = segmentDistance(uv, vec2(0.811, 0.265), vec2(0.829, 0.281));
    branch = min(branch, segmentDistance(uv, vec2(0.829, 0.281), vec2(0.827, 0.314)));
    float visibleBolt = (1.0 - smoothstep(0.0004, 0.004, bolt)) * 0.37;
    visibleBolt += (1.0 - smoothstep(0.0002, 0.002, branch)) * 0.14;
    storm += vec3(0.67, 0.52, 0.84) * visibleBolt * sky * band(u_lightningAge, 0.12, 0.12);
  }

  float rainLight = 0.55 + tube * 0.6 + clouds * sky * cloudPulse * 0.55;
  vec3 rain = renderCanalRain(uv, u_rainTime) * rainLight;

  vec3 light = clamp(arcade + storm + rain, 0.0, 1.0);
  float lightAlpha = max(max(light.r, light.g), light.b);
  vec3 shadedMaterial = mix(painted, material, materialAlpha);
  // Pre-multiplied pixels replace only the masked surfaces. Lights blend over the still image.
  vec3 frame = material * materialAlpha + (1.0 - shadedMaterial) * light +
    painted * (1.0 - materialAlpha) * lightAlpha;
  gl_FragColor = vec4(frame, materialAlpha + (1.0 - materialAlpha) * lightAlpha);
`;

function createAtmosphereRenderer(canvas, image) {
  const gl = canvas.getContext("webgl", {
    antialias: false,
    alpha: true,
    premultipliedAlpha: true,
    depth: false,
    stencil: false,
    powerPreference: "low-power",
    failIfMajorPerformanceCaveat: true,
  });
  if (!gl) return null;

  const vertex = gl.createShader(gl.VERTEX_SHADER);
  const fragment = gl.createShader(gl.FRAGMENT_SHADER);
  const program = gl.createProgram();
  const triangle = gl.createBuffer();
  const texture = image && gl.createTexture();

  function dispose() {
    if (texture) gl.deleteTexture(texture);
    gl.deleteBuffer(triangle);
    gl.deleteProgram(program);
  }

  if (vertex && fragment && program && triangle) {
    gl.shaderSource(vertex, vertexShader);
    gl.shaderSource(fragment, `
      #ifdef GL_FRAGMENT_PRECISION_HIGH
      precision highp float;
      #else
      precision mediump float;
      #endif
      varying vec2 v_point;
      uniform float u_time;
      uniform float u_lightningAge;
      uniform float u_waterTime;
      uniform float u_sakuraTime;
      uniform float u_lampTime;
      uniform float u_rainTime;
      uniform vec2 u_crop;
      uniform vec2 u_anchor;
      uniform sampler2D u_scene;

      float band(float coordinate, float center, float radius) {
        return 1.0 - smoothstep(0.0, radius, abs(coordinate - center));
      }

      float glow(vec2 center, vec2 stretch) {
        vec2 point = (v_point - center) * stretch;
        return exp(-dot(point, point) * 2.7);
      }

      ${image ? nightFunctions : ""}

      void main() {
        ${image ? nightCanal : daylight}
      }
    `);
    gl.compileShader(vertex);
    gl.compileShader(fragment);
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.bindAttribLocation(program, 0, "a_position");
    gl.linkProgram(program);
  }

  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!program || !triangle || (image && !texture) || !gl.getProgramParameter(program, gl.LINK_STATUS)) {
    dispose();
    return null;
  }

  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, triangle);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const time = gl.getUniformLocation(program, "u_time");
  const crop = gl.getUniformLocation(program, "u_crop");
  const strikeTime = gl.getUniformLocation(program, "u_lightningAge");
  const surfaceTimes = image
    ? ["u_waterTime", "u_sakuraTime", "u_lampTime", "u_rainTime"].map((name) => gl.getUniformLocation(program, name))
    : [];

  if (texture) {
    try {
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      if (gl.getError() !== gl.NO_ERROR) {
        dispose();
        return null;
      }
      gl.uniform1i(gl.getUniformLocation(program, "u_scene"), 0);
      gl.uniform2f(gl.getUniformLocation(program, "u_anchor"), nightAnchor, 0.5);
    } catch (error) {
      dispose();
      throw error;
    }
  }

  return {
    resize() {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const maxPixels = image ? 420_000 : 180_000;
      const scale = Math.min(image ? 0.8 : 0.5, Math.sqrt(maxPixels / Math.max(1, width * height)));
      const bufferWidth = Math.max(1, Math.floor(width * scale));
      const bufferHeight = Math.max(1, Math.floor(height * scale));

      if (canvas.width !== bufferWidth || canvas.height !== bufferHeight) {
        canvas.width = bufferWidth;
        canvas.height = bufferHeight;
        gl.viewport(0, 0, bufferWidth, bufferHeight);
      }

      if (image && width && height) {
        // Same cover transform and anchor as the static artwork.
        const ratio = width / height / (image.naturalWidth / image.naturalHeight);
        gl.uniform2f(crop, Math.min(1, ratio), Math.min(1, 1 / ratio));
      }
    },
    draw(elapsed, sinceStrike) {
      if (time) gl.uniform1f(time, elapsed);
      for (const clock of surfaceTimes) gl.uniform1f(clock, elapsed);
      if (strikeTime) gl.uniform1f(strikeTime, sinceStrike);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose,
  };
}

export default function AliasRoomAtmosphere({ theme, paused, onThunder }) {
  const stageRef = useRef(null);
  const canvasRef = useRef(null);
  const nightImageRef = useRef(null);
  const thunderRef = useRef(onThunder);
  const { isShadersDisabled } = useSettings();
  const disabled = paused || isShadersDisabled(GAME_IDS.ALIAS);

  useEffect(() => {
    thunderRef.current = onThunder;
  }, [onThunder]);

  useEffect(() => {
    if (disabled) return;

    const stage = stageRef.current;
    const canvas = canvasRef.current;
    const eligible = window.matchMedia(desktopMotion);
    const saveData = navigator.connection;
    const limitedDevice = theme === "night" && (
      navigator.deviceMemory <= 4 || navigator.hardwareConcurrency <= 4
    );
    let renderer;
    let frameId;
    let startupTimer;
    let startAttempt = 0;
    let finished = false;

    function stop() {
      startAttempt++;
      window.clearTimeout(startupTimer);
      window.cancelAnimationFrame(frameId);
      stage.dataset.atmosphereMode = "static";
    }

    function useStatic() {
      finished = true;
      stop();
      renderer?.dispose();
      renderer = undefined;
    }

    function resize() {
      if (!document.hidden) renderer?.resize();
    }

    function canAnimate() {
      return !document.hidden && eligible.matches && !saveData?.saveData && !limitedDevice;
    }

    async function start() {
      if (!canAnimate()) return;
      const attempt = startAttempt;
      try {
        const image = nightImageRef.current;
        if (image && !renderer) await image.decode();
        if (attempt !== startAttempt || finished) return;
        renderer ??= createAtmosphereRenderer(canvas, image);
        if (!renderer) {
          useStatic();
          return;
        }
        renderer.resize();
      } catch {
        if (attempt === startAttempt) useStatic();
        return;
      }

      // Sample the live game page with the same draw rate used after opt-in.
      let startedAt;
      let previousFrame;
      let previousDraw;
      let nextDraw;
      let longestRefreshGap = 0;
      let measuredFrames = 0;
      let slowFrames = 0;
      let probing = true;
      let previousStrike = thunderDelay;
      stage.dataset.atmosphereMode = "sampling";

      function frame(now) {
        startedAt ??= now;
        nextDraw ??= now;
        longestRefreshGap = Math.max(longestRefreshGap, now - (previousFrame ?? now));
        previousFrame = now;

        if (now >= nextDraw) {
          const drawStart = performance.now();
          const elapsed = (now - startedAt) / 1000;
          const sinceStrike = theme === "night" ? lightningAge(elapsed) : 0;
          renderer.draw(elapsed % 600, sinceStrike);
          const drawCost = performance.now() - drawStart;
          if (theme === "night" && !probing && previousStrike < thunderDelay && sinceStrike >= thunderDelay && sinceStrike < 2) {
            thunderRef.current?.();
          }
          previousStrike = sinceStrike;
          nextDraw = Math.max(now + 12, nextDraw + frameDuration);

          // Count actual draws so high-refresh displays get a full render sample.
          if (previousDraw !== undefined && now - startedAt > 105) {
            measuredFrames++;
            const delayed = now - previousDraw > (probing ? 60 : 75);
            const skippedRefresh = longestRefreshGap > (probing ? 29 : 44);
            if (delayed || skippedRefresh || drawCost > 4) slowFrames++;
            if (measuredFrames === sampleFrames) {
              if (slowFrames > maxSlowFrames) {
                useStatic();
                return;
              }
              if (probing) {
                probing = false;
                stage.dataset.atmosphereMode = "animated";
              }
              measuredFrames = 0;
              slowFrames = 0;
            }
          }
          previousDraw = now;
          longestRefreshGap = 0;
        }
        frameId = window.requestAnimationFrame(frame);
      }

      frameId = window.requestAnimationFrame(frame);
    }

    function sync() {
      stop();
      if (!finished && canAnimate()) {
        startupTimer = window.setTimeout(start, 320);
      }
    }

    eligible.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    saveData?.addEventListener("change", sync);
    window.addEventListener("resize", resize);
    canvas.addEventListener("webglcontextlost", useStatic);
    sync();

    return () => {
      eligible.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
      saveData?.removeEventListener("change", sync);
      window.removeEventListener("resize", resize);
      canvas.removeEventListener("webglcontextlost", useStatic);
      useStatic();
    };
  }, [disabled, theme]);

  return (
    <div ref={stageRef} className="alias-room-atmosphere" data-light={theme} data-atmosphere-mode="static" aria-hidden="true">
      <div className="alias-room-atmosphere__scene" style={{ "--canal-anchor": `${nightAnchor * 100}%` }}>
        {theme === "night" && <img ref={nightImageRef} className="alias-room-atmosphere__image" src={nightImage} alt="" decoding="async" />}
        {!disabled && <canvas ref={canvasRef} className="alias-room-atmosphere__canvas" width="1" height="1" />}
      </div>
    </div>
  );
}
