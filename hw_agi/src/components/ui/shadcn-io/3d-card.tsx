"use client";

import React from "react";
import { cn } from "@/lib/utils";

interface CardContainerProps {
  children: React.ReactNode;
  className?: string;
  containerClassName?: string;
}

export const CardContainer = ({ 
  children, 
  className, 
  containerClassName 
}: CardContainerProps) => {
  return (
    <div 
      className={cn("relative group", containerClassName)}
      style={{
        perspective: "1000px",
      }}
    >
      <div className={cn("relative", className)}>
        {children}
      </div>
    </div>
  );
};

interface CardBodyProps {
  children: React.ReactNode;
  className?: string;
}

export const CardBody = ({ children, className }: CardBodyProps) => {
  return (
    <div
      className={cn(
        "relative group/card transition-all duration-300 ease-out",
        className
      )}
      style={{
        transformStyle: "preserve-3d",
      }}
    >
      {children}
    </div>
  );
};

interface CardItemProps {
  children: React.ReactNode;
  translateZ?: number | string;
  rotateX?: number | string;
  rotateY?: number | string;
  className?: string;
  as?: React.ElementType;
  [key: string]: any;
}

export const CardItem = ({ 
  children, 
  translateZ = 0, 
  rotateX = 0, 
  rotateY = 0, 
  className, 
  as: Component = "div",
  ...props 
}: CardItemProps) => {
  const ComponentElement = Component as React.ElementType;
  
  return (
    <ComponentElement
      className={cn("transition-transform duration-300 ease-out", className)}
      style={{
        transform: `translateZ(${translateZ}px) rotateX(${rotateX}deg) rotateY(${rotateY}deg)`,
        transformStyle: "preserve-3d",
      }}
      {...props}
    >
      {children}
    </ComponentElement>
  );
};
