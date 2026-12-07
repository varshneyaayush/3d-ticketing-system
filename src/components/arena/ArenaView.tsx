"use client";

import dynamic from "next/dynamic";
import { Component, useEffect, useState, type ReactNode } from "react";
import type { SceneProps } from "./ArenaScene";
import { Spinner } from "@/components/ui/Shared";

// The 3D scene is code-split and only loaded in the browser.
const ArenaScene = dynamic(() => import("./ArenaScene"), { ssr: false });

export function supportsWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

class Boundary extends Component<{ children: ReactNode; onError: () => void }, { err: boolean }> {
  state = { err: false };
  static getDerivedStateFromError() {
    return { err: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.err ? null : this.props.children;
  }
}

export default function ArenaView({
  fallback,
  onUnsupported,
  ...props
}: SceneProps & { fallback?: ReactNode; onUnsupported?: () => void }) {
  const [ready, setReady] = useState(false);
  const [gl, setGl] = useState<boolean | null>(null);

  useEffect(() => {
    const ok = supportsWebGL();
    setGl(ok);
    if (!ok) onUnsupported?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (gl === false) return <>{fallback}</>;

  return (
    <div className="relative h-full w-full">
      {gl && (
        <Boundary
          onError={() => {
            setGl(false);
            onUnsupported?.();
          }}
        >
          <ArenaScene
            {...props}
            onReady={() => {
              setReady(true);
              props.onReady?.();
            }}
          />
        </Boundary>
      )}
      <div
        className={`pointer-events-none absolute inset-0 grid place-items-center bg-[#08020a] transition-opacity duration-700 ${
          ready ? "opacity-0" : "opacity-100"
        }`}
      >
        <Spinner label="Building the arena" />
      </div>
    </div>
  );
}
