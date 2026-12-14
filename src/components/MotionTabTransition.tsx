import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion, type Transition } from 'framer-motion';

/**
 * Shared spring physics for sliding active tab indicators (`layoutId`).
 * Crisp, snappy settling without sluggish overshoot.
 */
export const TAB_INDICATOR_SPRING: Transition = {
  type: 'spring',
  stiffness: 480,
  damping: 36,
  mass: 0.72,
};

/**
 * Expo-out settling curve matching the cockpit motion budget (<= 220ms).
 */
export const TAB_PANEL_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

/**
 * Tracks the previous index in `tabOrder` so horizontal tab panels automatically
 * glide left or right based on the direction the user clicked.
 */
export function useTabDirection<T extends string>(
  activeTab: T,
  tabOrder: readonly T[]
): 1 | -1 {
  const prevIndexRef = useRef<number>(Math.max(0, tabOrder.indexOf(activeTab)));
  const directionRef = useRef<1 | -1>(1);

  const currentIndex = tabOrder.indexOf(activeTab);
  if (currentIndex !== -1 && currentIndex !== prevIndexRef.current) {
    directionRef.current = currentIndex > prevIndexRef.current ? 1 : -1;
  }

  useEffect(() => {
    if (currentIndex !== -1) {
      prevIndexRef.current = currentIndex;
    }
  }, [currentIndex]);

  return directionRef.current;
}

interface TabActiveIndicatorProps {
  layoutId: string;
  className?: string;
}

/**
 * Shared-element sliding active highlight for tab buttons and segmented controls.
 * Parent `<button>` must have `relative` positioning and children inside `relative z-10`.
 */
export function TabActiveIndicator({
  layoutId,
  className = 'absolute inset-0 rounded-lg bg-[#FF6B00]',
}: TabActiveIndicatorProps) {
  return (
    <motion.span
      layoutId={layoutId}
      aria-hidden="true"
      transition={TAB_INDICATOR_SPRING}
      className={`pointer-events-none ${className}`}
    />
  );
}

interface AnimatedTabPanelProps {
  activeKey: string;
  direction?: 1 | -1;
  axis?: 'x' | 'y';
  distance?: number;
  className?: string;
  children: React.ReactNode;
}

/**
 * Compositor-only (`transform` + `opacity`) tab panel transition with directional glide.
 * Uses `initial={false}` on `AnimatePresence` so initial page mount renders immediately
 * without an unnecessary slide-in flicker.
 */
export function AnimatedTabPanel({
  activeKey,
  direction = 1,
  axis = 'x',
  distance = 16,
  className,
  children,
}: AnimatedTabPanelProps) {
  const prefersReducedMotion = useReducedMotion();

  const enterOffset = prefersReducedMotion ? 0 : direction * distance;
  const exitOffset = prefersReducedMotion ? 0 : direction * -Math.round(distance * 0.7);

  const initialProps =
    axis === 'x'
      ? { opacity: 0, x: enterOffset }
      : { opacity: 0, y: enterOffset };

  const animateProps =
    axis === 'x'
      ? { opacity: 1, x: 0 }
      : { opacity: 1, y: 0 };

  const exitProps =
    axis === 'x'
      ? { opacity: 0, x: exitOffset }
      : { opacity: 0, y: exitOffset };

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={activeKey}
        initial={initialProps}
        animate={animateProps}
        exit={exitProps}
        transition={
          prefersReducedMotion
            ? { duration: 0.08 }
            : {
                opacity: { duration: 0.16, ease: TAB_PANEL_EASE },
                x: { duration: 0.2, ease: TAB_PANEL_EASE },
                y: { duration: 0.2, ease: TAB_PANEL_EASE },
              }
        }
        className={className}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
}
