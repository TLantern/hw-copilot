"use client";

import { useState } from "react";
import { useMotionValue } from "framer-motion";

export function useExpandable() {
  const [isExpanded, setIsExpanded] = useState(false);
  const animatedHeight = useMotionValue(0);

  const toggleExpand = () => {
    setIsExpanded(!isExpanded);
  };

  const expand = () => {
    setIsExpanded(true);
  };

  const collapse = () => {
    setIsExpanded(false);
  };

  return {
    isExpanded,
    toggleExpand,
    expand,
    collapse,
    animatedHeight,
  };
} 