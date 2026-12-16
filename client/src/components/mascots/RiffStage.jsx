import { Suspense, useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, useGLTF } from "@react-three/drei";
import { AnimationClip, AnimationMixer, Vector3 } from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { createFacialController } from "./facialController";

function Riff({ asset, clip, values, automatic, playing, closeUp, onReady }) {
  const gltf = useGLTF(asset, false, true);
  const model = useMemo(() => clone(gltf.scene), [gltf.scene]);
  const mixer = useMemo(() => new AnimationMixer(model), [model]);
  const facial = useMemo(() => createFacialController(model), [model]);
  const orbit = useRef();
  const elapsed = useRef(0);
  const firstFrame = useRef(false);
  const camera = useThree(state => state.camera);
  const clips = useMemo(() => gltf.animations.map(source => {
    const bodyTracks = source.tracks.filter(track => !track.name.includes(".morphTargetInfluences"));
    return new AnimationClip(source.name, source.duration, bodyTracks);
  }), [gltf.animations]);

  useEffect(() => {
    const source = clips.find(item => item.name === clip) ?? clips[0];
    if (!source) return;
    const action = mixer.clipAction(source);
    action.reset().play();
    mixer.update(0);
    return () => action.stop();
  }, [clip, clips, mixer]);

  useEffect(() => {
    return () => mixer.uncacheRoot(model);
  }, [mixer, model]);

  useEffect(() => {
    model.traverse(object => {
      if (!object.isMesh) return;
      object.castShadow = !object.name.includes("Eyelid") && !object.name.startsWith("LidCorner_");
      object.receiveShadow = true;
      object.frustumCulled = false;
    });
  }, [model]);

  useEffect(() => {
    const target = closeUp ? new Vector3(0, 1.55, 0) : new Vector3(0, .90, 0);
    camera.position.copy(target).add(closeUp ? new Vector3(.13, .02, .99) : new Vector3(.40, .16, 3.2));
    orbit.current?.target.copy(target);
    orbit.current?.update();
  }, [camera, closeUp]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, .08);
    if (playing) {
      mixer.update(dt);
      elapsed.current += dt;
    }
    const time = elapsed.current;
    const blinkPhase = (time + 1.1) % 4.4;
    const blink = playing && automatic && blinkPhase < .22 ? Math.sin(Math.PI * blinkPhase / .22) : 0;
    const look = automatic && playing ? Math.sin(time * .9) * .30 : 0;
    const reactPhase = (time + .8) % 7;
    const reaction = automatic && playing && clip === "Idle" && reactPhase < .9
      ? .57 * Math.sin(Math.PI * reactPhase / .9) ** 2 : 0;
    facial.apply({
      ...values,
      jawOpen: Math.max(values.jawOpen ?? 0, reaction),
      mouthSmileLeft: Math.max(values.mouthSmileLeft ?? 0, .45 * reaction),
      mouthSmileRight: Math.max(values.mouthSmileRight ?? 0, .25 * reaction),
      browInnerUp: Math.max(values.browInnerUp ?? 0, .3 * reaction),
      eyeBlinkLeft: Math.max(values.eyeBlinkLeft ?? 0, blink),
      eyeBlinkRight: Math.max(values.eyeBlinkRight ?? 0, blink),
      lookLeft: Math.max(values.lookLeft ?? 0, -look),
      lookRight: Math.max(values.lookRight ?? 0, look),
    }, dt);
    if (!firstFrame.current) {
      firstFrame.current = true;
      onReady(facial.available, clips.map(item => item.name));
    }
  });

  return (
    <>
      <primitive object={model} dispose={null} />
      <OrbitControls ref={orbit} enablePan={false} minDistance={.66} maxDistance={5} maxPolarAngle={Math.PI * .57} />
    </>
  );
}

function ContextGuard({ onFailure }) {
  const canvas = useThree(state => state.gl.domElement);
  useEffect(() => {
    const handleLoss = event => {
      event.preventDefault();
      onFailure();
    };
    canvas.addEventListener("webglcontextlost", handleLoss);
    return () => canvas.removeEventListener("webglcontextlost", handleLoss);
  }, [canvas, onFailure]);
  return null;
}

export default function RiffStage({ night, onFailure, ...props }) {
  return (
    <Canvas shadows dpr={[1, 1.5]} camera={{ fov: 38, near: .025, far: 30 }} gl={{ antialias: true }}
      fallback={<div className="riff-lab-message" role="status">WebGL недоступен. Ниже можно вернуться к превью.</div>}>
      <color attach="background" args={[night ? "#1d2742" : "#dfeee9"]} />
      <hemisphereLight args={[night ? "#aabaff" : "#fff4e9", night ? "#494b74" : "#b5b5ca", night ? 1.1 : 2.1]} />
      <directionalLight position={[-3, 4, 4]} color={night ? "#b8ccff" : "#fff1dc"} intensity={night ? 1.45 : 2.6}
        castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-.0003} shadow-normalBias={.012}
        shadow-camera-left={-2} shadow-camera-right={2} shadow-camera-top={2} shadow-camera-bottom={-2} />
      <directionalLight position={[2, 2, -3]} color={night ? "#b6a4ff" : "#c9d5ff"} intensity={night ? 1.8 : 1.3} />
      <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, -.016, 0]}>
        <planeGeometry args={[18, 18]} />
        <shadowMaterial transparent opacity={night ? .32 : .18} />
      </mesh>
      <ContextGuard onFailure={onFailure} />
      <Suspense fallback={null}><Riff {...props} /></Suspense>
    </Canvas>
  );
}
