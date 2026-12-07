import React, { useLayoutEffect, useRef } from 'react';
import { useLiveClassroom } from '../contexts/LiveClassroomContext';

interface LiveClassroomStageSlotProps {
  active: boolean;
}

/**
 * Placeholder layout slot inside the Live Classroom page.
 * Instead of mounting or reparenting the Jitsi iframe inside route components,
 * it reports its viewport rect to LiveClassroomProvider so the single persistent
 * Jitsi container docks seamlessly here while this view is mounted.
 */
export const LiveClassroomStageSlot: React.FC<LiveClassroomStageSlotProps> = ({
  active,
}) => {
  const slotRef = useRef<HTMLDivElement | null>(null);
  const { registerStageSlot, isScreenSharing } = useLiveClassroom();

  useLayoutEffect(() => {
    if (!active) {
      registerStageSlot(null);
      return;
    }
    registerStageSlot(slotRef.current);
    return () => {
      registerStageSlot(null);
    };
  }, [active, registerStageSlot]);

  return (
    <div
      ref={slotRef}
      aria-label="Live Classroom Video Stage"
      className={`w-full rounded-xl border border-white/10 bg-[#030B1C] sm:h-[495px] sm:min-h-0 sm:max-h-none lg:h-[575px] ${
        isScreenSharing
          ? 'h-[62dvh] min-h-[420px] max-h-[560px]'
          : 'h-[395px]'
      }`}
    />
  );
};
