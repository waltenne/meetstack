import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import type { ParticipantItem } from "./types.js";

export function BouncingDrawName({
  participants,
}: {
  participants: ParticipantItem[];
}) {
  const names = useMemo(
    () => participants.map((participant) => participant.name).filter(Boolean),
    [participants],
  );
  const [nameIndex, setNameIndex] = useState(0);
  const nameRef = useRef<HTMLSpanElement>(null);
  const motionRef = useRef({
    x: 24,
    y: 24,
    vx: 420,
    vy: 300,
    lastTime: 0,
    lastNameSwap: 0,
  });

  useEffect(() => {
    setNameIndex(0);
  }, [names.length]);

  useEffect(() => {
    if (names.length === 0 || typeof window === "undefined") {
      return undefined;
    }

    const element = nameRef.current;
    if (!element) {
      return undefined;
    }

    let animationFrame = 0;
    let obstacles: Array<{
      left: number;
      top: number;
      right: number;
      bottom: number;
    }> = [];
    let lastObstacleRead = 0;
    const padding = 10;
    const obstaclePadding = 12;
    const speed = Math.min(Math.max(window.innerWidth * 0.32, 430), 700);
    const angle = -0.62;
    const state = motionRef.current;

    state.vx = Math.cos(angle) * speed;
    state.vy = Math.sin(angle) * speed;
    state.lastTime = 0;
    state.lastNameSwap = 0;

    const obstacleSelector = [
      '[data-sorteio-obstacle="true"]',
      ".sorteio-control-panel",
      ".section-surface",
      ".primary-cta",
      ".secondary-cta",
      '[role="dialog"]',
      "button",
      "input",
      "select",
    ].join(",");

    const readObstacles = () => {
      const nodes = Array.from(document.querySelectorAll(obstacleSelector));

      obstacles = nodes
        .filter((node) => node !== element && !element.contains(node))
        .map((node) => {
          const rect = node.getBoundingClientRect();
          return {
            left: rect.left - obstaclePadding,
            top: rect.top - obstaclePadding,
            right: rect.right + obstaclePadding,
            bottom: rect.bottom + obstaclePadding,
          };
        })
        .filter((rect) => {
          const width = rect.right - rect.left;
          const height = rect.bottom - rect.top;

          return (
            width > 6 &&
            height > 6 &&
            rect.right > 0 &&
            rect.bottom > 0 &&
            rect.left < window.innerWidth &&
            rect.top < window.innerHeight &&
            width < window.innerWidth * 0.92 &&
            height < window.innerHeight * 0.92
          );
        });
    };

    const rectFor = (x: number, y: number, width: number, height: number) => ({
      left: x,
      top: y,
      right: x + width,
      bottom: y + height,
    });

    const intersects = (
      first: { left: number; top: number; right: number; bottom: number },
      second: { left: number; top: number; right: number; bottom: number },
    ) => {
      return (
        first.left < second.right &&
        first.right > second.left &&
        first.top < second.bottom &&
        first.bottom > second.top
      );
    };

    const placeSafely = () => {
      readObstacles();
      const bounds = element.getBoundingClientRect();
      const width = bounds.width || 240;
      const height = bounds.height || 60;
      const maxX = Math.max(padding, window.innerWidth - width - padding);
      const maxY = Math.max(padding, window.innerHeight - height - padding);

      for (let attempt = 0; attempt < 40; attempt += 1) {
        const x = padding + Math.random() * Math.max(1, maxX - padding);
        const y = padding + Math.random() * Math.max(1, maxY - padding);
        const nextRect = rectFor(x, y, width, height);

        if (!obstacles.some((obstacle) => intersects(nextRect, obstacle))) {
          state.x = x;
          state.y = y;
          element.style.transform = `translate3d(${x}px, ${y}px, 0)`;
          return;
        }
      }

      state.x = padding;
      state.y = Math.max(padding, maxY);
      element.style.transform = `translate3d(${state.x}px, ${state.y}px, 0)`;
    };

    const clampToWindow = (
      position: { x: number; y: number },
      maxX: number,
      maxY: number,
    ) => {
      let { x, y } = position;
      let collided = false;

      if (x <= padding) {
        x = padding;
        state.vx = Math.abs(state.vx);
        collided = true;
      } else if (x >= maxX) {
        x = maxX;
        state.vx = -Math.abs(state.vx);
        collided = true;
      }

      if (y <= padding) {
        y = padding;
        state.vy = Math.abs(state.vy);
        collided = true;
      } else if (y >= maxY) {
        y = maxY;
        state.vy = -Math.abs(state.vy);
        collided = true;
      }

      return { x, y, collided };
    };

    const resolveObstacleCollisions = (
      position: { x: number; y: number },
      size: { width: number; height: number },
      maxX: number,
      maxY: number,
    ) => {
      let { x, y } = position;
      let collided = false;

      for (let pass = 0; pass < 2; pass += 1) {
        let resolvedThisPass = false;

        for (const obstacle of obstacles) {
          const currentRect = rectFor(x, y, size.width, size.height);

          if (!intersects(currentRect, obstacle)) {
            continue;
          }

          const overlapLeft = currentRect.right - obstacle.left;
          const overlapRight = obstacle.right - currentRect.left;
          const overlapTop = currentRect.bottom - obstacle.top;
          const overlapBottom = obstacle.bottom - currentRect.top;
          const minOverlap = Math.min(
            overlapLeft,
            overlapRight,
            overlapTop,
            overlapBottom,
          );

          if (minOverlap === overlapLeft) {
            x = obstacle.left - size.width;
            state.vx = -Math.abs(state.vx);
          } else if (minOverlap === overlapRight) {
            x = obstacle.right;
            state.vx = Math.abs(state.vx);
          } else if (minOverlap === overlapTop) {
            y = obstacle.top - size.height;
            state.vy = -Math.abs(state.vy);
          } else {
            y = obstacle.bottom;
            state.vy = Math.abs(state.vy);
          }

          x = Math.max(padding, Math.min(x, maxX));
          y = Math.max(padding, Math.min(y, maxY));
          collided = true;
          resolvedThisPass = true;
        }

        if (!resolvedThisPass) {
          break;
        }
      }

      return { x, y, collided };
    };

    const keepConstantSpeed = () => {
      const currentSpeed = Math.hypot(state.vx, state.vy) || speed;
      state.vx = (state.vx / currentSpeed) * speed;
      state.vy = (state.vy / currentSpeed) * speed;
    };

    const swapName = (time: number) => {
      if (time - state.lastNameSwap < 180) {
        return;
      }

      state.lastNameSwap = time;
      setNameIndex((currentIndex) => (currentIndex + 1) % names.length);
    };

    const tick = (time: number) => {
      if (!state.lastTime) {
        state.lastTime = time;
        placeSafely();
      }

      if (time - lastObstacleRead > 180) {
        readObstacles();
        lastObstacleRead = time;
      }

      const bounds = element.getBoundingClientRect();
      const width = bounds.width || 240;
      const height = bounds.height || 60;
      const maxX = Math.max(padding, window.innerWidth - width - padding);
      const maxY = Math.max(padding, window.innerHeight - height - padding);
      const delta = Math.min((time - state.lastTime) / 1000, 0.034);
      const stepCount = Math.max(1, Math.ceil((speed * delta) / 8));
      const stepDelta = delta / stepCount;
      const size = { width, height };
      let nextX = state.x;
      let nextY = state.y;
      let collided = false;

      for (let step = 0; step < stepCount; step += 1) {
        nextX += state.vx * stepDelta;
        nextY += state.vy * stepDelta;

        const bounded = clampToWindow({ x: nextX, y: nextY }, maxX, maxY);
        nextX = bounded.x;
        nextY = bounded.y;
        collided = collided || bounded.collided;

        const resolved = resolveObstacleCollisions(
          { x: nextX, y: nextY },
          size,
          maxX,
          maxY,
        );
        nextX = resolved.x;
        nextY = resolved.y;
        collided = collided || resolved.collided;

        keepConstantSpeed();
      }

      state.x = nextX;
      state.y = nextY;
      state.lastTime = time;

      if (collided) {
        swapName(time);
      }

      element.style.transform = `translate3d(${nextX}px, ${nextY}px, 0)`;
      animationFrame = window.requestAnimationFrame(tick);
    };

    animationFrame = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(animationFrame);
    };
  }, [names]);

  if (names.length === 0) {
    return null;
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
      <span
        ref={nameRef}
        className="absolute left-0 top-0 max-w-[72vw] truncate whitespace-nowrap text-4xl font-black uppercase text-white md:text-7xl"
        style={{
          textShadow:
            "0 3px 0 rgba(0,0,0,0.92), 0 0 18px rgba(212,161,138,0.72), 0 0 34px rgba(0,0,0,0.8)",
          WebkitTextStroke: "1.5px rgba(0,0,0,0.9)",
          willChange: "transform",
        }}
      >
        {names[nameIndex % names.length]}
      </span>
    </div>
  );
}

export function NameCloud({
  participants,
  isDrawing = false,
}: {
  participants: ParticipantItem[];
  isDrawing?: boolean;
}) {
  const names = participants.slice(-120);

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {names.map((participant, index) => {
        const seed = hashString(
          `${participant.id}:${participant.name}:${index}`,
        );
        const path = dvdBouncePath(seed);
        const duration = (isDrawing ? 14 : 22) + (seed % 11) * 0.8;
        const opacity = isDrawing
          ? [0.08, 0.22, 0.34, 0.24, 0.1]
          : [0, 0.08, 0.18, 0.1, 0];
        const scale = 0.86 + (seed % 8) * 0.04;

        return (
          <motion.span
            key={participant.id}
            initial={{ x: path.x[0], y: path.y[0], opacity: opacity[0], scale }}
            animate={{
              x: path.x,
              y: path.y,
              opacity,
              scale,
              color: path.color,
              filter: isDrawing
                ? ["blur(0px)", "blur(1px)", "blur(0px)"]
                : "blur(0px)",
            }}
            transition={{
              x: {
                duration,
                repeat: Infinity,
                ease: "linear",
                delay: -path.xDelay,
              },
              y: {
                duration: duration * path.yRatio,
                repeat: Infinity,
                ease: "linear",
                delay: -path.yDelay,
              },
              opacity: {
                duration: duration * path.opacityRatio,
                repeat: Infinity,
                ease: "linear",
                delay: -path.opacityDelay,
              },
              color: {
                duration: 3.2 + path.colorOffset,
                repeat: Infinity,
                ease: "linear",
              },
              filter: {
                duration: 1.4 + path.blurOffset,
                repeat: Infinity,
                ease: "linear",
              },
            }}
            className="absolute left-0 top-0 max-w-[18rem] truncate whitespace-nowrap text-xl font-extrabold md:text-4xl"
            style={{
              textShadow:
                "0 0 10px currentColor, 0 0 22px currentColor, 0 2px 10px rgba(0,0,0,0.55)",
              WebkitTextStroke: "0.35px rgba(255,255,255,0.28)",
            }}
          >
            {participant.name}
          </motion.span>
        );
      })}
    </div>
  );
}

function hashString(value: string): number {
  return Array.from(value).reduce((hash, char) => {
    return (hash * 31 + char.charCodeAt(0)) >>> 0;
  }, 7);
}

interface DvdRoute {
  x: string[];
  y: string[];
  color: string[];
  yRatio: number;
  opacityRatio: number;
  xDelay: number;
  yDelay: number;
  opacityDelay: number;
  colorOffset: number;
  blurOffset: number;
}

function dvdBouncePath(seed: number): DvdRoute {
  const xMin = `${1 + (seed % 10)}vw`;
  const xMidA = `${20 + ((seed >> 2) % 22)}vw`;
  const xMidB = `${46 + ((seed >> 5) % 18)}vw`;
  const xMax = `${62 + ((seed >> 8) % 24)}vw`;
  const yMin = `${3 + ((seed >> 11) % 14)}vh`;
  const yMidA = `${24 + ((seed >> 14) % 18)}vh`;
  const yMidB = `${48 + ((seed >> 17) % 18)}vh`;
  const yMax = `${72 + ((seed >> 20) % 17)}vh`;
  const route = Math.abs(seed) % 12;
  const colorSet = [
    ["#d4a18a", "#ffffff", "#bad3be", "#d4a18a"],
    ["#ffffff", "#d4a18a", "#f1f3ee", "#ffffff"],
    ["#a8c5ae", "#d4a18a", "#ffffff", "#a8c5ae"],
  ][Math.abs(seed) % 3] ?? ["#d4a18a", "#ffffff", "#bad3be", "#d4a18a"];

  const routes: Array<{ x: string[]; y: string[] }> = [
    {
      x: [xMin, xMax, xMidA, xMax, xMin, xMidB],
      y: [yMin, yMax, yMidA, yMin, yMidB, yMax],
    },
    {
      x: [xMax, xMidB, xMin, xMidA, xMax, xMin],
      y: [yMidB, yMin, yMax, yMidA, yMin, yMidB],
    },
    {
      x: [xMin, xMidB, xMax, xMidA, xMin],
      y: [yMax, yMidA, yMin, yMidB, yMax],
    },
    {
      x: [xMax, xMidA, xMin, xMidB, xMax],
      y: [yMin, yMidB, yMax, yMidA, yMin],
    },
    {
      x: [xMin, xMidA, xMax, xMin, xMidB, xMax],
      y: [yMidA, yMax, yMidB, yMin, yMax, yMidA],
    },
    {
      x: [xMax, xMidB, xMin, xMax, xMidA, xMin],
      y: [yMax, yMidB, yMin, yMidA, yMax, yMin],
    },
    {
      x: [xMidA, xMin, xMax, xMidB, xMin, xMax],
      y: [yMin, yMidB, yMax, yMidA, yMax, yMin],
    },
    {
      x: [xMidB, xMax, xMin, xMidA, xMax, xMin],
      y: [yMax, yMidA, yMin, yMidB, yMin, yMax],
    },
    {
      x: [xMin, xMidB, xMidA, xMax, xMin],
      y: [yMidB, yMin, yMax, yMidA, yMidB],
    },
    {
      x: [xMax, xMidA, xMidB, xMin, xMax],
      y: [yMidA, yMax, yMin, yMidB, yMidA],
    },
    {
      x: [xMidA, xMax, xMin, xMidB, xMidA],
      y: [yMax, yMin, yMidA, yMidB, yMax],
    },
    {
      x: [xMidB, xMin, xMax, xMidA, xMidB],
      y: [yMin, yMax, yMidB, yMidA, yMin],
    },
  ];

  const selectedRoute = routes[route] ?? routes[0]!;

  return {
    x: selectedRoute.x,
    y: selectedRoute.y,
    color: colorSet,
    yRatio: 0.74 + ((seed >> 4) % 10) * 0.07,
    opacityRatio: 0.62 + ((seed >> 7) % 8) * 0.08,
    xDelay: ((seed >> 10) % 140) / 10,
    yDelay: ((seed >> 13) % 170) / 10,
    opacityDelay: ((seed >> 16) % 90) / 10,
    colorOffset: ((seed >> 19) % 9) * 0.25,
    blurOffset: ((seed >> 22) % 7) * 0.18,
  };
}
